import {layerSpans,sourceTime} from './layers'
import {
  AudioBufferSink, AudioBufferSource, BlobSource, BufferTarget, CanvasSink, CanvasSource,
  Input, MP3, MP4, Mp4OutputFormat, OGG, Output, Quality, WAVE, WEBM, WebMOutputFormat,
  canEncodeAudio, canEncodeVideo, type WrappedAudioBuffer,
} from 'mediabunny'
import { drawFrame, height, LayerReadError, width, type Picture } from './render'
import { duration, visibleSide, voiceDuration, type Asset, type Project } from './types'

const fps = 30, rate = 48000
const videoQuality = new Quality({bitrate: 4_000_000}), audioQuality = new Quality({bitrate: 128_000})
const videoConfig = { width, height, frameRate: fps, quality: videoQuality }
const audioConfig = { numberOfChannels: 2, sampleRate: rate, quality: audioQuality }

async function codecs() {
  if (await canEncodeVideo('avc', videoConfig)) {
    if (!(await canEncodeAudio('aac', audioConfig))) {
      // Chromium often has an H.264 encoder and only an AAC decoder.
      try {
        const {registerAacEncoder} = await import('@mediabunny/aac-encoder')
        registerAacEncoder()
      } catch {
        // The alternate format below needs no WASM worker.
      }
    }
    if (await canEncodeAudio('aac', audioConfig)) {
      return { format: new Mp4OutputFormat(), type: 'video/mp4', video: 'avc', audio: 'aac' } as const
    }
  }
  if (await canEncodeVideo('vp8', videoConfig) && await canEncodeAudio('opus', audioConfig)) {
    return { format: new WebMOutputFormat(), type: 'video/webm', video: 'vp8', audio: 'opus' } as const
  }
  throw new Error('이 기기에서는 영상 파일을 만들 수 없어요. 최신 Chrome에서 편집용 백업을 열어 보세요.')
}

function inputFrom(blob: Blob) {
  return new Input({ source: new BlobSource(blob), formats: [MP4, WEBM, WAVE, OGG, MP3] })
}

type ReadFrame = () => Promise<Picture | null>
type Mix = (buffer: AudioBuffer, offset: number) => Promise<void>

// Only one scene's decoders, a small frame pool and a second of PCM are live.
class Readers {
  private inputs = new Map<Blob, Input>()
  private urls: string[] = []
  private iterators: AsyncGenerator<unknown, void>[] = []

  private open(asset: Asset) {
    const input = this.inputs.get(asset.blob) ?? inputFrom(asset.blob)
    this.inputs.set(asset.blob, input)
    return input
  }

  async picture(asset: Asset | undefined, offset: number, times: number[]): Promise<ReadFrame> {
    if (!asset) return async () => null
    if (asset.kind === 'image') {
      const image = new Image()
      image.src = URL.createObjectURL(asset.blob)
      this.urls.push(image.src)
      await image.decode()
      return async () => image
    }
    const track = await this.open(asset).getPrimaryVideoTrack()
    if (!track || !(await track.canDecode())) throw new Error('이 장면의 영상을 읽을 수 없어요.')
    const first = await track.getFirstTimestamp()
    const sink = new CanvasSink(track, { poolSize: 2 })
    const frames = sink.canvasesAtTimestamps(times.map(time => Math.max(first, time + offset)))
    this.iterators.push(frames)
    return async () => {
      const frame = (await frames.next()).value
      if (!frame) throw new Error('비어 있는 화면이 있어요. 장면의 시작과 끝을 확인해 주세요.')
      return frame.canvas
    }
  }

