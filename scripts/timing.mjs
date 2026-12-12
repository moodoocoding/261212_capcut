// Exercises the same editor controls as timeline.mjs. CPU throttling adds load,
// it does not emulate a specific Android chip, decoder or microphone.
import { chromium, expect } from '@playwright/test'
import { resolve } from 'node:path'
import { preview } from 'vite'

const server=await preview({preview:{host:'127.0.0.1',port:5343,strictPort:true}})
const browser=await chromium.launch({executablePath:process.env.CHROMIUM || '/usr/bin/chromium'})
try {
  const page=await browser.newPage({viewport:{width:1024,height:640},locale:'ko-KR',hasTouch:true,isMobile:true})
  page.setDefaultTimeout(8000)
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  const item=name=>page.locator('[data-help="'+name+'"]')
  const pick=async (kind,seconds)=>{
    await page.getByLabel('전체 재생 위치',{exact:true}).evaluate((el,value)=>{
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(el,String(value))
      el.dispatchEvent(new Event('input',{bubbles:true}))
    },seconds)
    const count=await item(kind+'-clip').count()
    const [chooser]=await Promise.all([page.waitForEvent('filechooser'),item('add-'+kind).tap()])
    await chooser.setFiles(resolve('public/examples/',kind==='audio'?'chime.wav':'practice.mp4'))
    await expect(item(kind+'-clip')).toHaveCount(count+1)
  }
  await page.goto(server.resolvedUrls.local[0])
  await item('free').tap()
  await page.locator('dialog input[type=file]').setInputFiles(resolve('public/examples/practice.mp4'))
  await item('ruler').waitFor()
  for(const time of [.75,3.25,5.75]){
    await pick('overlay',time)
    await item('overlay-clip').last().tap()
    const duration=page.getByRole('dialog').getByLabel('길이',{exact:true})
    await duration.fill('1.5')
    await item('layer-apply').tap()
  }
  for(const time of [1.25,3.75,6.25]) await pick('audio',time)
  await item('ruler').press('Home')
  await page.waitForTimeout(350)
  const cdp=await page.context().newCDPSession(page)
  const rate=Number(process.env.SLOWDOWN||4)
  await cdp.send('Emulation.setCPUThrottlingRate',{rate})
  const report=await page.evaluate(async()=>{
    const el=k=>document.querySelector('[data-help='+k+']')
    const start=performance.now()
    let origin,last,lag=0,gap=0
    el('play').click()
    while(performance.now()-start<18000){
      await new Promise(requestAnimationFrame)
      const t=performance.now()
      const bar=el('ruler').getBoundingClientRect()
      const at=(el('playhead').getBoundingClientRect().left-bar.left)*8000/bar.width
      if(!origin && at>10) origin=t-at
      if(!origin) continue
      if(last) gap=Math.max(gap,t-last)
      last=t
      lag=Math.max(lag,t-origin-at)
      if(el('play').ariaLabel==='전체 재생'){
        return {end:Math.round(at),duration:Math.round(t-origin),maxLag:Math.round(lag),maxRafGap:Math.round(gap)}
      }
    }
    throw Error('재생이 끝나지 않았어요.')
  })
  console.log('8초 재생, 영상 2개 및 효과음, CPU 감속',rate,report)
  expect(errors).toEqual([])
  expect(report.end).toBeGreaterThan(7900)
  expect(Math.abs(report.duration-8000)).toBeLessThan(250)
  expect(report.maxLag).toBeLessThan(200)
} finally {
  await browser.close()
  await server.close()
}
