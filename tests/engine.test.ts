import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { chromium, type Browser, type Page } from '@playwright/test'
import { createServer, type ViteDevServer } from 'vite'
import { existsSync } from 'node:fs'

const executablePath = process.env.CHROMIUM_BIN || (existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : chromium.executablePath())

describe.skipIf(!existsSync(executablePath))('브라우저 재생 및 영상 저장', () => {
  let server: ViteDevServer, browser: Browser, page: Page
  beforeAll(async () => {
    server = await createServer({
      configFile: false, server: { port: 0, host: '127.0.0.1', hmr: false },
      optimizeDeps: { include: ['react', 'react-dom/client', 'react/jsx-runtime', 'react/jsx-dev-runtime', 'mediabunny', '@mediabunny/aac-encoder'] },
      cacheDir: 'node_modules/.engine-vite',
    })
    await server.listen()
    browser = await chromium.launch({ executablePath })
    page = await browser.newPage()
    await page.goto(server.resolvedUrls!.local[0] + 'src/types.ts')
  }, 30000)
  afterAll(async () => {
    await browser?.close()
    await server?.close()
  })

  it('재생 줄을 옮기면 자막의 시작부터 끝 직전까지만 글이 보인다', async () => {
    const pixels = await page.evaluate("import('/tests/engine.browser.ts').then(m => m.seek())")
    expect(pixels).toEqual([false, true, false])
  })

  it('천천히 바꾸기로 사진에 이어 재생하되 두 장면의 길이는 그대로다', async () => {
    const samples = await page.evaluate<number[][]>("import('/tests/engine.browser.ts').then(m => m.play())")
    expect(samples[0][2]).toBe(255)
    expect(samples.some(([i, t, r, g]) => i === 1 && t < .1 && r + g < 128)).toBe(true)
    expect(samples.at(-1)).toEqual([1, .5, 0, 255])
  })

  it('중간에서 저장해도 처음부터 나오고 목소리는 조절한 크기로 두 번째 장면에만 들린다', async () => {
    const result = await page.evaluate<Awaited<ReturnType<typeof import("./engine.browser").save>>>("import('/tests/engine.browser.ts').then(m => m.save())")
    expect(result).toMatchObject({width: 1280, height: 720, finished: 1})
    expect(result.type).toMatch(/^video\/(mp4|webm)$/)
    expect(result.duration).toBeCloseTo(2, 1)
    expect(result.silent).toBeLessThan(.01)
    expect(result.recorded).toBeGreaterThan(.16)
    expect(result.recorded).toBeLessThan(.33)
    expect(result.afterCut).toBeLessThan(.01)
  }, 30000)

  it('저장을 취소하고 다시 만든 짧은 글 영상을 뉴스 옆 화면에 쓰면 마지막 화면이 남는다', async () => {
    const result = await page.evaluate("import('/tests/engine.browser.ts').then(m => m.replay())")
    expect(result).toEqual({red: true, canceled: true, unchanged: true})
  }, 30000)

  it('뉴스에서 전체 화면 뒤에 숨은 옆 자료는 읽지 못해도 영상을 저장한다', async () => {
    const result = await page.evaluate("import('/tests/engine.browser.ts').then(m => m.hiddenSide())")
    expect(result).toBe(true)
  }, 30000)

  it('잘라 낸 영상 재생 줄을 빠르게 오가도 마지막으로 선택한 위치가 보인다', async () => {
    const result = await page.evaluate("import('/tests/engine.browser.ts').then(m => m.scrub())")
    expect(result).toEqual([true, true])
  }, 30000)

  it('처음 불러온 영상을 재생하거나 이동하기 전에도 첫 장면이 보인다', async () => {
    const result = await page.evaluate("import('/tests/engine.browser.ts').then(m => m.scrub(true))")
    expect(result).toEqual([true])
  }, 30000)

  it('미리보기에서 장면 경계를 지나는 화면 1 위에 투명 스티커와 뉴스 제목, 자막이 보인다', async () => {
    const result = await page.evaluate("import('/tests/engine.browser.ts').then(m => m.previewLayers())")
    const base = {photo:false, sticker:false, title:true, caption:false}
    const photo = {...base, photo:true}
    const all = {...photo, sticker:true, caption:true}
    expect(result).toEqual([base,photo,all,all,photo,base])
  })

  it('미리보기에서 음악이 이어지는 동안 효과음은 지정한 구간에서만 함께 들린다', async () => {
    const testBrowser = await chromium.launch({
      executablePath, ignoreDefaultArgs: ['--mute-audio'],
      args: ['--auto-select-tab-capture-source-by-title=StudioMixTest'],
    })
    try {
      const tab = await testBrowser.newPage()
      await tab.goto(server.resolvedUrls!.local[0] + 'src/types.ts')
      const sounds = await tab.evaluate("import('/tests/engine.browser.ts').then(m => m.playSounds())")
      expect(sounds).toEqual([[true,false],[true,true],[true,true],[true,false]])
    } finally { await testBrowser.close() }
  }, 15000)

  it('완성 파일에서 두 화면과 두 소리가 자막과 같은 시각에 겹치고 장면 경계 뒤에도 이어진다', async () => {
    const result = await page.evaluate<Awaited<ReturnType<typeof import("./engine.browser").saveLayers>>>(
      "import('/tests/engine.browser.ts').then(m => m.saveLayers())")
    const base = {photo:false, sticker:false, title:true, caption:false}
    const photo = {...base, photo:true}
    const all = {...photo, sticker:true, caption:true}
    expect(result.duration).toBeCloseTo(2,1)
    expect(result.frames).toEqual([base,photo,all,all,photo,base])
    expect(result.music.map(v=>v>.07 && v<.17)).toEqual([true,true,true,true,true,true])
    expect(result.bell.map(v=>v>.16 && v<.26)).toEqual([false,true,true,true,true,false])
  }, 30000)

  it('손상된 자료가 있으면 미리보기와 영상 저장에서 해당 줄과 다시 시도하는 방법을 알려 준다', async () => {
    const result = await page.evaluate<Awaited<ReturnType<typeof import("./engine.browser").brokenLayer>>>(
      "import('/tests/engine.browser.ts').then(m => m.brokenLayer())")
    for (const [index,lane] of ['화면 2','소리 2'].entries()) {
      for (const message of Object.values(result[index])) {
        expect(message).toContain(lane)
        expect(message).toContain('다시')
      }
    }
  }, 30000)

  it('큰 소리 세 개가 합쳐지면 서로 상쇄되는 부분을 살리고 넘치는 부분의 파형을 지킨다', async () => {
    const [normal,loud] = await page.evaluate<Awaited<ReturnType<typeof import("./engine.browser").loudTracks>>>(
      "import('/tests/engine.browser.ts').then(m => m.loudTracks())")
    expect(normal.peak).toBeCloseTo(.8, 1)
    expect(loud.peak).toBeGreaterThan(.8)
    expect(loud.peak).toBeLessThan(1)
    expect(loud.crest).toBeCloseTo(Math.SQRT2, 1)
  }, 30000)
})