  async sound(asset: Asset | undefined, offset: number, volume: number, length: number): Promise<Mix> {
    if (!asset || length <= 0 || asset.kind === 'image' || volume === 0 || offset >= asset.duration) return async () => {}
    const track = await this.open(asset).getPrimaryAudioTrack()
    if (!track && asset.kind === 'video') return async () => {}
    if (!track || !(await track.canDecode())) throw new Error('이 장면의 소리를 읽을 수 없어요.')
    const buffers = new AudioBufferSink(track).buffers(Math.max(0, offset - .1), offset + length)
    this.iterators.push(buffers)
    let chunk = (await buffers.next()).value
    if (!chunk && asset.kind === 'audio') throw new Error('녹음된 목소리를 읽을 수 없어요.')
    return async (mix, at) => {
      const start = at + offset
      if (at >= length) return
      const end = Math.min(start + mix.duration, offset + length)
      while (chunk && chunk.timestamp < end) {
        copyAudio(chunk, mix, start, volume, length - at)
        if (chunk.timestamp + chunk.duration > end) break
        chunk = (await buffers.next()).value
      }
    }
  }

  async close() {
    this.urls.forEach(url => URL.revokeObjectURL(url))
    await Promise.allSettled(this.iterators.map(iterator => iterator.return()))
    for (const input of this.inputs.values()) input.dispose()
  }
}

// Use timestamps for placement, including packet boundaries inside a trimmed
// clip. Interpolate between source samples when the input rate differs.
function copyAudio({buffer, timestamp}: WrappedAudioBuffer, output: AudioBuffer, start: number, volume: number, remaining: number) {
  const base = (timestamp - start) * rate
  const first = Math.max(0, Math.round(base))
  const end = Math.min(output.length, Math.round(remaining * rate), Math.round(base + buffer.duration * rate))
  for (let c = 0; c < 2; c++) {
    const src = buffer.getChannelData(Math.min(c, buffer.numberOfChannels - 1))
    const target = output.getChannelData(c)
    for (let i = first; i < end; i++) {
      const index = Math.max(0, (i - base) * buffer.sampleRate / rate)
      const left = Math.min(src.length - 1, Math.floor(index))
      const right = Math.min(src.length - 1, left + 1)
      const value = src[left] + (src[right] - src[left]) * (index - left)
      target[i] += value * volume
    }
  }
}

// Limit the combined waveform, not each voice as it enters the mix. Keep
// stereo balance and ramp down one 10 ms block ahead of an excessive peak.
function limitPeaks(mix: AudioBuffer, gain: number) {
  const left = mix.getChannelData(0), right = mix.getChannelData(1)
  const block = rate / 100
  function safeGain(start: number) {
    let peak = .95
    const end = Math.min(start + block, mix.length)
    for (let i = start; i < end; i++) peak = Math.max(peak, Math.abs(left[i]), Math.abs(right[i]))
    return .95 / peak
  }
  let safe = safeGain(0)
  for (let start = 0; start < mix.length; start += block) {
    const next = safeGain(start + block)
    const count = Math.min(block, mix.length - start)
    gain = Math.min(gain, safe)
    const end = Math.min(safe, next, gain + count / (rate * .2))
    if (gain < 1 || end < 1) {
      for (let i = 0; i < count; i++) {
        const scale = gain + (end - gain) * i / count
        left[start + i] *= scale
        right[start + i] *= scale
      }
    }
    gain = end
    safe = next
  }
  return gain
}

