// node scripts/recovery.mjs · fault injection in a disposable profile using local examples only.
import assert from 'node:assert/strict'
import { chromium } from '@playwright/test'
import { createServer } from 'vite'

const server = await createServer({optimizeDeps:{include:['mediabunny','idb']},cacheDir:'.scratch/recovery-cache',server:{host:'127.0.0.1',port:5374}})
await server.listen()
const browser = await chromium.launch({executablePath:process.env.CHROMIUM || '/usr/bin/chromium'})
try {
  const page = await browser.newPage({locale:'ko-KR',viewport:{width:1024,height:640}})
  page.setDefaultTimeout(12000)
  await page.goto(server.resolvedUrls.local[0])
  const original = await page.evaluate(async()=>{
    const {newProject,newScene,newCaption} = await import('/src/types.ts')
    const {saveProject,readAsset} = await import('/src/store.ts')
    const {placeLayer} = await import('/src/layers.ts')
    const {openDB} = await import('/node_modules/idb/build/index.js')
    const photo = await readAsset(await (await fetch('/examples/sprout.webp')).blob())
    const work = newProject('가상 과학반',[{...newScene(photo),captions:[newCaption('새싹',3)]},newScene(photo)])
    work.layers = [placeLayer(work,photo,1.5,{lane:2})]
    const video = await readAsset(await (await fetch('/examples/device-720.mp4')).blob())
    work.layers.push({...placeLayer(work,video,5.5,{lane:1}),offset:7,length:2})
    await saveProject(work)
    const db = await openDB('classroom-video-studio')
    await db.delete('assets',[work.id,photo.id])
    await db.delete('assets',[work.id,video.id])
    db.close()
    return work.id
  })
  await page.reload()
  const open = () => page.getByText('가상 과학반',{exact:true}).click()
  const dialog = page.getByRole('dialog')
  const click = name => dialog.getByRole('button',{name,exact:true}).click()
  await open()
  const report = await page.getByRole('dialog',{name:'빠진 자료가 있어요'}).innerText()
  assert.match(report,/1번 장면/)
  assert.match(report,/2번 장면/)
  assert.match(report,/화면 2.*1\.5초/)
  await click('다시 시도')
  await click('취소')
  await open()
  await click('백업 불러오기')
  await dialog.getByRole('button',{name:'백업 파일 고르기'}).waitFor()
  await click('닫기')
  console.log('사라진 원본의 모든 위치 표시와 재시도·취소·백업 선택 통과')
  const choose = async file => {
    const [chooser] = await Promise.all([page.waitForEvent('filechooser'),click('다른 파일 고르기')])
    await chooser.setFiles('public/examples/'+file)
  }
  await open()
  await choose('chime.wav')
  assert.match(await dialog.getByRole('alert').innerText(),/사진/)
  await choose('school.webp')
  await dialog.getByText(/화면 1.*5\.5초/).waitFor()
  await choose('practice.mp4')
  assert.match(await dialog.getByRole('alert').innerText(),/9초/)
  await choose('device-720.mp4')
  await page.locator('[data-help="finish"]').click()
  await click('적용하고 저장')
  await click('처음 화면으로')
  const state = await page.evaluate(async id => {
    const {listProjects,loadProject} = await import('/src/store.ts')
    const cards = await listProjects()
    const copy = await loadProject(cards.find(c=>c.id!==id).id)
    const [photo,video] = copy.layers
    return [cards.length,copy.name,copy.scenes[0].captions[0].text,
      copy.scenes.every(s=>s.media.id===photo.media.id),photo.start,photo.lane,video.offset,video.length]
  },original)
  assert.deepEqual(state,[2,'가상 과학반 복구본','새싹',true,1.5,2,7,2])
  await open()
  await dialog.getByText(/1번 장면/).waitFor()
  console.log('종류·잘라 쓴 길이 검사와 복구본 저장, 이전 작품 보존 통과')
  await click('취소')
  // Legacy projects only referenced the source ID and did not record the original kind.
  await page.evaluate(async id => {
    const {openDB} = await import('/node_modules/idb/build/index.js')
    const db = await openDB('classroom-video-studio')
    const record = await db.get('projects',id)
    delete record.sources
    await db.put('projects',record,id)
    db.close()
  },original)
  await open()
  const kinds = dialog.getByRole('combobox')
  await kinds.selectOption({label:'사진'})
  await choose('school.webp')
  await dialog.getByText(/추가 자료 1/).waitFor()
  await kinds.selectOption({label:'영상'})
  await choose('chime.wav')
  assert.match(await dialog.getByRole('alert').innerText(),/영상/)
  await click('취소')
  console.log('옛 저장본의 종류 직접 선택과 취소 통과')
} finally {
  await browser.close()
  await server.close()
}
