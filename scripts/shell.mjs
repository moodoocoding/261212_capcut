// npm run build && node scripts/shell.mjs
// Only synthetic media, one isolated Chromium profile, no student projects.
import { strict as assert } from 'node:assert'
import { resolve } from 'node:path'
import { chromium } from '@playwright/test'
import { preview } from 'vite'

const server = await preview({ preview:{ host:'127.0.0.1', port:5325 } })
const browser = await chromium.launch({ executablePath:process.env.CHROMIUM || '/usr/bin/chromium' })
try {
  const context = await browser.newContext({ viewport:{ width:1280, height:800 }, locale:'ko-KR' })
  const page = await context.newPage()
  const home = server.resolvedUrls.local[0]
  const button = name => page.getByRole('button', { name, exact:true })
  const item = name => page.locator('[data-help="'+name+'"]')
  const click = name => item(name).first().click()
  page.setDefaultTimeout(8000)
  await page.goto(home)
  await click('relay')
  await click('rename')
  await page.getByLabel('작품 별칭', { exact:true }).fill('이어달리기')
  await button('적용').click()
  await click('next')
  await click('remove')
  await click('undo')
  assert.equal(await item('scene').count(),4)
  await click('transition')
  await button('천천히 바꾸기').click()
  await button('적용').click()
  assert.equal(await item('transition').first().getAttribute('aria-pressed'),'true')
  await click('finish')
  await button('적용하고 저장').click()
  await button('처음 화면으로').waitFor()
  const other = await context.newPage()
  await other.goto(home)
  await other.getByText('이어달리기',{exact:true}).click()
  await other.getByText('읽기 전용').waitFor()
  await other.close()
  await click('backup')
  const [file] = await Promise.all([
    page.waitForEvent('download'), page.getByRole('link',{name:'백업 파일 받기'}).click()
  ])
  await button('처음 화면으로').click()
  await click('restore')
  await page.locator('dialog input[type=file]').setInputFiles(await file.path())
  const selected = page.locator('[data-help="scene"][aria-pressed="true"]')
  assert.equal(await selected.getAttribute('data-index'),'2')
  assert.equal(await item('transition').first().getAttribute('aria-pressed'),'true')
  await click('add')
  await page.locator('dialog input[type=file]').setInputFiles([resolve('index.html'), resolve('public/examples/school.webp')])
  await page.getByText('이 자료를 넣지 못했어요.').waitFor()
  await button('닫기').click()
  assert.equal(await item('scene').count(),5)
  for (const [width,height] of [[1280,800],[1024,680],[800,1280],[390,840]]) {
    await page.setViewportSize({width,height})
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),width)
    assert.equal(await selected.getAttribute('data-index'),'3')
  }
  await click('save')
  await button('영상 만들기').click()
  await button('취소').click()
  await button('계속 편집').click()
  assert.equal(await item('scene').count(),5)
  console.log('장면 복구, 두 탭, 백업, 전환, 손상 자료, 화면 회전, 영상 저장 취소 통과')
} finally {
  await browser.close()
  await server.close()
}
