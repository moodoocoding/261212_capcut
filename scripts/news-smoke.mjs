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
  const picker=page.waitForEvent('filechooser')
  await control('news-side').click()
  await (await picker).setFiles(fileURLToPath(new URL('../public/examples/school.webp',import.meta.url)))
  await expect(page.getByRole('img',{name:'옆 자료'})).toBeVisible()
  await button('학교 소식').click()
  await expect(control('news-title')).toHaveValue('운동장 소식')
  await expect(page.getByRole('img',{name:'옆 자료'})).toBeVisible()
  await checkTracks(0)
  await control('news-camera').click()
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
  await button('녹화').waitFor()
  await page.keyboard.press('Escape')
  await checkTracks(4)
  await expect(control('news-role')).toHaveValue('현장 기자')
  await expect(page.getByText(/촬영한 배경과 책상/)).toBeVisible()
  expect(offsite).toEqual([])
  console.log('뉴스 자료 유지, 합성 녹화, 장치 해제, 다시 찍기 취소, 외부 요청 없음 확인')
}finally{
  await browser.close()
}