export async function exportVideo(project: Project, progress: (ratio: number) => void, signal: AbortSignal): Promise<Blob> {
  signal.throwIfAborted()
  const seconds = duration(project)
  if (!seconds) throw new Error('장면을 먼저 넣어 주세요.')
  const config = await codecs()
  const output = new Output({format: config.format, target: new BufferTarget()})
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d', { alpha: false })!
  const video = new CanvasSource(canvas, {codec: config.video, quality: videoQuality, keyFrameInterval: 2})
  const audio = new AudioBufferSource({codec: config.audio, quality: audioQuality})
  output.addVideoTrack(video, {frameRate: fps})
  output.addAudioTrack(audio)
  try {
    await document.fonts.ready
    await output.start()
    let start = 0, frame = 0, gain = 1
    for (const [index, scene] of project.scenes.entries()) {
      for (const part of layerSpans(project, index)) {
        signal.throwIfAborted()
        const readers = new Readers()
        try {
          // Use absolute frame numbers to prevent per-scene rounding drift.
          const length = part.to - part.from, end = start + length
          const last = Math.ceil(end * fps - 1e-7)
          const times = Array.from({length:last - frame}, (_, i) => Math.max(0, (frame + i) / fps - start))
          const main = await readers.picture(scene.media, scene.offset + part.from, times)
          const side = await readers.picture(visibleSide(scene), scene.offset + part.from, times)
          const pictures = []
          for (const layer of part.overlays) {
            const fail = (cause: unknown) => { throw new LayerReadError(layer, cause) }
            const read = await readers.picture(layer.media, sourceTime(layer, start), times).catch(fail)
            pictures.push({layer, read: () => read().catch(fail)})
          }
          const mixers = [
            await readers.sound(scene.media, scene.offset + part.from, scene.volume, length),
            await readers.sound(scene.voice, scene.voiceOffset + part.from, scene.voiceVolume, Math.min(length, voiceDuration(scene) - part.from)),
          ]
          for (const layer of [...part.overlays, ...part.sounds]) {
            const fail = (cause: unknown) => { throw new LayerReadError(layer, cause) }
            const mix = await readers.sound(layer.media, sourceTime(layer, start), layer.volume, length).catch(fail)
            mixers.push((buffer, at) => mix(buffer, at).catch(fail))
          }
          const samples = Math.round(end * rate) - Math.round(start * rate)
          for (let i = 0; i < samples; i += rate) {
            signal.throwIfAborted()
            const mix = new AudioBuffer({ numberOfChannels: 2, sampleRate: rate, length: Math.min(rate, samples - i) })
            for (const mixSource of mixers) await mixSource(mix, i / rate)
            gain = limitPeaks(mix, gain)
            await audio.add(mix)
            const until = Math.min(last, Math.ceil((start + i / rate + 1) * fps))
            while (frame < until) {
              signal.throwIfAborted()
              const overlays = []
              for (const {layer, read} of pictures) overlays.push({layer, picture: await read()})
              drawFrame(ctx, project.scenes, index, part.from + Math.max(0, frame / fps - start), await main(), await side(), false, overlays)
              await video.add(frame / fps, 1 / fps)
              frame++
              if (frame % 5 === 0) progress(Math.min(.97, frame / (fps * seconds) * .97))
            }
          }
          start = end
        } finally {
          await readers.close()
        }
      }
    }
    signal.throwIfAborted()
    await output.finalize()
    const file = new Blob([output.target.buffer!], {type: config.type})
    await verify(file, seconds, config, signal)
    signal.throwIfAborted()
    progress(1)
    return file
  } finally {
    if (output.state === 'started') await output.cancel()
    canvas.width = 0
  }
}

async function verify(file: Blob, seconds: number, config: Awaited<ReturnType<typeof codecs>>, signal: AbortSignal) {
  const input = inputFrom(file)
  const invalid = new Error('영상이나 소리가 끝까지 저장되지 않았어요. 길이를 줄여 다시 시도해 보세요.')
  try {
    const video = await input.getPrimaryVideoTrack()
    const audio = await input.getPrimaryAudioTrack()
    if (!video || !audio || await video.getCodec() !== config.video || await audio.getCodec() !== config.audio ||
        await video.getDisplayWidth() !== width || await video.getDisplayHeight() !== height ||
        Math.abs(await video.computeDuration() - seconds) > .25 ||
        Math.abs(await audio.computeDuration() - seconds) > .25) throw invalid
    const frames = new CanvasSink(video, {width: 160, poolSize: 1})
    const sound = new AudioBufferSink(audio)
    for (const time of [.05, seconds / 2, Math.max(.05, seconds - .05)]) {
      signal.throwIfAborted()
      if (!await frames.getCanvas(time) || !await sound.getBuffer(time)) throw invalid
    }
  } finally {
    input.dispose()
  }
}
