// Run with node scripts/storage.mjs from the project root (CHROMIUM can point to a local binary).
import assert from 'node:assert/strict'
import { chromium } from '@playwright/test'
import { createServer } from 'vite'
import { existsSync } from 'node:fs'

const server = await createServer({ cacheDir: '.scratch/storage-cache', optimizeDeps: { include: ['mediabunny','idb'] }, server: { host: '127.0.0.1', port: 5311 } })
await server.listen()
const context = await chromium.launchPersistentContext('', {
  executablePath: process.env.CHROMIUM || (existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : undefined),
})
try {
  const url = server.resolvedUrls.local[0] + 'storage-test.html'
  await context.route(url, route => route.fulfill({ contentType: 'text/html', body: '<!doctype html><html lang="ko"></html>' }))
  async function open() {
    const page = await context.newPage()
    await page.goto(url)
    await page.evaluate(async () => {
      Object.assign(window, await import('/src/store.ts'), await import('/src/types.ts'))
    })
    return page
  }
  const first = await open()
  // T02 · 정상 사진은 보이고 확장자가 다르거나 깨진 자료만 거절한다.
  const result = await first.evaluate(async () => {
    const photo = await (await fetch('/examples/sprout.webp')).blob()
    const media = await readAsset(new File([photo], 'photo.webp'))
    window.project = newProject('과학 1', [newScene(media), newScene(media)])
    const invalid = [new File([photo], 'photo.mp4'), new File(['no'], 'photo.jpg')]
    return [media.kind, media.thumb.startsWith('data:image/'), ...await Promise.all(
      invalid.map(file => readAsset(file).then(() => false, () => true))
    )]
  })
  assert.deepEqual(result, ['image', true, true, true])
  console.log('T02 사진 가져오기 통과')
  // T06 · 기기에서 녹음한 음성과 카메라 대용 캔버스 영상을 다시 읽는다.
  const media = await first.evaluate(async () => {
    const context = new AudioContext()
    await context.resume()
    const source = context.createOscillator()
    const speaker = context.createMediaStreamDestination()
    source.connect(speaker)
    source.start()
    const canvas = document.createElement('canvas')
    const drawing = canvas.getContext('2d')
    const interval = setInterval(() => drawing.fillRect(0, 0, 120, 120), 40)
    const video = canvas.captureStream(25)
    video.addTrack(speaker.stream.getAudioTracks()[0])
    const record = stream => new Promise(resolve => {
      const recorder = new MediaRecorder(stream)
      recorder.ondataavailable = e => resolve(e.data)
      recorder.start()
      setTimeout(() => recorder.stop(), 800)
    })
    const [clip, voice] = await Promise.all([record(video), record(speaker.stream)])
    clearInterval(interval)
    await context.close()
    video.getTracks().forEach(t => t.stop())
    const a = await readAsset(clip)
    const b = await readAsset(voice)
    project.scenes.push({ ...newScene(a), voice: b, captions: [newCaption('싹', a.duration)] })
    project.index = 2
    project.time = 0.1
    return [a.kind, b.kind, a.duration > 0, b.duration > 0, a.thumb.startsWith('data:image/')]
  })
  assert.deepEqual(media, ['video', 'audio', true, true, true])
  console.log('T06 녹음과 촬영 읽기 통과')
  // T31 · 백업에서 사진·자막·목소리를 새 사본으로 열고 부분 손상을 거부한다.
  const recovery = await first.evaluate(async () => {
    const file = await backup(project)
    const copy = await restore(file)
    const damaged = new Blob([file.slice(0, -1), new Uint8Array([(await file.slice(-1).bytes())[0] ^ 1])])
    return [
      copy.scenes[0].media.id !== project.scenes[0].media.id,
      copy.scenes[0].media.id === copy.scenes[1].media.id,
      copy.scenes[2].voice.blob.size === project.scenes[2].voice.blob.size,
      copy.scenes[2].captions[0].text, copy.time,
      await restore(damaged).then(() => false, () => true),
    ]
  })
  assert.deepEqual(recovery, [true, true, true, '싹', 0.1, true])
  console.log('T31 편집용 백업 복원과 손상 검사 통과')
  // T19 · 저장 후 새 탭에서 이어서 만들기.
  const cdp = await context.newCDPSession(first)
  const origin = new URL(url).origin
  await cdp.send('Storage.overrideQuotaForOrigin', { origin, quotaSize: 1024 * 1024 })
  const id = await first.evaluate(async () => {
    await saveProject(project)
    return project.id
  })
  const next = await open()
  const state = await next.evaluate(async id => {
    const [entry] = await listProjects()
    const p = await loadProject(id)
    return [entry.name, entry.count, p.index, p.time, p.scenes[2].voice.blob.size > 0, p.scenes[2].captions[0].text]
  }, id)
  assert.deepEqual(state, ['과학 1', 3, 2, 0.1, true, '싹'])
  console.log('T19 새 탭에서 저장본 열기 통과')
  // T09 · 한 탭이 편집하는 동안 두 번째 탭은 덮어쓰거나 삭제할 수 없다.
  await first.evaluate(async () => { window.release = await lock(project.id) })
  const conflict = await next.evaluate(async id => {
    const p = await loadProject(id)
    return [
      await lock(id) === null,
      await saveProject({ ...p, name: '두 번째 탭' }).then(() => false, () => true),
      await deleteProject(id).then(() => false, () => true),
      (await loadProject(id)).name,
    ]
  }, id)
  assert.deepEqual(conflict, [true, true, true, '과학 1'])
  await first.evaluate(() => release())
  console.log('T09 동시 편집 차단 통과')
  // T28 · 실제 브라우저 저장 한도를 낮춰 실패와 복구를 확인한다.
  await next.close()
  const full = await first.evaluate(async () => {
    const media = await readAsset(new Blob([project.scenes[0].media.blob, new Uint8Array(8 * 1024 * 1024)]))
    window.retry = { ...project, name: '과학 1 수정', scenes: [newScene(media)], index: 0, time: 0 }
    const failed = await saveProject(retry).then(() => false, () => true)
    const last = await loadProject(project.id)
    return [failed, last.name, last.scenes[2]?.voice.blob.size > 0]
  })
  assert.deepEqual(full, [true, '과학 1', true])
  await cdp.send('Storage.overrideQuotaForOrigin', { origin })
  const retried = await first.evaluate(async () => {
    await saveProject(retry)
    return (await loadProject(project.id)).name
  })
  assert.equal(retried, '과학 1 수정')
  console.log('T28 용량 부족 시 이전 저장본 보존과 재시도 통과')
  // T10 · 같은 원본을 쓴 다른 작품은 이어서 편집할 수 있다.
  const deleted = await first.evaluate(async () => {
    const other = newProject('과학 2', retry.scenes)
    await saveProject(other)
    await deleteProject(project.id)
    const items = await listProjects()
    return [items.length, items[0].name, await loadProject(project.id).then(() => false, () => true),
      (await loadProject(other.id)).scenes[0].media.blob.size > 0]
  })
  assert.deepEqual(deleted, [1, '과학 2', true, true])
  console.log('T10 한 작품만 삭제 통과')

  const tracks = await first.evaluate(async () => {
    const { placeLayer } = await import('/src/layers.ts')
    const photo = project.scenes[0].media
    const sound = project.scenes[2].voice
    const p = { ...project, id: crypto.randomUUID(), layers: [] }
    for (const media of [photo, sound, photo, sound]) {
      p.layers.push(placeLayer(p, media, 1, {
        follow: p.layers.length >= 2, sticker: media === photo,
        name: media === photo ? '새싹' : '시작 종', credit: '우리반 영상실 1판'
      }))
    }
    const describe = copy => copy.layers.map(l =>
      [l.media.kind, l.lane, l.start, l.follow, l.name, l.sticker, l.credit])
    await saveProject(p)
    const saved = await loadProject(p.id)
    const file = await backup(saved)
    const length = new DataView(await file.slice(0, 4).arrayBuffer()).getUint32(0)
    const { version } = JSON.parse(await file.slice(36, 36 + length).text())
    const copy = await restore(file)
    await deleteProject(p.id)
    return { version, local: describe(saved), portable: describe(copy) }
  })
  const materials = [
    ['image',1,1,false,'새싹',true,'우리반 영상실 1판'],
    ['audio',1,1,false,'시작 종',false,'우리반 영상실 1판'],
    ['image',2,1,true,'새싹',true,'우리반 영상실 1판'],
    ['audio',2,1,true,'시작 종',false,'우리반 영상실 1판'],
  ]
  assert.deepEqual(tracks, { version: 2, local: materials, portable: materials })
  console.log('TL-04 두 화면과 두 소리의 줄, 장면 연결, 출처를 작업과 2판 백업에 보존')

  const old = await first.evaluate(async () => {
    const { makeLayer } = await import('/src/layers.ts')
    const p = { ...project, id: crypto.randomUUID(), layers: [
      makeLayer(project, project.scenes[0].media, 1),
      makeLayer(project, project.scenes[2].voice, 2),
    ] }
    await saveProject(p)
    const file = await backup(p)
    const header = new DataView(await file.slice(0, 4).arrayBuffer())
    const end = 36 + header.getUint32(0)
    const data = JSON.parse(await file.slice(36, end).text())
    // A version 1 file has no lane or follow fields. Reuse only synthetic local media.
    const withHeader = async version => {
      const meta = new TextEncoder().encode(JSON.stringify({ ...data, version }))
      const hash = await crypto.subtle.digest('SHA-256', meta)
      header.setUint32(0, meta.length)
      return new Blob([header, hash, meta, file.slice(end)])
    }
    const copy = await restore(await withHeader(1))
    data.project.layers[0].lane = 3
    const invalid = await restore(await withHeader(2)).then(() => false, () => true)
    const describe = work => work.layers.map(l => [l.lane, l.follow, l.start])
    // A damaged edit must not replace the last usable device save.
    const damaged = structuredClone(p)
    damaged.layers[0].lane = 3
    const refused = await saveProject(damaged).then(() => false, () => true)
    const local = await loadProject(p.id)
    await deleteProject(p.id)
    return { local: describe(local), portable: describe(copy), invalid, refused }
  })
  const fixed = [[1,false,1],[1,false,2]]
  assert.deepEqual(old, { local: fixed, portable: fixed, invalid: true, refused: true })
  console.log('TL-04 기존 기기 저장본과 1판 백업의 시각을 유지하고 잘못된 줄 번호는 거절')

} finally {
  await context.close()
  await server.close()
}
