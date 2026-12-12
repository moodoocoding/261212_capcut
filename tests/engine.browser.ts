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

async function layeredNews() {
  const { newsScene } = await import('../src/newsRender')
  const first = newsScene('school')
  first.length = 2
  first.captions = [{...newCaption('달려라, 우리 반!', 1.4, .6), position:'top'}]
  const project = newProject('운동회 소식', splitScene(first, 1))
  // A student can also enter the second caption's local end directly.
  project.scenes[1].captions[0].to = .4
  const image = async (sticker: boolean) => {
    const canvas = document.createElement('canvas')
    canvas.width = 160
    canvas.height = 90
    const ctx = canvas.getContext('2d')!
    ctx.fillStyle = sticker ? '#00ff00' : '#ff0000'
    ctx.fillRect(0, 0, sticker ? 80 : 160, 90)
    const blob = await new Promise<Blob>(done => canvas.toBlob(b => done(b!)))
    return {id: crypto.randomUUID(), blob, duration: 4, kind: 'image' as const, thumb: ''}
  }
  // Insert the higher lane first. Its transparent half should reveal the red photo.
  const shared = {offset: 0, volume: 0, position: 'center' as const}
  project.layers = [
    {...shared, id:'badge', lane:2, media:await image(true), sticker:true, start:.6, length:.8, size:.9},
    {...shared, id:'photo', lane:1, media:await image(false), start:.2, length:1.6, size:1},
  ]
  return project
}

function layersAt(ctx: CanvasRenderingContext2D) {
  const pixel = (x:number,y:number) => ctx.getImageData(x,y,1,1).data
  const [r,g] = pixel(960, 320)
  const [l,m] = pixel(320, 320)
  const title = pixel(108, 640)
  const caption = pixel(640, 105)
  return {photo: r>210 && g<40, sticker: m>210 && l<40, title: title.every(v=>v>210),
    caption: caption[0]<80 && caption[1]<80 && caption[2]<80}
}

export async function previewLayers() {
  const project = await layeredNews()
  const root = createRoot(document.body)
  const result = []
  try {
    for (const seconds of [.1,.2,.6,1.2,1.4,1.8]) {
      const index = seconds<1 ? 0 : 1
      await new Promise<void>((onReady,notify) => root.render(createElement(Player, {
        project:{...project, index, time:seconds-index}, playing:false, onReady, notify, onEnd(){}, onTime(){},
      })))
      result.push(layersAt(document.querySelector('canvas')!.getContext('2d')!))
    }
  } finally { root.unmount() }
  return result
}

async function tone(hz: number, gain=.3) {
  const { Output, WavOutputFormat, BufferTarget, AudioBufferSource } = await import('mediabunny')
  const output = new Output({format: new WavOutputFormat(), target: new BufferTarget()})
  const audio = new AudioBufferSource({codec:'pcm-s16'})
  output.addAudioTrack(audio)
  await output.start()
  const samples = new AudioBuffer({length:96000, sampleRate:48000})
  const channel = samples.getChannelData(0)
  for(let i=0; i<channel.length; i++) channel[i] = gain*Math.sin(2*Math.PI*hz*i/48000)
  await audio.add(samples)
  await output.finalize()
  const blob = new Blob([output.target.buffer!], {type:'audio/wav'})
  return {id:crypto.randomUUID(), kind:'audio' as const, blob, thumb:'', duration:2}
}

async function withSound() {
  const project = await layeredNews()
  const audio = {offset:0, position:'center' as const, size:1}
  project.layers!.push(
    {...audio, id:'music', lane:1, media:await tone(480), start:0, length:2, volume:.4},
    {...audio, id:'bell', lane:2, media:await tone(960), start:.6, length:.8, volume:.7},
  )
  return project
}

// Listen to this isolated Chromium tab's output, never to a microphone.
export async function playSounds() {
  const project = await withSound()
  const root = createRoot(document.body)
  document.title = 'StudioMixTest'
  const capture = {
    video: true, preferCurrentTab: true,
    audio: {echoCancellation: false, noiseSuppression: false, autoGainControl: false},
  }
  const stream = await navigator.mediaDevices.getDisplayMedia(capture)
  const context = new AudioContext()
  const analyser = context.createAnalyser()
  analyser.smoothingTimeConstant = 0
  context.createMediaStreamSource(stream).connect(analyser)
  const bins = new Float32Array(analyser.frequencyBinCount)
  const result: boolean[][] = []
  try {
    await new Promise<void>((onEnd,notify) => root.render(createElement(Player, {
      project, playing:true, onEnd, notify, onTime(){},
      onFrame(seconds) {
        if (seconds >= [.35,.9,1.25,1.75][result.length]) {
          analyser.getFloatFrequencyData(bins)
          result.push([480,960].map(hz=>bins[Math.round(hz*analyser.fftSize/context.sampleRate)] > -60))
        }
      }
    })))
  } finally {
    root.unmount()
    stream.getTracks().forEach(track=>track.stop())
    await context.close()
  }
  return result
}

