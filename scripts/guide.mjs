// npm run build && node scripts/guide.mjs && npm run build
// Only the locally built app and the bundled example media are used. The second
// build puts the new photographs in the same offline cache as the editor.
import { chromium } from '@playwright/test'
import { preview } from 'vite'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'

const output = 'public/guide'
const info = JSON.parse(await readFile('package.json','utf8'))
const entries = []
const server = process.argv[2] ? null : await preview({preview:{host:'127.0.0.1', port:5316,strictPort:true}})
const base = process.argv[2] || server.resolvedUrls.local[0]
if(!['127.0.0.1','localhost'].includes(new URL(base).hostname)) throw Error('Use a local production build.')
const browser = await chromium.launch({args:['--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream'],executablePath:process.env.CHROMIUM || '/usr/bin/chromium'})
try {
  await mkdir(output,{recursive:true})
  await Promise.all([capture(false),capture(true)])
  entries.sort((a,b)=>a.filename.localeCompare(b.filename,'en'))
  await writeFile(output+'/index.json',JSON.stringify({
    appVersion:info.version,capturedAt:new Date().toISOString(),browser:browser.version(),entries,
  },null,2)+'\n')
} finally {
  await browser.close()
  await server?.close()
}

async function capture(portrait){
  const viewport=portrait?{width:800,height:1280}:{width:1280,height:800}
  async function freshPage(){
    const page=await browser.newPage({viewport,locale:'ko-KR',serviceWorkers:'block'})
    page.setDefaultTimeout(9000)
    return page
  }
  let page=await freshPage()
  const item=(name,i=0)=>page.locator('[data-help="'+name+'"]:visible').nth(i)
  const button=(name)=>page.getByRole('button',{name,exact:true})
  const click=key=>item(key).click()
  const press=name=>button(name).click()
  const home=async()=>{
    await page.goto(base)
    await item('free').waitFor()
    await page.evaluate(()=>document.fonts.ready)
  }
  const select=async name=>{
    await home()
    await click('resume')
    await page.locator('dialog[open] [data-help="'+name+'"]').click()
    await item('scene').waitFor()
  }
  const file=async (...paths)=>{
    await page.locator('dialog[open] input[type=file][multiple]').setInputFiles(paths.map(path=>resolve('public/examples/'+path)))
    await item('scene').waitFor()
  }
  async function shot(topic,step,element){
    const target=typeof element==='string'?item(element):element
    const filename=topic+'-'+step+(portrait?'-p':'')+'.jpg'
    console.log(filename)
    await target.scrollIntoViewIfNeeded()
    await page.mouse.move(1,1)
    await page.evaluate(()=>document.fonts.ready)
    // Let the editor decode its image or seek the sample video.
    await page.waitForTimeout(180)
    await target.evaluate((el,number)=>{
      const {x,y,width,height}=el.getBoundingClientRect()
      if(x<0||y<0||x+width>innerWidth+1||y+height>innerHeight+1) throw Error('Target outside viewport')
      const root=el.closest('dialog')||document.body
      const ring=document.createElement('div')
      ring.id='guide-marker'
      ring.style.cssText=`position:fixed;z-index:2147483647;pointer-events:none;left:${x-4}px;top:${y-4}px;
        width:${width+8}px;height:${height+8}px;border:5px solid #ffbb19;border-radius:16px;
        box-shadow:0 0 0 2px white,0 0 0 9999px #11254d55`
      const label=document.createElement('strong')
      label.textContent=String(number)
      // The top-left button starts with text on portrait tablets. Keep it readable.
      const labelTop=y>=36?-27:x<36?height-6:-6
      label.style.cssText=`position:absolute;left:${x<36?2:-24}px;top:${labelTop}px;
        width:36px;height:36px;display:grid;place-items:center;border:3px solid white;border-radius:50%;
        font-size:22px;font-weight:850;background:#ffbb19;color:#182748`
      ring.append(label)
      root.append(ring)
    },step)
    await page.screenshot({path:output+'/'+filename,type:'jpeg',quality:84,animations:'disabled'})
    await page.locator('#guide-marker').evaluate(el=>el.remove())
    entries.push({topic,step,filename,viewport})
  }

  await home()
  await shot('start',1,'free')
  await click('free')
  await shot('start',2,button('사진·영상 고르기'))
  await file('practice.mp4')
  const seek=page.locator('input[type=range]:visible').first()
  const position=seconds=>seek.evaluate((slider,time)=>{
    const value=Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value')
    value.set.call(slider,String(time))
    slider.dispatchEvent(new Event('input',{bubbles:true}))
  },seconds)
  async function ready(){
    // A newly imported MP4 may still be waiting for its first decoded frame.
    await position(2.1)
    await page.waitForFunction(()=>{
      const canvas=document.querySelector('[data-help=preview] canvas')
      return canvas?.getContext('2d').getImageData(640,360,1,1).data[3]===255
    })
  }
  await ready()
  await shot('start',3,'play')
  await click('cut')
  await position(2)
  await shot('timeline',1,'ruler')
  await shot('timeline',2,'add-overlay')
  async function insert(track,path){
    const [chooser]=await Promise.all([page.waitForEvent('filechooser'),click('add-'+track)])
    await chooser.setFiles(resolve('public/examples/'+path))
    await item(track+'-clip').waitFor()
    await page.locator('.vr-toast').waitFor({state:'detached'})
  }
  await insert('overlay','school.webp')
  await shot('timeline',3,'overlay-clip')
  await click('overlay-clip')
  await press('왼쪽 위')
  await click('layer-apply')
  await insert('audio','chime.wav')
  await shot('timeline',4,'audio-clip')
  await click('undo')
  await click('undo')
  await click('undo')
  await shot('cut',1,seek)
  await shot('cut',2,'cut-from')
  await click('cut-from')
  await shot('cut',3,'cut-apply')
  await click('cut-apply')
  await shot('cut',4,'play')
  await position(3)
  await page.locator('.vr-toast').waitFor({state:'detached'})
  await shot('split',1,'split')
  await click('split')
  await item('scene',1).click()
  await shot('split',2,'remove')
  await click('remove')
  await shot('split',3,'undo')
  await click('undo')
  await page.locator('.vr-toast').waitFor({state:'detached'})
  await shot('media',1,'add')
  await click('add')
  await shot('media',2,button('사진·영상 고르기'))
  await file('relay.webp')
  await shot('media',3,item('scene',2))
  await shot('order',1,item('scene',2))
  await shot('order',2,'prev')
  await click('prev')
  await click('prev')
  await click('cut')
  await shot('order',3,page.getByLabel('장면 길이',{exact:true}))

  // Recreate the 4 + 8 + 4 second relay in the real editor using only
  // bundled materials. All screenshots below use ordinary editor controls.
  async function race() {
    await home()
    await click('free')
    await file('cheer.webp','relay.webp','school.webp')
    await item('scene',1).click()
    await click('cut')
    for(let i=0;i<8;i++) await press('0.5초 늘리기')
    await page.locator('.vr-toast').waitFor({state:'detached'})
  }
  async function caption(time,text,adjust) {
    await position(time)
    await click('caption-add')
    await item('caption-text').fill(text)
    for(let i=0;i<Math.abs(adjust);i++) await click(adjust>0?'caption-end-more':'caption-end-less')
  }
  async function library(section,key) {
    await click('library')
    await click('library-tab-'+section)
    await click('library-'+key)
    await page.locator('[data-help=library-insert]:enabled').waitFor()
  }
  async function put() {
    await click('library-insert')
    await item('library-insert').waitFor({state:'hidden'})
    await page.locator('.vr-toast').waitFor({state:'detached'})
  }
  await race()
  await caption(5,'달려라, 우리 반!',10)
  await click('cut')
  await shot('timing',1,'caption-clip')
  await click('caption-clip')
  await shot('timing',2,'caption-to')
  for(let i=0;i<10;i++) await click('caption-end-less')
  await shot('timing',3,'caption-times')
  await shot('timing',4,'caption-preview')

  await race()
  await position(0)
  await library('music','upbeat')
  await put()
  await caption(6.5,'출발!',-15)
  await click('cut')
  await position(0)
  await shot('bell',1,'play')
  await position(6.5)
  await shot('bell',2,'library')
  await library('fx','bell')
  await shot('bell',3,'library-listen-bell')
  await put()
  await shot('bell',4,'scene')
  await click('scene')
  await library('photo','school')
  await click('library-append')
  await shot('bell',5,'library-insert')
  await put()
  await position(10.5)
  await shot('bell',6,page.getByRole('button',{name:/시작 종 10.5초.*편집/}))

  await race()
  await library('sticker','badge')
  await put()
  await click('scene')
  await shot('stickers',1,item('scene',1))
  await item('scene',1).click()
  await click('library')
  await shot('stickers',2,'library-tab-sticker')
  await click('library-tab-sticker')
  await click('library-star')
  await page.locator('[data-help=library-insert]:enabled').waitFor()
  await shot('stickers',3,'library-star')
  await put()
  await shot('stickers',4,page.getByRole('button',{name:/최고예요!.*편집/}))

  await race()
  await shot('photos',1,'library')
  await library('photo','school')
  await click('library-overlay')
  await shot('photos',2,'library-overlay')
  await put()
  await shot('photos',3,'undo')
  await click('undo')
  await library('photo','school')
  await click('library-append')
  await shot('photos',4,'library-append')
  await put()
  await shot('photos',5,item('scene',2))

  await select('relay')
  await shot('captions',1,item('scene',1))
  await shot('captions',2,'captions')
  await click('captions')
  await shot('captions',3,'caption-text')
  await click('add-caption')
  await item('caption-text').fill('끝까지 힘내!')
  await shot('overlap',1,'caption-text')
  await shot('overlap',2,button('빈 곳으로 옮기기'))
  await press('빈 곳으로 옮기기')
  await shot('overlap',3,button('가운데'))
  await shot('script',1,'script')
  await click('script')
  await item('script-text').fill('두근두근 이어달리기\n끝까지 힘내자!')
  await shot('script',2,'script-text')
  await click('script-apply')
  await shot('script',3,page.getByLabel('고칠 자막',{exact:true}))
  await shot('transition',1,'transition')
  await click('transition')
  await shot('transition',2,button('천천히 바꾸기'))
  await press('천천히 바꾸기')
  await shot('transition',3,button('적용'))
  await press('적용')
  await click('media')
  await page.locator('.vr-toast').waitFor({state:'detached'})
  await shot('title',1,button('글 화면 추가'))
  await press('글 화면 추가')
  await page.getByLabel('글 화면 내용').fill('우리 반 가을 운동회')
  await shot('title',2,page.getByLabel('글 화면 내용'))
  await shot('title',3,'prev')

  await home()
  await click('free')
  await file('practice.mp4')
  await ready()
  await page.locator('.vr-toast').waitFor({state:'detached'})
  await shot('sound',1,'sound')
  await click('sound')
  await shot('sound',2,'voice')
  await click('voice')
  await shot('sound',3,'voice-count')
  await item('voice-stop').waitFor()
  await page.waitForTimeout(750)
  await shot('sound',4,'voice-stop')
  await click('voice-stop')
  await shot('sound',5,'voice-apply')
  await click('voice-apply')
  await shot('sound',6,page.getByLabel('촬영 소리',{exact:true}))
  await shot('play',1,'fullscreen')
  await click('fullscreen')
  await click('play')
  await shot('play',2,'play')
  await click('play')
  await shot('play',3,button('여기 고치기'))
  await press('여기 고치기')
  await shot('save',1,'save')
  await click('save')
  await shot('save',2,page.getByLabel('발표용 파일 이름'))
  await shot('save',3,button('영상 만들기'))
  await press('계속 편집')
  await shot('resume',1,'rename')
  await click('rename')
  const alias=page.getByLabel('작품 별칭',{exact:true})
  await alias.fill('운동장 소식')
  await shot('resume',2,alias)
  await press('적용')
  await shot('resume',3,'finish')
  await shot('backup',1,'finish')
  await click('finish')
  await shot('backup',2,'backup')
  await shot('resume',4,button('적용하고 저장'))
  await press('적용하고 저장')
  await button('처음 화면으로').waitFor()
  await press('처음 화면으로')
  await shot('resume',5,'resume')
  await shot('backup',3,'restore')

  await home()
  await shot('news',1,'start-news')
  await click('start-news')
  await shot('news',2,'studio-blue')
  await click('studio-blue')
  await item('news-title').fill('우리 반 가을 운동회')
  await shot('news',3,'news-title')
  await shot('camera',1,'news-camera')
  await shot('camera',2,'news-main')
  await click('news-desk')
  await shot('camera',3,page.getByLabel('책상 높이'))
  await click('save')
  const missing=page.getByRole('button',{name:/출처 없음/}).first()
  await shot('check',1,missing)
  await missing.click()
  await shot('check',2,'news-details')
  await click('news-details')
  await item('news-source').fill('우리 모둠이 찍음')
  await item('news-date').fill('2026. 10. 12.')
  await shot('check',3,'news-source')
  await home()
  await click('resume')
  const aliasDelete=page.getByRole('dialog',{name:'이어서 만들기'}).getByRole('button',{name:'운동장 소식 삭제'})
  await shot('cleanup',1,aliasDelete)
  await aliasDelete.click()
  await shot('cleanup',2,button('작품 지우기'))
  await press('취소')
  await page.close()
  page=await freshPage()
  await home()
  await item('relay').waitFor()

  // Force a real IndexedDB write failure in this isolated browser profile.
  const session=await page.context().newCDPSession(page)
  await session.send('Storage.overrideQuotaForOrigin',{origin:new URL(base).origin,quotaSize:1})
  await click('relay')
  await shot('cleanup',3,button('다시 시도'))
  await page.close()
}
