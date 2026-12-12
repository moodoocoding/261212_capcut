// npm run build && node scripts/voice.mjs — only bundled media and a simulated microphone.
import { chromium, expect } from '@playwright/test'
import { existsSync } from 'node:fs'
import { resolve } from 'node:path'
import { preview } from 'vite'

const server=await preview({preview:{host:'127.0.0.1',port:5341,strictPort:true}})
const browser=await chromium.launch({
  executablePath:process.env.CHROMIUM || (existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : undefined),
  args:['--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream']
})
try {
  const page=await browser.newPage({viewport:{width:1280,height:800},locale:'ko-KR',isMobile:true,hasTouch:true})
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  const button=name=>page.getByRole('button',{name,exact:true})
  const item=name=>page.locator('[data-help="'+name+'"]').first()
  const dialog=page.getByRole('dialog',{name:'내 목소리 녹음'})
  const click=name=>dialog.getByRole('button',{name,exact:true}).click()
  const frame=()=>dialog.locator('canvas').evaluate(canvas=>canvas.toDataURL('image/jpeg',.3))
  page.setDefaultTimeout(6000)
  // Observe the real browser's capture events without replacing its recordings.
  await page.addInitScript(()=>{
    window.captures=[]
    window.microphones=[]
    const get=navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices)
    navigator.mediaDevices.getUserMedia=async options=>{
      const stream=await get(options)
      window.microphones.push(...stream.getAudioTracks())
      return stream
    }
    const start=MediaRecorder.prototype.start
    MediaRecorder.prototype.start=function(...args){
      const event={start:performance.now()}
      window.captures.push(event)
      this.addEventListener('stop',()=>{event.duration=performance.now()-event.start})
      return start.apply(this,args)
    }
  })
  const released=()=>expect.poll(()=>page.evaluate(()=>window.microphones.every(m=>m.readyState==='ended'))).toBe(true)
  await page.goto(server.resolvedUrls.local[0])
  await item('free').click()
  await page.locator('dialog input[type=file]').setInputFiles(resolve('public/examples/practice.mp4'))
  await item('sound').click()
  await item('voice').click()
  const begin=Date.now()
  await expect(dialog.getByText('3',{exact:true})).toBeVisible()
  const still=await frame()
  for(const digit of ['2','1']){
    await expect(dialog.getByText(digit,{exact:true})).toBeVisible()
    expect(await page.evaluate(()=>window.captures.length)).toBe(0)
    expect(await frame()===still).toBe(true)
  }
  await expect(button('멈춤')).toBeVisible()
  expect(Date.now()-begin).toBeGreaterThanOrEqual(2900)
  await expect.poll(async()=>await frame()!==still).toBe(true)
  await page.waitForTimeout(1100)
  await click('멈춤')
  await expect(button('이 녹음 사용')).toBeVisible()
  await released()
  expect(await page.evaluate(()=>window.captures[0].duration)).toBeLessThan(3000)
  await click('다시 듣기')
  await expect(button('듣기 멈춤')).toBeVisible()
  await expect(button('다시 듣기')).toBeVisible()
  await click('이 녹음 사용')
  await item('voice').click()
  await expect(dialog.getByText('2',{exact:true})).toBeVisible()
  await click('취소')
  await released()
  await expect(button('이 장면 다시 듣기')).toBeVisible()
  expect(await page.evaluate(()=>window.captures.length)).toBe(1)
  await page.setViewportSize({width:800,height:1280})
  await item('voice').click()
  await expect(button('멈춤')).toBeVisible()
  await expect(button('이 녹음 사용')).toBeVisible({timeout:11000})
  await released()
  expect(await page.evaluate(()=>window.captures[1].duration)).toBeGreaterThan(7750)
  expect(await page.evaluate(()=>window.captures[1].duration)).toBeLessThan(8300)
  await click('취소')
  await expect(button('이 장면 다시 듣기')).toBeVisible()
  // Silence the source to check the accepted take on its own in the exported mix.
  await page.getByLabel('촬영 소리',{exact:true}).press('Home')
  await item('save').click()
  await button('영상 만들기').click()
  const exported=page.locator('dialog video')
  await exported.waitFor({timeout:90000})
  const result=await exported.evaluate(async video=>{
    const ac=new AudioContext()
    const pcm=await ac.decodeAudioData(await (await fetch(video.src)).arrayBuffer())
    const samples=pcm.getChannelData(0)
    const audible=(from,to)=>samples.slice(from*pcm.sampleRate,to*pcm.sampleRate).some(v=>Math.abs(v)>.005)
    await ac.close()
    return [Math.abs(pcm.duration-8)<.1,audible(0,1.5),audible(3,8)]
  })
  expect(result).toEqual([true,true,false])
  console.log('8초 완성 파일에서 사용한 목소리 구간 및 이후 무음 확인 통과')
  expect(errors).toEqual([])
  console.log('초읽기 3·2·1, 첫 화면 대기, 녹음 중 영상 재생, 멈춤·다시 듣기·취소·자동 종료·장치 해제 통과')
} finally {
  await browser.close()
  await server.close()
}