export async function saveLayers() {
  const { exportVideo } = await import('../src/export')
  const file = await exportVideo(await withSound(), () => {}, new AbortController().signal)
  const { Input, BlobSource, CanvasSink, MP4, WEBM } = await import('mediabunny')
  const input = new Input({source:new BlobSource(file), formats:[MP4,WEBM]})
  const video = document.createElement('video')
  video.src = URL.createObjectURL(file)
  const canvas = document.createElement('canvas')
  canvas.width = 1280
  canvas.height = 720
  const ctx = canvas.getContext('2d')!
  const frames = []
  try {
    // Confirm native playback separately. A seeked event can precede the frame's presentation.
    await new Promise((resolve,reject) => {
      video.onloadeddata = resolve
      video.onerror = reject
    })
    const track = await input.getPrimaryVideoTrack()
    if (!track) throw new Error('완성 파일에 영상이 없어요.')
    const sink = new CanvasSink(track)
    for await (const frame of sink.canvasesAtTimestamps([.11,.21,.61,1.21,1.41,1.81])) {
      if (!frame) throw new Error('완성 파일의 화면을 읽을 수 없어요.')
      ctx.drawImage(frame.canvas, 0, 0)
      frames.push(layersAt(ctx))
    }
  } finally {
    input.dispose()
    URL.revokeObjectURL(video.src)
  }
  const rate = 48000
  const audio = await new OfflineAudioContext(1, 1, rate).decodeAudioData(await file.arrayBuffer())
  const samples = audio.getChannelData(0)
  // Measure each tone independently over a whole number of cycles.
  const amplitude = (time:number, hz:number) => {
    let x=0, y=0
    const count = rate/20
    for (let i=0; i<count; i++) {
      const value = samples[Math.round(time*rate)+i]
      const angle = 2*Math.PI*i*hz/rate
      x += Math.sin(angle)*value
      y += Math.cos(angle)*value
    }
    return 2*Math.hypot(x,y)/count
  }
  const times = [.45,.7,.91,1.1,1.25,1.5]
  return {frames, duration:video.duration, music:times.map(t=>amplitude(t,480)), bell:times.map(t=>amplitude(t,960))}
}

export async function brokenLayer() {
  const { exportVideo } = await import('../src/export')
  const project = await withSound()
  const root = createRoot(document.body)
  const result = []
  try {
    for (const id of ['badge','bell']) {
      const layer = project.layers!.find(l=>l.id===id)!
      const original = layer.media.blob
      layer.media.blob = new Blob(['broken'])
      const preview = await new Promise<string>(notify=>root.render(createElement(Player, {
        key:id, project:{...project, time:.7}, playing:true, notify, onTime(){}, onEnd(){notify('')},
      })))
      layer.start = 0
      const save = await exportVideo(project, () => {}, new AbortController().signal)
        .then(()=>'', error=>error.message)
      layer.media.blob = original
      result.push({preview, save})
    }
  } finally { root.unmount() }
  return result
}

export async function loudTracks() {
  const { exportVideo } = await import('../src/export')
  const voice = await tone(480, .8)
  const project = newProject('큰 소리', [{...newScene(), length:1, voice}])
  const shared = {position:'center' as const, size:1, offset:0, volume:1, start:0}
  project.layers = [
    {...shared, id:'music', lane:1, length:1, media:voice},
    {...shared, id:'opposite', lane:2, length:.5, media:await tone(480,-.8)},
  ]
  const blob = await exportVideo(project, () => {}, new AbortController().signal)
  const audio = await new OfflineAudioContext(1, 1, 48000).decodeAudioData(await blob.arrayBuffer())
  const samples = audio.getChannelData(0)
  // For a clean sine the peak is sqrt(2) times RMS. Clipped peaks reduce this ratio.
  return [.2,.7].map(at => {
    const slice = samples.slice(at*48000, (at+.15)*48000)
    const peak = Math.max(...slice)
    const energy = slice.reduce((sum,x)=>sum+x*x,0)
    return {peak, crest:peak/Math.sqrt(energy/slice.length)}
  })
}
