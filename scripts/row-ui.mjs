// npm run build && node scripts/row-ui.mjs · built-in exercise in a clean browser.
import {chromium, expect} from '@playwright/test'
import {preview} from 'vite'

const server=await preview({preview:{host:'127.0.0.1',port:5433,strictPort:true}})
const browser=await chromium.launch({executablePath:process.env.CHROMIUM || '/usr/bin/chromium'})
try {
  const page=await browser.newPage({viewport:{width:1024,height:640},locale:'ko-KR',hasTouch:true,isMobile:true})
  page.setDefaultTimeout(5000)
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  const item=name=>page.locator('[data-help="'+name+'"]')
  const button=name=>page.getByRole('button',{name,exact:true})
  const usable=async target=>{
    await expect(target).toBeInViewport({ratio:1})
    const {width,height}=await target.boundingBox()
    expect(Math.min(width,height)).toBeGreaterThanOrEqual(48)
    // The pinned scene and caption rows must not cover any part of a button.
    expect(await target.evaluate(el=>{
      const rect=el.getBoundingClientRect()
      return [rect.top+2,rect.bottom-2].every(y=>el.contains(document.elementFromPoint(rect.x+rect.width/2,y)))
    })).toBe(true)
  }
  await page.goto(server.resolvedUrls.local[0])
  await item('relay').tap()
  await item('ruler').waitFor()
  await page.evaluate(()=>document.fonts.ready)
  await expect(item('add')).toContainText('2번 뒤')
  for(const [row,source] of [['화면 1','add-overlay'],['소리 1','add-audio'],['장면','add']]){
    const library=button(row+' 기본 자료함')
    await expect(library).toHaveText('기본 자료')
    await usable(library)
    await usable(item(source))
    if(row!=='장면') {
      await expect(item(source)).toHaveText('내 파일')
      const [picker]=await Promise.all([page.waitForEvent('filechooser'),item(source).tap()])
      await picker.setFiles([])
    }
    await library.tap()
    await expect(item('library-destination')).toContainText(row==='장면'?'2번 장면 뒤':row+' · 6.0초부터')
    await button('닫기').tap()
  }
  console.log('내 파일과 기본 자료의 조작 영역, 해당 줄과 장면 번호를 확인했어요.')
  for(const row of ['화면','소리']) {
    await button('줄 추가').tap()
    await button(row+' 줄 추가').tap()
    await usable(button(row+' 2 기본 자료함'))
  }
  for(const [row,direction] of [['화면','위'],['소리','아래']]){
    const jump=button(row+' 2 보기')
    await usable(jump)
    await expect(jump).toContainText(direction+' 2줄')
    await jump.tap()
    for(const n of [1,2]) await usable(button(row+' '+n+' 기본 자료함'))
    await usable(item('scene').nth(1))
    await usable(item('caption-clip').nth(1))
  }
  for(const row of ['화면','소리']) {
    await page.locator('.vr-track-scroll').evaluate(el=>el.scrollTop=(el.scrollHeight-el.clientHeight)/2)
    await expect(button('화면 2 보기')).toContainText('위 1줄')
    await expect(button('소리 2 보기')).toContainText('아래 1줄')
    await usable(button('화면 2 보기'))
    await usable(button('소리 2 보기'))
    await usable(button('줄 추가'))
    await button(row+' 2 보기').tap()
    await usable(button(row+' 2 기본 자료함'))
  }
  await page.setViewportSize({width:1280,height:800})
  await expect(button('화면 2 보기')).toHaveCount(0)
  for(const row of ['화면','소리']) await usable(button(row+' 2 기본 자료함'))
  console.log('가려진 줄의 방향과 개수, 한 번에 이동하기와 고정된 장면·자막을 확인했어요.')
  await page.setViewportSize({width:800,height:1280})
  await item('caption-clip').first().tap()
  await item('caption-text').waitFor()
  await page.evaluate(()=>window.scrollTo(0,document.body.scrollHeight))
  await expect(item('preview')).not.toBeInViewport({ratio:1})
  await item('caption-clip').nth(1).tap()
  for(const [width,height] of [[800,1280],[1024,640],[1280,800],[800,1280]]){
    await page.setViewportSize({width,height})
    await expect(item('preview')).toBeInViewport({ratio:1})
    await expect(item('caption-text')).toHaveValue('두근두근, 우리 반 이어달리기!')
    for(const name of ['from','to','start-more','start-less','end-more','end-less','preview']){
      await usable(item('caption-'+name))
    }
  }
  await item('caption-start-more').tap()
  await expect(item('caption-times')).toContainText('6.1초')
  await item('caption-preview').tap()
  await expect(button('멈춤')).toBeVisible()
  await button('멈춤').tap()
  console.log('회전 뒤에도 자막 손잡이와 미리보기, 시작·끝 조절과 이 자막만 재생이 보여요.')
  await page.setViewportSize({width:390,height:844})
  await button('기본 자료함').tap()
  const insert=item('library-insert')
  await usable(insert)
  for(const tab of ['photo','background','music','sticker','fx']){
    await item('library-tab-'+tab).tap()
    await expect(insert).toBeEnabled()
    await usable(insert)
  }
  await button('전환음').tap()
  await expect(item('library-destination')).toContainText('전환음')
  await usable(insert)
  await insert.tap()
  await expect(item('audio-clip')).toHaveAccessibleName(/전환음/)
  console.log('390px에서도 넣을 자료를 확인한 뒤 바로 넣기를 누를 수 있어요.')
  expect(errors).toEqual([])
} finally {
  await browser.close()
  server.httpServer.close()
}
