// npm run build && node scripts/workshop.mjs. Uses only bundled classroom materials.
import { chromium, expect } from '@playwright/test'
import { mkdir } from 'node:fs/promises'
import { resolve } from 'node:path'
import { preview } from 'vite'

const output = resolve(process.env.EVIDENCE_DIR || '.scratch/workshop')
await mkdir(output,{recursive:true})
const server = await preview({preview:{host:'127.0.0.1',port:5355,strictPort:true}})
const browser = await chromium.launch({executablePath:process.env.CHROMIUM || '/usr/bin/chromium'})
try {
  const page = await browser.newPage({viewport:{width:1280,height:800},locale:'ko-KR',hasTouch:true,isMobile:true})
  page.setDefaultTimeout(8000)
  const errors = []
  page.on('pageerror',e=>errors.push(e.message))
  const item = name=>page.locator('[data-help="'+name+'"]')
  const tap = name=>item(name).tap()
  const button = name=>page.getByRole('button',{name,exact:true})
  const dialog = page.getByRole('dialog')
  const scene = n=>item('scene').nth(n-1)
  const clip = lane=>page.getByRole('group',{name:lane,exact:true}).getByRole('button')
  const slider = async (name,value)=>page.getByLabel(name,{exact:true}).evaluate((el,n)=>{
    el.valueAsNumber = n
    el.dispatchEvent(new Event('input',{bubbles:true}))
  },value)
  async function seek(seconds) {
    await slider('전체 재생 위치',seconds)
    await expect(item('ruler')).toHaveAttribute('aria-valuenow',String(seconds))
  }
  async function photo(name) {
    await expect(page.locator('.vr-toast')).toHaveCount(0,{timeout:7000})
    await expect(page.getByRole('banner')).toContainText('저장됨')
    await page.screenshot({path:resolve(output,name+'.png'),animations:'disabled',caret:'hide'})
  }
  async function put(summary) {
    await expect(item('library-destination')).toContainText(summary)
    await tap('library-insert')
    await expect(dialog).toHaveCount(0)
  }
  const name = '우리 반 운동회'
  const url = server.resolvedUrls.local[0]
  page.on('request',req=>{
    if (req.url().startsWith('http') && !req.url().startsWith(url)) errors.push(req.url())
  })
  await page.goto(url)
  await tap('free')
  await dialog.locator('input[type=file]').setInputFiles(resolve('public/examples/school.webp'))
  await expect(item('caption-add')).toBeVisible()
  await expect(item('library')).toBeVisible()
  await tap('rename')
  await page.getByLabel('작품 별칭',{exact:true}).fill(name)
  await button('적용').tap()
  await tap('media')
  await page.getByLabel('자료 출처',{exact:true}).fill('우리반 영상실 · 예시 사진 · 학교 전경')
  for (const [i,id] of ['relay','cheer','school'].entries()) {
    await button('장면 기본 자료함').tap()
    await tap('library-'+id)
    await put((i+1)+'번 장면 뒤')
  }
  await expect(item('scene')).toHaveCount(4)
  await expect(item('ruler')).toHaveAttribute('aria-valuemax','16')
  const cheer = '달려라, 우리 반!'
  for (const [at,text] of [[0.5,'드디어 운동회 날!'],[8.5,'목청껏 응원해요!'],[12.5,'함께 달려서 더 즐거웠어요.'],[5,cheer]]) {
    await seek(at)
    await tap('caption-add')
    await item('caption-text').fill(text)
  }
  const caption = item('caption-clip').filter({hasText:cheer})
  async function drag(target,delta) {
    const box = await target.boundingBox()
    const x = box.x+box.width/2, y = box.y+box.height/2
    const scale = (await item('ruler').boundingBox()).width / 16
    await page.mouse.move(x,y)
    await page.mouse.down()
    await page.mouse.move(x+delta*scale,y,{steps:8})
    await page.mouse.up()
  }
  await drag(item('caption-to'),-.5)
  await expect(caption).toHaveAccessibleName(/5.0초 ~ 7.5초/)
  await drag(caption,-.5)
  await expect(caption).toHaveAccessibleName(/4.5초 ~ 7.0초/)
  await drag(item('caption-from'),.5)
  await expect(caption).toHaveAccessibleName(/5.0초 ~ 7.0초/)
  await drag(item('caption-to'),1)
  await tap('caption-end-less')
  await expect(caption).toHaveAccessibleName(/5.0초 ~ 7.9초/)
  await tap('caption-end-more')
  await expect(caption).toHaveAccessibleName(/5.0초 ~ 8.0초/)
  await seek(6.5)
  await photo('timing')
  if (await button('타임라인 축소').isEnabled()) await button('타임라인 축소').tap()
  await photo('four')
  console.log('자막 양끝·가운데 이동과 0.1초 조절 통과')

  await seek(0)
  await tap('library')
  await tap('library-tab-music')
  await tap('library-upbeat')
  await put('소리 1 · 0.0초부터 16.0초까지')
  await seek(4)
  await tap('library')
  await tap('library-tab-sticker')
  await tap('library-badge')
  await put('화면 1 · 4.0초부터 8.0초까지')
  await clip('화면 1').tap()
  await expect(item('layer-follow')).toBeChecked()
  await slider('길이',7)
  await slider('화면 크기',.25)
  await tap('layer-apply')
  await seek(6)
  await tap('add-lane')
  await button('화면 줄 추가').tap()
  await button('화면 2 기본 자료함').tap()
  await tap('library-star')
  await put('화면 2 · 6.0초부터 9.0초까지')
  await clip('화면 2').tap()
  await button('오른쪽 아래').tap()
  await slider('화면 크기',.23)
  await tap('layer-apply')
  await seek(6.5)
  await tap('library')
  await tap('library-listen-bell')
  await expect.poll(()=>dialog.locator('audio').evaluate(el=>el.currentTime)).toBeGreaterThan(0)
  await expect(button('시작 종 미리 듣기')).toBeVisible()
  await photo('shelf')
  await put('소리 2 · 6.5초부터 8.0초까지')
  await photo('six')
  async function checkArrangement() {
    await expect(item('ruler')).toHaveAttribute('aria-valuemax','16')
    await expect(caption).toHaveAccessibleName(/5.0초 ~ 8.0초/)
    await expect(clip('화면 1')).toHaveAccessibleName(/우리 반 뉴스 4초부터 7초 장면과 함께 이동/)
    await expect(clip('화면 2')).toHaveAccessibleName(/최고예요! 6초부터 3초 장면과 함께 이동/)
    await expect(clip('소리 1')).toHaveAccessibleName('신나는 발걸음 0초부터 16초 편집')
    await expect(clip('소리 2')).toHaveAccessibleName(/시작 종 6.5초부터 1.5초 장면과 함께 이동/)
  }
  await checkArrangement()
  await tap('library')
  await expect(item('library-insert')).toBeDisabled()
  await expect(item('library-destination')).toContainText('빈 곳')
  await button('닫기').tap()
  await scene(1).tap()
  await tap('library')
  await tap('library-tab-photo')
  await tap('library-sprout')
  await tap('library-append')
  await put('1번 장면 뒤 · 4.0초부터 8.0초까지')
  await expect(item('ruler')).toHaveAttribute('aria-valuemax','20')
  await expect(caption).toHaveAccessibleName(/9.0초 ~ 12.0초/)
  await expect(clip('화면 1')).toHaveAccessibleName(/우리 반 뉴스 8초부터 7초/)
  await expect(clip('화면 2')).toHaveAccessibleName(/최고예요! 10초부터 3초/)
  await expect(clip('소리 1')).toHaveAccessibleName('신나는 발걸음 0초부터 16초 편집')
  await expect(clip('소리 2')).toHaveAccessibleName(/시작 종 10.5초부터 1.5초/)
  await seek(10.5)
  await tap('captions')
  await photo('insert')
  await tap('undo')
  await checkArrangement()
  await seek(6.5)
  console.log('사진 삽입, 장면을 따르는 자막·스티커·종, 고정 음악 및 되돌리기 통과')

  async function save() {
    await tap('finish')
    await button('적용하고 저장').tap()
    await button('처음 화면으로').waitFor()
  }
  async function download(link,file) {
    const [d] = await Promise.all([page.waitForEvent('download'),page.getByRole('link',{name:link}).click()])
    const path = resolve(output,file ?? d.suggestedFilename())
    await d.saveAs(path)
    return path
  }
  await save()
  await tap('backup')
  const backup = await download('백업 파일 받기','workshop.vroom')
  await button('처음 화면으로').tap()
  await page.reload()
  await page.getByText(name,{exact:true}).first().tap()
  await checkArrangement()
  await expect(item('ruler')).toHaveAttribute('aria-valuenow','6.5')
  await tap('captions')
  await page.setViewportSize({width:1024,height:640})
  await button('소리 2 보기').tap()
  for (const item of [caption,scene(2),clip('소리 2')]) await expect(item).toBeInViewport({ratio:.98})
  await photo('compact')
  await page.setViewportSize({width:800,height:1280})
  await expect(item('caption-text')).toHaveValue(cheer)
  await expect(item('caption-to')).toBeInViewport({ratio:.98})
  await photo('portrait')
  await item('caption-preview').scrollIntoViewIfNeeded()
  await photo('portrait-timing')
  await page.setViewportSize({width:1280,height:800})
  await save()
  await button('처음 화면으로').tap()
  await tap('restore')
  await dialog.locator('input[type=file]').setInputFiles(backup)
  await checkArrangement()
  await expect(item('ruler')).toHaveAttribute('aria-valuenow','6.5')
  console.log('저장하고 다시 열기, 백업 복원 통과')

  await tap('save')
  await page.getByLabel('발표용 파일 이름').fill(name)
  await button('영상 만들기').tap()
  const video = dialog.locator('video')
  await video.waitFor({timeout:120000})
  await expect.poll(()=>video.evaluate(el=>Math.abs(el.duration-16))).toBeLessThan(.25)
  await download(/(MP4|WebM) 파일 받기/)
  const decoded = await video.evaluate(async el=>{
    const canvas = document.createElement('canvas')
    canvas.width = el.videoWidth
    canvas.height = el.videoHeight
    const ctx = canvas.getContext('2d',{willReadFrequently:true})
    // Sample broad colour areas, allowing for video compression and antialiased text.
    function matches(x,y,w,h,r,g,b) {
      const px = ctx.getImageData(x,y,w,h).data
      let count = 0
      for(let i=0;i<px.length;i+=4) {
        if (Math.abs(px[i]-r)<40 && Math.abs(px[i+1]-g)<40 && Math.abs(px[i+2]-b)<40) count++
      }
      return count > w*h*.35
    }
    const frames = []
    for (const time of [4.9,5.05,6.5,7.9,8.05]) {
      // Wait for the requested frame to reach the screen, not just the seek event.
      await new Promise((resolve,reject)=>{
        const timer = setTimeout(()=>reject(Error(time+'초 화면을 확인할 수 없어요.')),5000)
        function presented(_,frame) {
          if (Math.abs(frame.mediaTime-time)>.04) return el.requestVideoFrameCallback(presented)
          clearTimeout(timer)
          resolve()
        }
        el.requestVideoFrameCallback(presented)
        el.currentTime = time
      })
      ctx.drawImage(el,0,0)
      frames.push([
        matches(28,28,320,98,23,68,188),       // Blue news badge
        matches(950,600,300,92,114,62,190),   // Purple star
        matches(475,590,330,80,11,19,36)      // Dark caption background
      ])
    }
    const context = new AudioContext()
    const buffer = await context.decodeAudioData(await (await fetch(el.src)).arrayBuffer())
    const data = buffer.getChannelData(0)
    const peak = time=>data.slice(time*buffer.sampleRate,(time+.1)*buffer.sampleRate)
      .reduce((max,value)=>Math.max(max,Math.abs(value)),0)
    await context.close()
    return {frames,peaks:[peak(2.1),peak(6.35),peak(6.5),peak(8.1)]}
  })
  expect(decoded.frames).toEqual([
    [true,false,false], [true,false,true], [true,true,true], [true,true,true], [true,true,false]
  ])
  expect(decoded.peaks.every(peak=>peak>.01)).toBeTruthy()
  expect(decoded.peaks[2]).toBeGreaterThan(3*decoded.peaks[1])
  console.log('16초 영상의 스티커 2개, 자막 시작·끝과 6.5초 종소리 확인',decoded)
  await button('편집으로').tap()
  expect(errors).toEqual([])
} finally {
  await browser.close()
  await server.close()
}
