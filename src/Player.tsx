import {layerSpans,sceneStart,sourceTime} from './layers'
import { useEffect, useRef } from 'react'
import { visibleSide, voiceDuration, type Asset, type Notify, type Project } from './types'
import { drawFrame, height, width } from './render'

type PlayerProps = {
  project: Project
  playing: boolean
  onTime: (index: number, time: number) => void
  onFrame?: (seconds: number) => void
  onReady?: () => void
  onStart?: () => void
  onEnd: () => void
  notify: Notify
}

type Source = HTMLImageElement | HTMLAudioElement | HTMLVideoElement

function waitFor(media: HTMLMediaElement, event: string, signal: AbortSignal) {
  return new Promise<void>((resolve, reject) => {
    const finish = () => {
      clearTimeout(timer)
      signal.removeEventListener('abort', finish)
      media.removeEventListener('error', finish)
      media.removeEventListener(event, finish)
      if (media.error || signal.aborted) reject()
      else resolve()
    }
    const timer = setTimeout(() => { reject(); finish() }, 15000)
    media.addEventListener(event, finish)
    media.addEventListener('error', finish)
    signal.addEventListener('abort', finish)
  })
}

// Reuse the active scene's elements across paused seeks and caption edits.
class Preview {
  private sources = new Map<string, {asset: Asset, element: Source, firstFrame: boolean}>()

  async load(key: string, asset: Asset | undefined, time: number, volume: number, signal: AbortSignal) {
    let source = this.sources.get(key)
    if (source && source.asset.blob !== asset?.blob) {
      this.release(key, source.element)
      source = undefined
    }
    if (!asset) return null
    if (!source) {
      const element = document.createElement(asset.kind === 'image' ? 'img' : asset.kind)
      if (element instanceof HTMLVideoElement) element.playsInline = true
      element.src = URL.createObjectURL(asset.blob)
      source = { asset, element, firstFrame: asset.kind === 'video' }
      this.sources.set(key, source)
    }
    const {element} = source
    if (element instanceof HTMLImageElement) {
      await element.decode()
    } else {
      element.volume = volume
      element.muted = volume === 0
      if (element.error) throw element.error
      if (element.readyState < 1) await waitFor(element, 'loadedmetadata', signal)
      signal.throwIfAborted()
      const target = Math.min(time, asset.duration - .001)
      // A detached video can report HAVE_ENOUGH_DATA before Chromium decodes
      // its first frame. Seek once even when the requested position is zero.
      if (source.firstFrame || Math.abs(element.currentTime - target) > .001) {
        element.currentTime = Math.max(0, target)
        source.firstFrame = false
      }
      if (element.seeking) await waitFor(element, 'seeked', signal)
      if (element.readyState < 2) await waitFor(element, 'canplay', signal)
    }
    signal.throwIfAborted()
    return element
  }

  private release(key: string, element: Source) {
    URL.revokeObjectURL(element.src)
    element.removeAttribute('src')
    if (element instanceof HTMLMediaElement) element.load()
    this.sources.delete(key)
  }

  pause() {
    for (const {element} of this.sources.values()) {
      if (element instanceof HTMLMediaElement) element.pause()
    }
  }

  dispose() {
    this.pause()
    for (const [key, {element}] of this.sources) this.release(key, element)
  }
}

export function Player(props: PlayerProps) {
  const {project, playing} = props
  const canvas = useRef<HTMLCanvasElement>(null)
  const current = useRef(props)
  const preview = useRef(new Preview())
  useEffect(() => { current.current = props })
  useEffect(() => {
    const media = preview.current
    return () => media.dispose()
  }, [])

  const selection = playing ? null : project.scenes[project.index]
  const time = playing ? null : project.time
  const layers = playing ? null : project.layers
  const fadeIn = playing ? null : project.scenes[project.index - 1]?.fade
  useEffect(() => {
    const ctx = canvas.current!.getContext('2d')!
    const media = preview.current
    const controller = new AbortController()
    const {signal} = controller
    const {scenes} = project
    let frame = 0, started = false

    async function show(index: number, start: number) {
      const scene = scenes[index]
      if (!scene) {
        ctx.clearRect(0, 0, width, height)
        media.dispose()
        return
      }
      const voiceEnd = voiceDuration(scene)
      const base = sceneStart(project, index)
      const spans = layerSpans(project, index)
      const part = spans.find(s => s.to > start + 1e-7) ?? spans[spans.length-1]
      const {overlay, sound} = part
      const [main, side, voice, picture, music] = await Promise.all([
        media.load('main', scene.media, start + scene.offset, scene.volume, signal),
        media.load('side', visibleSide(scene), start + scene.offset, 0, signal),
        media.load('voice', playing && start < voiceEnd ? scene.voice : undefined, start + scene.voiceOffset, scene.voiceVolume, signal),
        media.load('overlay', overlay?.media, overlay ? sourceTime(overlay, base + start) : 0, overlay?.volume ?? 0, signal),
        media.load('sound', playing ? sound?.media : undefined, sound ? sourceTime(sound, base + start) : 0, sound?.volume ?? 0, signal),
        document.fonts.ready,
      ])
      if (signal.aborted) return
      const draw = (at: number) => {
        drawFrame(ctx, scenes, index, at, main instanceof HTMLAudioElement ? null : main,
          side instanceof HTMLAudioElement ? null : side, !playing,
          overlay && !(picture instanceof HTMLAudioElement) ? {layer: overlay, picture} : undefined)
        if (playing) current.current.onFrame?.(base + at)
      }
      draw(start)
      if (!playing) {
        current.current.onReady?.()
        return
      }
      current.current.onTime(index, start)
      const playable = [main, side, voice, picture, music].filter((el): el is HTMLMediaElement =>
        el instanceof HTMLMediaElement && !el.ended && el.currentTime + .002 < el.duration)
      await Promise.all(playable.map(el => el.play()))
      if (signal.aborted) return
      // A voice-over starts on the playback clock, after seek and play have succeeded.
      if (!started) current.current.onStart?.()
      started = true
      const origin = performance.now()
      let reported = start

      function tick() {
        if (signal.aborted) return
        const elapsed = (performance.now() - origin) / 1000
        const at = Math.min(part.to, start + elapsed)
        if (playable.some(el => el.error)) return failed()
        if (voice instanceof HTMLMediaElement && !voice.paused && at >= voiceEnd) voice.pause()
        draw(at)
        if (at >= part.to) {
          media.pause()
          if (part.to < scene.length) void show(index, part.to).catch(failed)
          else if (index + 1 < scenes.length) void show(index + 1, 0).catch(failed)
          else {
            current.current.onTime(index, scene.length)
            current.current.onEnd()
          }
          return
        }
        if (at - reported >= .125) {
          current.current.onTime(index, at)
          reported = at
        }
        frame = requestAnimationFrame(tick)
      }
      frame = requestAnimationFrame(tick)
    }

    function failed() {
      if (signal.aborted) return
      media.dispose()
      current.current.notify('이 장면을 재생할 수 없어요. 자료를 바꾸거나 다시 시도해 보세요.')
      if (playing) current.current.onEnd()
    }
    void show(project.index, project.time).catch(failed)
    return () => {
      controller.abort()
      cancelAnimationFrame(frame)
      media.pause()
    }
    // onTime updates project during playback. Only a pause or project switch should restart the clock.
  }, [playing, project.id, selection, time, fadeIn, layers])

  return <canvas ref={canvas} width={width} height={height} aria-label="작품 미리보기"
    style={{display: 'block', width: '100%', height: '100%'}} />
}
