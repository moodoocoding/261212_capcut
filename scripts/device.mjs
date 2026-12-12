// Headless browser check with a synthetic speaker-to-mic path and no physical devices.
import {chromium,expect} from '@playwright/test'
import {preview} from 'vite'
import {readFile} from 'node:fs/promises'

const server=await preview({preview:{host:'127.0.0.1',port:5344,strictPort:true}})
const browser=await chromium.launch({executablePath:process.env.CHROMIUM || '/usr/bin/chromium'})
try {
  const page=await browser.newPage({viewport:{width:1024,height:640},locale:'ko-KR',hasTouch:true,isMobile:true})
  const base=server.resolvedUrls.local[0]
  const errors=[]
  page.on('pageerror',error=>errors.push(error.message))
  page.on('request',r=>{if(r.method()!=='GET' || /^https?:/.test(r.url()) && !r.url().startsWith(base)) errors.push(r.method()+' '+r.url())})
  page.setDefaultTimeout(5000)
  await page.addInitScript(()=>{
    window.inputs=[]
    window.calls=0
    window.mode='ok'
    const audio=window.AudioContext
    window.AudioContext=class extends audio {
      constructor(...args){
        super(...args)
        window.circuit=this
      }
    }
    navigator.mediaDevices.getUserMedia=async()=>{
      window.calls++
      if(window.mode==='deny') throw new DOMException('Permission denied','NotAllowedError')
      const ctx=window.circuit
      const mic=ctx.createMediaStreamDestination()
      const delay=ctx.createDelay()
      delay.delayTime.value=.12
      delay.connect(mic)
      const bufferSource=ctx.createBufferSource.bind(ctx)
      ctx.createBufferSource=()=>{
        const source=bufferSource()
        if(window.mode==='ok') source.connect(delay)
        return source
      }
      window.inputs.push(...mic.stream.getTracks())
      return mic.stream
    }
  })
  await page.goto(base)
  const button=name=>page.getByRole('button',{name,exact:true})
  await button('기기 점검').tap()
  const dialog=page.getByRole('dialog',{name:'기기 점검'})
  const video=dialog.locator('[data-help=video-result]')
  const sound=dialog.locator('[data-help=sound-result]')
  const ended=async()=>expect.poll(()=>page.evaluate(()=>window.inputs.every(t=>t.readyState==='ended'))).toBe(true)
  await button('영상 점검 시작').tap()
  await expect(video).toContainText('초당',{timeout:17000})
  console.log('두 영상',await video.innerText())
  expect(await page.evaluate(()=>window.calls)).toBe(0)
  await button('마이크로 점검').tap()
  await expect(sound).toContainText('ms',{timeout:9000})
  console.log('가상 120ms 경로',await sound.innerText())
  const measured=Number((await sound.innerText()).match(/(-?\d+)\s*ms/)[1])
  expect(Math.abs(measured-120)).toBeLessThan(80)
  await ended()
  const [file]=await Promise.all([page.waitForEvent('download'),button('결과 받기').tap()])
  const note=await readFile(await file.path(),'utf8')
  expect(note).toContain('720p')
  expect(note).toContain('ms')
  await page.setViewportSize({width:800,height:1280})
  await page.evaluate(()=>window.mode='silent')
  await button('마이크로 점검').tap()
  await expect(sound).toContainText('신호음을 찾지 못했어요',{timeout:8000})
  await ended()
  await page.evaluate(()=>window.mode='deny')
  await button('마이크로 점검').tap()
  await expect(sound).toContainText('허용')
  await page.evaluate(()=>window.mode='ok')
  await button('마이크로 점검').tap()
  await expect.poll(()=>page.evaluate(()=>window.inputs.some(t=>t.readyState==='live'))).toBe(true)
  await dialog.getByRole('button',{name:'닫기'}).tap()
  await ended()
  await expect(dialog).not.toBeVisible()
  await page.getByText(/오프라인 준비 완료/).waitFor({timeout:20000})
  await page.context().setOffline(true)
  await page.goto(base+'#device-check')
  await page.reload()
  await expect(dialog).toBeVisible()
  await button('영상 점검 시작').tap()
  await expect(video).toContainText('초당',{timeout:17000})
  await page.keyboard.press('Escape')
  await expect(dialog).not.toBeVisible()
  await expect(page.locator('[data-help=relay]')).toBeVisible()
  expect(errors).toEqual([])
  console.log('권한 거절, 무음, 마이크 해제, 결과 저장, 오프라인 점검, 외부 요청 없음 통과')
} finally {
  await browser.close()
  await server.close()
}
