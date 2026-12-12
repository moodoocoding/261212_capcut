// npm run build && node scripts/action-ui.mjs — no microphone or camera permissions needed.
import {chromium, expect} from '@playwright/test'
import {preview} from 'vite'

const server = await preview({preview:{host:'127.0.0.1', port:5432, strictPort:true}})
const browser = await chromium.launch({executablePath:process.env.CHROMIUM || '/usr/bin/chromium'})

async function inReach(control) {
  // Intersection includes clipping by the tool panel. Never scroll to the control first.
  await expect(control).toBeInViewport({ratio:1})
  const {width,height} = await control.boundingBox()
  expect(Math.min(width,height)).toBeGreaterThanOrEqual(48)
}

try {
  for (const [width,height] of [[1024,640],[1280,800]]) {
    const page = await browser.newPage({viewport:{width,height}, locale:'ko-KR', hasTouch:true, isMobile:true})
    const button = name=>page.getByRole('button',{name,exact:true})
    page.setDefaultTimeout(6000)
    await page.goto(server.resolvedUrls.local[0])
    await page.getByRole('button',{name:/뉴스 만들기/}).tap()
    await expect(button('날씨 예보')).toBeVisible()
    await button('학교 소식').tap()
    await inReach(button('내 영상 넣기'))
    await inReach(button('옆 자료 넣기'))
    await inReach(page.getByRole('button',{name:/스튜디오에서 찍기.*시험 기능/}))
    await expect(page.getByText(/장면과 자막이 잘려요/)).toBeInViewport({ratio:1})
    const title = page.getByRole('textbox',{name:'뉴스 제목'})
    if (width===1024) {
      await inReach(button('제목·이름표'))
      await button('제목·이름표').tap()
      await expect(title).toBeFocused()
    }
    await inReach(title)
    await inReach(page.getByRole('textbox',{name:'역할 이름표'}))
    await expect(button('날씨 예보')).toBeVisible()
    await button('소리').tap()
    await inReach(button('내 목소리 녹음'))
    // Rotate a saved project. Both actions need a visible label as well as an accessible name.
    await page.getByText(/이 기기에 저장됨/).waitFor()
    for (const [w,h] of [[width,height],[800,1280],[390,844]]) {
      await page.setViewportSize({width:w,height:h})
      const exit = w===390?'저장 후 나가기':'저장하고 나가기'
      const video = w===390?'발표용 영상':'영상 파일 만들기'
      for (const name of [exit,video]) {
        await inReach(button(name))
        expect(await button(name).innerText()).toBe(name)
      }
      expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBe(w)
    }
    await page.setViewportSize({width,height})
    await button('영상 파일 만들기').tap()
    const video = page.getByRole('dialog',{name:'영상 파일 만들기'})
    await expect(video).toContainText('발표')
    await button('계속 편집').tap()
    await button('저장하고 나가기').tap()
    const finish = page.getByRole('dialog',{name:'저장하고 나가기'})
    await expect(finish).toContainText('이 기기')
    await expect(finish).toContainText('다른 기기')
    await inReach(button('편집용 백업 받기'))
    await button('적용하고 저장').tap()
    await expect(page.getByRole('dialog',{name:'이 기기에 저장했어요'})).toContainText('내 작품')
    await button('편집용 백업 받기').tap()
    await inReach(page.getByRole('link',{name:'백업 파일 받기'}))
    await button('처음 화면으로').tap()
    await expect(page.getByRole('button',{name:/학교 뉴스 1.*장면/})).toBeVisible()
    await page.close()
  }
  console.log('녹음·뉴스 촬영 버튼과 제목 입력, 화면 회전, 작업 저장·백업·발표 영상 구분 확인')
} finally {
  await browser.close()
  await server.close()
}
