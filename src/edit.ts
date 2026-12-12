import { uid, newCaption, type Caption, type Scene } from './types'

export function trimScene(scene: Scene, from: number, to: number): Scene {
  if (!(0 <= from && from < to && to <= scene.length)) throw new Error('이 장면 안에서 끝을 시작보다 뒤로 옮겨요.')
  const length = to - from
  const clip = (time: number) => Math.min(length, Math.max(0, time - from))
  const voiceOffset = scene.voiceOffset + from
  const voice = scene.voice && voiceOffset < scene.voice.duration ? scene.voice : undefined
  return {
    ...scene, length, offset: scene.offset + from,
    voice, voiceOffset: voice ? voiceOffset : 0,
    news: scene.news && { ...scene.news, from: clip(scene.news.from), to: clip(scene.news.to) },
    captions: scene.captions.filter(c => c.to > from && c.from < to)
      .map(c => ({ ...c, from: clip(c.from), to: clip(c.to) }))
  }
}

export function splitScene(scene: Scene, time: number): [Scene, Scene] {
  if (!(time >= .5 - 1e-9 && time <= scene.length - .5 + 1e-9)) throw new Error('나눌 곳 앞뒤에 0.5초씩은 남겨요.')
  const before = trimScene(scene, 0, time)
  const after = trimScene(scene, time, scene.length)
  return [
    { ...before, fade: false },
    { ...after, id: uid(), captions: after.captions.map(c => ({ ...c, id: uid() })) }
  ]
}

export function scriptCaptions(script: string, length: number): Caption[] {
  const lines = script.split(/\r?\n/).map(line => line.trim()).filter(Boolean)
  const boundary = (i: number) => i / lines.length * length
  return lines.map((line, i) => newCaption(line, boundary(i + 1), boundary(i)))
}
