import {layerSpans,sceneStart,sourceTime} from './layers'
import { useEffect, useRef } from 'react'
import { visibleSide, voiceDuration, type Asset, type Layer, type Notify, type Project } from './types'
import { drawFrame, height, LayerReadError, width } from './render'

export type FrameListener = (seconds: number, origin?: number) => void

type PlayerProps = {
  project: Project
  playing: boolean
  onTime: (index: number, time: number) => void
  onFrame?: FrameListener
  onReady?: () => void
  onStart?: (main?: HTMLVideoElement, overlay?: HTMLVideoElement) => void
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
  private sources = new Map<string, {asset: Asset, element: Source, firstFrame: boolean, offset?: number}>()

  async load(key: string, asset: Asset | undefined, time: number, volume: number, signal: AbortSignal, offset?: number) {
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
      // Leave a continuous source playing when a different track changes.
      const continuous = offset !== undefined && source.offset !== undefined && Math.abs(source.offset - offset) < 1e-6
      source.offset = offset
      if (!element.paused && continuous && Math.abs(element.currentTime - time) < .12) return element
      if (!element.paused) element.pause()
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
    let frame = 0
    let origin: number | undefined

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
      const at = origin === undefined ? start : Math.max(start, (performance.now() - origin) / 1000 - base)
      if (at >= part.to && origin !== undefined) return advance()
      let videos = [scene.media, visibleSide(scene), ...part.overlays.map(l => l.media)]
        .filter(asset => asset?.kind === 'video').length
      const loadLane = async (track: 'overlays' | 'sounds', lane: 1 | 2) => {
        const key = track + lane
        const inLane = (l: Layer) => (l.lane ?? 1) === lane
        const clip = playing || track === 'overlays' ? part[track].find(inLane) : undefined
        if (clip) {
          try {
            return await media.load(key, clip.media, sourceTime(clip, base + at), clip.volume, signal, clip.offset - clip.start)
          } catch (cause) {
            throw new LayerReadError(clip, cause)
          }
        }
        // When this track is idle, use its one decoder to prepare the next cue.
        // Never block the active picture or play the pending asset early.
        let next = playing ? spans.find(s => s.from >= part.to && s[track].some(inLane))?.[track].find(inLane) : undefined
        if (next?.media.kind === 'video' && videos++ >= 2) next = undefined
        void media.load(key, next?.media, next?.offset ?? 0, 0, signal).catch(() => {
          // The normal load reports failures if playback reaches this clip.
        })
        return null
      }
      const [main, side, voice, pictures, sounds] = await Promise.all([
        media.load('main', scene.media, at + scene.offset, scene.volume, signal, scene.offset - base),
        media.load('side', visibleSide(scene), at + scene.offset, 0, signal, scene.offset - base),
        media.load('voice', playing && at < voiceEnd ? scene.voice : undefined, at + scene.voiceOffset, scene.voiceVolume, signal, scene.voiceOffset - base),
        Promise.all([loadLane('overlays', 1), loadLane('overlays', 2)]),
        Promise.all([loadLane('sounds', 1), loadLane('sounds', 2)]),
        document.fonts.ready,
      ])
      if (signal.aborted) return
      const overlays = part.overlays.map(layer => {
        const picture = pictures[(layer.lane ?? 1) - 1]
        return {layer, picture: picture instanceof HTMLAudioElement ? null : picture}
      })
      const draw = (at: number) => {
        drawFrame(ctx, scenes, index, at, main instanceof HTMLAudioElement ? null : main,
          side instanceof HTMLAudioElement ? null : side, !playing, overlays)
        if (playing) current.current.onFrame?.(base + at, origin)
      }
      draw(at)
      if (!playing) {
        current.current.onReady?.()
        return
      }
      current.current.onTime(index, at)
      const playable = [main, side, voice, ...pictures, ...sounds].filter((el): el is HTMLMediaElement =>
        el instanceof HTMLMediaElement && !el.ended && el.currentTime + .002 < el.duration)
      await Promise.all(playable.map(el => el.paused ? el.play() : undefined))
      if (signal.aborted) return
      // One clock from the first decoded frame through the last. The microphone
      // runs continuously, so starting a second clock per cue would drift.
      if (origin === undefined) {
        origin = performance.now() - (base + start) * 1000
        current.current.onStart?.(main instanceof HTMLVideoElement ? main : undefined,
          pictures.find(picture => picture instanceof HTMLVideoElement))
      }
      let reported = at

      function advance() {
        if (part.to < scene.length) void show(index, part.to).catch(failed)
        else if (index + 1 < scenes.length) void show(index + 1, 0).catch(failed)
        else {
          media.pause()
          current.current.onTime(index, scene.length)
          current.current.onEnd()
        }
      }

      function tick() {
        if (signal.aborted) return
        const elapsed = (performance.now() - origin!) / 1000 - base
        const at = Math.min(part.to, Math.max(start, elapsed))
        if (playable.some(el => el.error)) return failed()
        if (voice instanceof HTMLMediaElement && !voice.paused && at >= voiceEnd) voice.pause()
        draw(at)
        if (at >= part.to) return advance()
        if (at - reported >= .125) {
          current.current.onTime(index, at)
          reported = at
        }
        frame = requestAnimationFrame(tick)
      }
      frame = requestAnimationFrame(tick)
    }

    function failed(error?: unknown) {
      if (signal.aborted) return
      media.dispose()
      current.current.notify(error instanceof LayerReadError ? error.message :
        '이 장면을 재생할 수 없어요. 자료를 바꾸거나 다시 시도해 보세요.')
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
