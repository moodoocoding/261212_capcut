// npm run build && node scripts/library.mjs
import {chromium, expect} from '@playwright/test'
import {preview} from 'vite'

const server=await preview({preview:{host:'127.0.0.1',port:5303}})
const browser=await chromium.launch({executablePath:process.env.CHROMIUM || '/usr/bin/chromium'})
try {
  const page=await browser.newPage({viewport:{width:1024,height:640},hasTouch:true,locale:'ko-KR'})
  page.setDefaultTimeout(6000)
  const item=id=>page.locator('[data-help="'+id+'"]')
  const tap=id=>item(id).first().tap()
  const dialog=page.getByRole('dialog',{name:'기본 자료함'})
  const insert=async()=>{
    await tap('library-insert')
    await expect(dialog).toHaveCount(0)
  }
  const button=name=>page.getByRole('button',{name,exact:true})
  const timeline=page.getByLabel('전체 재생 위치',{exact:true})
  const seek=value=>timeline.evaluate((el,value)=>{
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(el,String(value))
    el.dispatchEvent(new Event('input',{bubbles:true}))
  },value)
  await page.goto(server.resolvedUrls.local[0])
  await tap('free')
  await page.locator('dialog input[type=file]').setInputFiles(
    ['school','relay','cheer','sprout'].map(name=>'public/examples/'+name+'.webp'))
  await expect(timeline).toHaveAttribute('max','16')
  await tap('library')
  await tap('library-listen-bell')
  await expect(item('library-listen-bell')).toContainText('멈춤')
  await dialog.getByRole('button',{name:'닫기'}).tap()
  await expect(item('audio-clip')).toHaveCount(0)
  await tap('library')
  await tap('library-tab-music')
  await insert()
  await seek(6.5)
  await tap('library')
  await expect(item('library-destination')).toContainText('소리 2')
  await expect(item('library-destination')).toContainText('6.5초부터 8.0초까지')
  await insert()
  await expect(item('audio-clip')).toHaveCount(2)
} finally {
  await browser.close()
  server.httpServer.close()
}
