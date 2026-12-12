// npm run build && node scripts/captions.mjs · local examples only
import { chromium, expect } from '@playwright/test'
import { resolve } from 'node:path'
import { preview } from 'vite'

const server = await preview({preview:{host:'127.0.0.1',port:5304,strictPort:true}})
const browser = await chromium.launch({executablePath:process.env.CHROMIUM || '/usr/bin/chromium'})
try {
  const page = await browser.newPage({viewport:{width:1280,height:800},locale:'ko-KR',hasTouch:true,isMobile:true})
  const item = name => page.locator('[data-help="'+name+'"]')
  const tap = name => item(name).tap()
  const slider = (label,value) => page.getByLabel(label,{exact:true}).evaluate((el,value)=>{
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(el,String(value))
    el.dispatchEvent(new Event('input',{bubbles:true}))
  },value)
  const seek = seconds => slider('전체 재생 위치',seconds)
  page.setDefaultTimeout(5000)
  await page.goto(server.resolvedUrls.local[0])
  await tap('free')
  const files = ['school.webp','practice.mp4','cheer.webp'].map(name=>resolve('public/examples/'+name))
  await page.locator('dialog input[type=file]').setInputFiles(files)
  await item('scene').first().waitFor()
  await seek(5)
  await tap('caption-add')
  await expect(item('caption-text')).toBeFocused()
  await tap('cut')
  await tap('caption-add')
  await expect(item('caption-text')).toBeFocused()
  await item('caption-text').fill('달려라,\n우리 반!')
  await expect(item('caption-clip')).toHaveCount(1)
  await expect(item('caption-times')).toContainText('5.0초')
  await expect(item('caption-times')).toContainText('8.0초')
  console.log('빈 자막 다시 열기, 장면 경계 뒤의 작품 시각과 한글 입력 통과')

  const head = page.getByLabel('전체 재생 위치',{exact:true})
  const drag = async (name,seconds) => {
    const tick = (await item('scene').nth(1).boundingBox()).width / 8
    const box = await item(name).boundingBox()
    expect(box.height).toBeGreaterThanOrEqual(48)
    expect(box.width).toBeGreaterThanOrEqual(48)
    const x = box.x + box.width/2, y = box.y+box.height/2
    await page.mouse.move(x,y)
    await page.mouse.down()
    await page.mouse.move(x+tick*seconds,y,{steps:8})
    await page.mouse.up()
  }
  await drag('caption-to',1)
  await expect(item('caption-times')).toContainText('9.0초')
  await expect(head).toHaveValue('8.9')
  await drag('caption-clip',1)
  await expect(item('caption-times')).toContainText('6.0초')
  await expect(item('caption-times')).toContainText('10.0초')
  await tap('undo')
  await drag('caption-from',-1)
  await expect(item('caption-times')).toContainText('4.0초')
  await tap('undo')
  await drag('caption-to',-1)
  await expect(head).toHaveValue('7.9')
  await tap('caption-end-less')
  await expect(head).toHaveValue('7.8')
  await tap('undo')
  await expect(item('caption-times')).toContainText('8.0초')
  await expect(item('caption-text')).toHaveValue('달려라,\n우리 반!')
  console.log('손잡이 길이와 가운데 이동, 되돌리기, 마지막 글이 보이는 시각 통과')

  const dialog = page.getByRole('dialog')
  await seek(5)
  await tap('caption-add')
  await item('caption-text').fill('두 번째')
  await expect(item('caption-times')).toContainText('8.0초')
  await expect(item('caption-times')).toContainText('11.0초')
  await tap('caption-list')
  await dialog.getByRole('button',{name:/달려라/}).tap()
  await expect(head).toHaveValue('5')
  await expect(item('caption-text')).toHaveValue('달려라,\n우리 반!')
  await tap('caption-end-more')
  await page.getByRole('button',{name:'빈 곳으로 옮기기'}).tap()
  await expect(item('caption-clip')).toContainText('2개')
  await tap('caption-clip')
  await expect(dialog).toContainText('가운데')
  await dialog.getByRole('button',{name:/아래.*두 번째/}).tap()
  await expect(item('caption-text')).toHaveValue('두 번째')
  await expect(head).toHaveValue('8')
  await seek(4)
  await tap('caption-add')
  await expect(item('caption-times')).toContainText('5.0초')
  console.log('다음 빈 구간에 넣기, 겹친 자막과 전체 자막 목록에서 선택 통과')

  for (const total of [60,180]) {
    await page.goto(server.resolvedUrls.local[0])
    await tap('free')
    await page.locator('dialog input[type=file]').setInputFiles(Array(total/30).fill(files[0]))
    await item('scene').first().waitFor()
    for (let i=0; i<total/30; i++) {
      await item('scene').nth(i).tap()
      await tap('cut')
      await slider('장면 길이',30)
    }
    await expect(head).toHaveAttribute('max',String(total))
    await seek(total-1)
    await tap('caption-add')
    await item('caption-text').fill('마지막 1초')
    await tap('cut')
    await tap('caption-list')
    await dialog.getByRole('button',{name:/마지막 1초/}).tap()
    for (const [width,height] of [[1280,800],[800,1280],[1024,640]]) {
      await page.setViewportSize({width,height})
      await expect(item('caption-text')).toHaveValue('마지막 1초')
      await expect(item('caption-from')).toBeInViewport({ratio:.99})
      await expect(item('caption-to')).toBeInViewport({ratio:.99})
      for (const name of ['caption-from','caption-clip','caption-to']) {
        const box = await item(name).boundingBox()
        expect(box.width).toBeGreaterThanOrEqual(48)
        expect(box.height).toBeGreaterThanOrEqual(48)
      }
    }
    await tap('caption-end-less')
    await expect(head).toHaveValue(String(total-.2))
  }
  console.log('60초·180초 작품의 짧은 자막 선택, 화면 회전과 48픽셀 손잡이 통과')
} finally {
  await browser.close()
  await server.close()
}
