import { createRoot } from 'react-dom/client'
import { createElement } from 'react'
import { splitScene } from '../src/edit'
import { Player } from '../src/Player'
import { newCaption, newProject, newScene } from '../src/types'

async function waitForFrame(test: (ctx: CanvasRenderingContext2D) => boolean) {
  const deadline = performance.now() + 3000
  do {
    await new Promise(requestAnimationFrame)
    const ctx = document.querySelector('canvas')?.getContext('2d')
    if (ctx && test(ctx)) return ctx
  } while (performance.now() < deadline)
  throw new Error('기다리던 화면이 나타나지 않았어요.')
}

function sample() {
  const scene = {...newScene(), length: 1, background: '#ff0000', captions: [newCaption("학교 소식", .75, .25)]}
  return newProject('우리 반', [scene])
}

export async function seek() {
  const project = sample()
  const root = createRoot(document.body)
  const result = []
  for (const time of [.23, .25, .75]) {
    root.render(createElement(Player, {project: {...project, time}, playing:false, onEnd() {}, onTime() {}, notify:console.error}))
    const context = await waitForFrame(ctx => {
      if (ctx.getImageData(0,0,1,1).data[0] !== 255) return false
      const pixel = ctx.getImageData(640, 600, 1, 65).data
      const covered = pixel.some((v, i) => i%4 === 2 && v > 10)
      return time === .25 ? covered : !covered
    })
    const data = context.getImageData(430, 480, 420, 240).data
    result.push(data.some((v,i) => i%4 === 1 && v > 220))
  }
  root.unmount()
  return result
}

export async function play() {
  const project = sample()
  project.scenes[0].fade = true
  project.scenes[0].length = .6
  const canvas = document.createElement('canvas')
  const ctx = canvas.getContext('2d')!
  ctx.fillStyle = '#00ff00'
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  const blob = await new Promise<Blob>(done => canvas.toBlob(b => done(b!)))
  project.scenes.push({...newScene({kind:'image', blob, duration:0, id:'art', thumb:''}), length:.5})
  const root = createRoot(document.body)
  const result: number[][] = []
  await new Promise<void>((done, fail) => {
    root.render(createElement(Player, {
      project, playing: true, onEnd: done, notify: fail,
      onTime(index, time) {
        const [r,g] = document.querySelector('canvas')!.getContext('2d')!.getImageData(640,360,1,1).data
        result.push([index, time, r, g])
      },
    }))
  })
  root.unmount()
  return result
}

export async function save() {
  const { exportVideo } = await import('../src/export')
  const context = new AudioContext()
  const stream = context.createMediaStreamDestination()
  const recorder = new MediaRecorder(stream.stream, {mimeType: 'audio/webm;codecs=opus'})
  const oscillator = context.createOscillator()
  oscillator.connect(stream)
  const data = new Promise<Blob>(done => recorder.ondataavailable = event => done(event.data))
  recorder.start()
  oscillator.start()
  await new Promise(resolve => setTimeout(resolve, 800))
  recorder.stop()
  const voice = await data
  await context.close()

  const project = sample()
  const [left] = splitScene({...newScene(), length: 1, voiceVolume: .25,
    voice: { id: 'tone', kind: 'audio', blob: voice, thumb: '', duration: .8 }}, .5)
  project.scenes.push({...left, length: 1})
  project.index = 1
  const progress: number[] = []
  const file = await exportVideo(project, t => progress.push(t), new AbortController().signal)
  const video = document.createElement('video')
  video.src = URL.createObjectURL(file)
  await new Promise((resolve, reject) => {
    video.onloadeddata = resolve
    video.onerror = reject
  })
  const audio = await new OfflineAudioContext(1, 1, 48000).decodeAudioData(await file.arrayBuffer())
  const pcm = audio.getChannelData(0)
  const peak = (time: number) => Math.max(...pcm.slice(time * 48000, (time + .1) * 48000))
  URL.revokeObjectURL(video.src)
  return {type: file.type, width: video.videoWidth, height: video.videoHeight, duration: video.duration,
    silent: peak(.4), recorded: peak(1.12), afterCut: peak(1.62), finished: progress.at(-1)}
}

export async function replay() {
  const { exportVideo } = await import('../src/export')
  const { newsScene } = await import('../src/newsRender')
  const abort = new AbortController()
  const title = newProject('사진 없는 작품', [{...newScene(), length:.55, background:'#ff0000', label:'작품'}])
  const initial = JSON.stringify(title)
  const canceled = await exportVideo(title, () => abort.abort(), abort.signal)
    .then(() => false, err => err.name === 'AbortError')
  const blob = await exportVideo(title, () => {}, new AbortController().signal)
  const news = newsScene('school')
  news.length = 1
  news.offset = 1
  news.news!.side = {id: 'side', duration:.55, kind:'video', blob, thumb:''}
  const file = await exportVideo(newProject('뉴스', [news]), () => {}, new AbortController().signal)
  const element = document.createElement('video')
  element.src = URL.createObjectURL(file)
  await new Promise((resolve, reject) => {
    element.onseeked = resolve
    element.onerror = reject
    element.currentTime = .9
  })
  const canvas = document.createElement('canvas')
  canvas.width = 1280
  canvas.height = 720
  const ctx = canvas.getContext('2d')!
  ctx.drawImage(element,0,0)
  const [r,g,b] = ctx.getImageData(820,225,1,1).data
  URL.revokeObjectURL(element.src)
  return {red: r > 180 && g < 80 && b < 80, canceled, unchanged: initial === JSON.stringify(title)}
}

export async function hiddenSide() {
  const { exportVideo } = await import('../src/export')
  const { newsScene } = await import('../src/newsRender')
  const scene = newsScene('school')
  scene.length = .5
  scene.media = {id:'main', kind:'image', blob:await (await fetch('/examples/school.webp')).blob(), thumb:'', duration:4}
  scene.news!.fullscreen = true
  scene.news!.side = {...scene.media, id:'hidden', blob:new Blob(['broken'])}
  const file = await exportVideo(newProject('뉴스', [scene]), () => {}, new AbortController().signal)
  return file.size > 0
}

export async function scrub(untrimmed = false) {
  const { exportVideo } = await import('../src/export')
  const original = newProject('두 색', [
    {...newScene(), background:'#ff0000', length:.5},
    {...newScene(), background:'#00ff00', length:.5},
  ])
  const blob = await exportVideo(original, () => {}, new AbortController().signal)
  const scene = {...newScene({id:'clip', kind:'video', blob, duration:1, thumb:''}), offset:untrimmed ? 0 : .2, length:untrimmed ? 1 : .8}
  const root = createRoot(document.body)
  const project = newProject('구간', [scene])
  const show = (time:number) => root.render(createElement(Player, {
    project: {...project, time}, playing:false, notify:console.error, onTime() {}, onEnd() {},
  }))
  show(0)
  const ctx = await waitForFrame(c => c.getImageData(640, 360, 1, 1).data[0] > 200)
  const before = ctx.getImageData(640, 360, 1, 1).data[0]
  if (untrimmed) { root.unmount(); return [before > 200] }
  for (const time of [.1, .4, .1, .4, .08, .35]) {
    show(time)
    await new Promise(resolve => setTimeout(resolve, 1))
  }
  await waitForFrame(c => c.getImageData(640, 360, 1, 1).data[1] > 200)
  const after = ctx.getImageData(640, 360, 1, 1).data[1]
  root.unmount()
  return [before > 200, after > 200]
}
