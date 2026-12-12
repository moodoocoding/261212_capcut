import { expect } from '@playwright/test'

// The same tests run inside an existing edited work. They must never open
// a device picker, add an undo entry or change the student's playhead.
export async function checkTimelineLessons(page) {
  const guide=page.getByRole('dialog',{name:'따라 하기',exact:true})
  const mark=key=>guide.locator('[data-help="'+key+'"]:visible')
  const button=name=>guide.getByRole('button',{name,exact:true})
  const passed=guide.getByText(/연습 성공/)
  async function practice(name){
    if(await button('목록').isVisible()) await button('목록').click()
    await guide.getByRole('button',{name}).click()
    await button('직접 해 보기').click()
    await expect(mark('timeline')).toBeVisible()
    await expect(passed).not.toBeVisible()
  }

  await practice(/자막 시간 맞추기/)
  await mark('caption-clip').first().click()
  await expect(guide.getByLabel('자막 내용')).toHaveValue('달려라, 우리 반!')
  for(let n=0;n<9;n++) await mark('caption-end-less').click()
  await expect(passed).not.toBeVisible()
  await mark('caption-end-less').click()
  await expect(passed).toBeVisible()
  await guide.getByLabel('자막 내용').fill('글이 달라졌어요')
  await expect(passed).not.toBeVisible()
  await button('되돌리기').click()
  await expect(passed).toBeVisible()

  const library=async (section,id)=>{
    await mark('library').click()
    await mark('library-tab-'+section).click()
    await mark('library-'+id).click()
  }
  const insert=async()=>{
    await mark('library-insert').click()
    await expect(mark('library-insert')).not.toBeVisible()
  }

  await practice(/음악과 시작 종/)
  const at=guide.getByLabel('연습 작품 재생 위치')
  await expect(at).toHaveValue('0')
  await library('fx','bell')
  await insert()
  await expect(passed).not.toBeVisible()
  await button('되돌리기').click()
  await mark('scene').nth(1).click()
  for(let i=0;i<25;i++) await at.press('ArrowRight')
  await library('fx','bell')
  await mark('library-listen-bell').click()
  await expect(mark('library-destination')).toContainText('소리 2 · 6.5초')
  await insert()
  await expect(mark('audio-clip')).toHaveCount(2)
  await expect(passed).not.toBeVisible()
  await mark('audio-clip').last().click()
  await mark('layer-follow').uncheck()
  await mark('layer-apply').click()
  await button('되돌리기').click()
  await mark('scene').first().click()
  await library('photo','school')
  await mark('library-append').click()
  await insert()
  await expect(passed).toBeVisible()
  await expect(guide.getByText(/10.5초에 울려요/)).toBeVisible()
  await button('되돌리기').click()
  await expect(passed).not.toBeVisible()

  await practice(/스티커 겹치기/)
  await mark('scene').nth(1).click()
  await library('sticker','star')
  await expect(mark('library-destination')).toContainText('화면 2')
  await insert()
  await expect(mark('overlay-clip')).toHaveCount(2)
  await expect(passed).toBeVisible()

  await practice(/사진 겹치기와 이어 붙이기/)
  await mark('scene').nth(1).click()
  await library('photo','school')
  await mark('library-overlay').click()
  await insert()
  await expect(at).toHaveAttribute('max','16')
  await expect(passed).not.toBeVisible()
  await button('되돌리기').click()
  await library('photo','school')
  await mark('library-append').click()
  await insert()
  await expect(at).toHaveAttribute('max','20')
  await expect(passed).toBeVisible()
}
