// Start the built app with npm run preview. Only synthetic Chromium camera/mic data is used.
import { chromium, expect } from '@playwright/test'
import { existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const origin=new URL(process.argv[2]??'http://localhost:4173').origin
if(!['localhost','127.0.0.1'].includes(new URL(origin).hostname)) throw Error('로컬 미리보기 주소를 입력해요.')
const browser=await chromium.launch({
  executablePath:process.env.CHROMIUM_PATH || (existsSync('/usr/bin/chromium')?'/usr/bin/chromium':undefined),
  args:['--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream','--enable-unsafe-swiftshader']
})
try{
  const blocked=await browser.newPage({serviceWorkers:'block'})
  await blocked.route(/personMask.*\.(?:js|ts)/,route=>route.abort())
  await blocked.goto(origin)
  await blocked.locator('[data-help=start-news]').click()
  await blocked.locator('[data-help=studio-blue]').click()
  await blocked.locator('[data-help=news-camera]').click()
  await expect(blocked.locator('dialog [role=alert]')).toContainText('인물 분리',{timeout:9000})
  await expect(blocked.getByRole('button',{name:'녹화',exact:true})).toHaveCount(0)
  await expect(blocked.locator('dialog').getByRole('button',{name:'내 영상 넣기'})).toBeVisible()
  await blocked.close()
  // A slow start can recover. A sustained shortfall must keep recording disabled.
  // Only the detector timings are simulated here. The last case runs the real model.
  for(const slowStartOnly of [true,false]){
    const test=await browser.newPage({serviceWorkers:'block'})
    await test.addInitScript(recover=>{
      window.SelfieSegmentation=class {
        frames=0
        mask=document.createElement('canvas')
        setOptions(){}
        onResults(callback){this.callback=callback}
        async send({image}){
          const ms=recover && ++this.frames>5 ? 20 : 85
          await new Promise(resolve=>setTimeout(resolve,ms))
          this.callback({image,segmentationMask:this.mask})
        }
        close(){}
      }
    },slowStartOnly)
    await test.goto(origin)
    for(const action of ['start-news','studio-blue','news-camera']){
      await test.locator('[data-help='+action+']').click()
    }
    const record=test.getByRole('button',{name:'녹화',exact:true})
    const alert=test.locator('dialog [role=alert]')
    await record.or(alert).waitFor({timeout:9000})
    if(slowStartOnly){
      expect(await record.isVisible(),'시작할 때만 느린 기기는 다시 확인한 뒤 녹화할 수 있어야 해요.').toBe(true)
    }else{
      await expect(alert).toContainText('인물 분리')
      await expect(record).toHaveCount(0)
      const chooser=test.waitForEvent('filechooser',{timeout:5000})
      await test.locator('dialog').getByRole('button',{name:'내 영상 넣기'}).click()
      await (await chooser).setFiles(fileURLToPath(new URL('../public/examples/practice.mp4',import.meta.url)))
      await expect(test.locator('[data-help=news-main]')).toBeVisible()
      await expect(test.getByRole('button',{name:'내 영상 전체 화면',exact:true})).toBeVisible()
    }
    await test.close()
  }
  console.log('일시적인 지연, 지속적인 지연 시 녹화 차단과 기존 영상 가져오기 확인')
  const page=await browser.newPage({viewport:{width:1280,height:800}})
  const offsite=[]
  page.on('request',request=>{
    const url=new URL(request.url())
    if(/^https?:$/.test(url.protocol)&&url.origin!==origin) offsite.push(url.origin)
  })
  // Record physical stream lifetimes without replacing the browser's capture APIs.
  await page.addInitScript(()=>{
    window.tracks=[]
    const get=navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices)
    navigator.mediaDevices.getUserMedia=async options=>{
      const stream=await get(options)
      window.tracks.push(...stream.getTracks())
      return stream
    }
  })
  const checkTracks=async count=>expect.poll(()=>page.evaluate(()=>window.tracks.map(t=>t.readyState))).toEqual(Array(count).fill('ended'))
  const control=name=>page.locator('[data-help="'+name+'"]')
  const button=name=>page.getByRole('button',{name,exact:true})
  await page.goto(origin)
  await control('start-news').click()
  await control('studio-blue').click()
  await control('news-title').fill('운동장 소식')
  // Only the role should disappear while its own interval is inactive.
  const preview=page.locator('canvas[aria-label="작품 미리보기"]')
  const pixels=()=>preview.evaluate(canvas=>canvas.toDataURL('image/png'))
  await page.evaluate(()=>document.fonts.ready)
  await control('news-role').fill('')
  await page.waitForTimeout(150)
  const noRole=await pixels()
  await control('news-role').fill('학생 앵커')
  await expect.poll(async()=>await pixels()!==noRole).toBe(true)
  const withRole=await pixels()
  await page.getByText('뉴스 글자 표시 시간',{exact:true}).click()
  await page.getByLabel('시간을 정할 글자').selectOption('role')
  await page.getByRole('slider',{name:/시작/}).press('ArrowRight')
  await expect.poll(async()=>await pixels()===noRole).toBe(true)
  await button('장면 내내 보이기').click()
  await expect.poll(async()=>await pixels()===withRole).toBe(true)
  const picker=page.waitForEvent('filechooser')
  await control('news-side').click()
  await (await picker).setFiles(fileURLToPath(new URL('../public/examples/school.webp',import.meta.url)))
  await expect(page.getByRole('img',{name:'옆 자료'})).toBeVisible()
  await button('학교 소식').click()
  await expect(control('news-title')).toHaveValue('운동장 소식')
  await expect(page.getByRole('img',{name:'옆 자료'})).toBeVisible()
  await checkTracks(0)
  await control('news-camera').click()
  const alert=page.locator('dialog [role=alert]')
  await button('녹화').or(alert).waitFor({timeout:10000})
  if(await alert.isVisible()) throw Error(await alert.innerText())
  await button('녹화').click()
  await button('끝내기').waitFor()
  await page.waitForTimeout(1300)
  await button('끝내기').click()
  await button('이 장면 쓰기').waitFor()
  await checkTracks(2)
  await expect.poll(()=>page.locator('dialog video').evaluate(v=>[v.videoWidth,v.videoHeight])).toEqual([1280,720])
  await button('이 장면 쓰기').click()
  await control('news-role').fill('현장 기자')
  await control('news-camera').click()
  await button('녹화').or(page.locator('dialog [role=alert]')).waitFor()
  await page.keyboard.press('Escape')
  await checkTracks(4)
  await expect(control('news-role')).toHaveValue('현장 기자')
  await expect(page.getByText(/촬영한 배경과 책상/)).toBeVisible()
  expect(offsite).toEqual([])
  console.log('뉴스 자료 유지, 합성 녹화, 장치 해제, 다시 찍기 취소, 외부 요청 없음 확인')
}finally{
  await browser.close()
}
