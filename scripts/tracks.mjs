// node scripts/tracks.mjs — only bundled examples in an isolated browser.
import { chromium, expect } from '@playwright/test'
import { resolve } from 'node:path'
import { createServer } from 'vite'

const server=await createServer({server:{host:'127.0.0.1',port:5305,strictPort:true}})
await server.listen()
const browser=await chromium.launch({executablePath:process.env.CHROMIUM || '/usr/bin/chromium'})
try {
  const page=await browser.newPage({viewport:{width:1024,height:640},locale:'ko-KR',hasTouch:true,isMobile:true})
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  page.setDefaultTimeout(5000)
  const button=name=>page.getByRole('button',{name,exact:true})
  const item=name=>page.locator('[data-help="'+name+'"]')
  const example=name=>resolve('public/examples/'+name)
  await page.goto(server.resolvedUrls.local[0])
  await item('free').tap()
  await page.locator('dialog input[type=file]').setInputFiles(['school.webp','relay.webp','cheer.webp'].map(example))
  await expect(button('줄 추가')).toBeVisible()
  await expect(button('화면 2 기본 자료함')).toHaveCount(0)
  for(const kind of ['화면','소리']){
    await button('줄 추가').tap()
    await button(kind+' 줄 추가').tap()
    await expect(button(kind+' 2 기본 자료함')).toBeInViewport({ratio:1})
  }
  for(const row of [item('scene').first(),item('ruler'),button('소리 2 기본 자료함')]){
    await expect(row).toBeInViewport({ratio:1})
    expect((await row.boundingBox()).height).toBeGreaterThanOrEqual(48)
  }
  const ruler=await item('ruler').boundingBox()
  await page.touchscreen.tap(ruler.x+ruler.width/2,ruler.y+16)
  async function addFile(name,file){
    const [picker]=await Promise.all([page.waitForEvent('filechooser'),item(name).tap()])
    await picker.setFiles(example(file))
  }
  await addFile('add-audio','chime.wav')
  await expect(item('audio-clip')).toHaveCount(1)
  await addFile('add-audio-2','chime.wav')
  await expect(item('audio-clip')).toHaveCount(2)
  const clip=lane=>page.getByRole('group',{name:'소리 '+lane}).getByRole('button')
  await clip(2).tap()
  await page.getByRole('checkbox',{name:'장면과 함께 이동'}).check()
  await item('layer-apply').tap()
  await item('scene').first().tap()
  await item('add').tap()
  await button('글 화면 넣기').tap()
  await expect(clip(1)).toHaveAccessibleName(/6초부터/)
  await expect(clip(2)).toHaveAccessibleName(/10초부터/)
  await item('undo').tap()
  await expect(clip(2)).toHaveAccessibleName(/6초부터/)
  console.log('소리 2만 장면에 연결해 사진과 함께 4초 밀고 한 번에 되돌렸어요.')
  await button('줄 추가').tap()
  await button('소리 2 삭제').tap()
  await expect(page.getByRole('dialog')).toContainText('자료 1개')
  await button('취소').tap()
  await expect(item('audio-clip')).toHaveCount(2)
  await button('줄 추가').tap()
  await button('소리 2 삭제').tap()
  await button('함께 삭제').tap()
  await expect(item('audio-clip')).toHaveCount(1)
  await item('undo').tap()
  await expect(clip(2)).toHaveAccessibleName(/6초부터/)
  console.log('줄 삭제 전 개수를 알리고 취소와 되돌리기를 모두 확인했어요.')
  await item('scene').first().tap()
  await item('media').tap()
  await page.touchscreen.tap(ruler.x+ruler.width/2,ruler.y+16)
  await expect(item('add')).toHaveAccessibleName(/2번 뒤/)
  await expect(item('panel')).toContainText('1번 장면 뒤에 추가')
  await button('글 화면 추가').tap()
  await expect(item('scene').nth(1)).toHaveAccessibleName(/제목을 써 보세요/)
  await expect(clip(2)).toHaveAccessibleName(/10초부터/)
  await item('remove').tap()
  await expect(clip(2)).toHaveAccessibleName(/6초부터/)
  console.log('재생 위치와 장면 선택이 달라도 표시된 장면 뒤에 이어 붙여요.')
  await item('captions').tap()
  await item('caption-add').tap()
  for(const [width,height] of [[1024,640],[1280,800]]){
    await page.setViewportSize({width,height})
    await expect(button('이 자막만 재생')).toBeInViewport({ratio:1})
    await expect(button('기본 자료함')).toBeInViewport({ratio:1})
  }
  expect(errors).toEqual([])
  console.log('작은 화면에서도 새 줄을 열면 장면·시간 눈금과 추가한 줄이 함께 보여요.')
} finally {
  await browser.close()
  await server.close()
}
