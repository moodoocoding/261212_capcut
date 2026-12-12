import { uid, newCaption, voiceDuration, type Caption, type Scene } from './types'

export type CutRange = {from:number; to:number}

export function cutError({from,to}:CutRange) {
  return from >= to ? '끝을 시작보다 뒤로 옮겨요.'
    : to - from < .5 - 1e-6 ? '0.5초 이상 남겨요.' : ''
}

export function cutImpact(scene:Scene, start:number, end:number) {
  const count = scene.captions.filter(c => c.from < start || c.to > end).length
  const audio = scene.voice && (start > 0 || voiceDuration(scene) > end)
  return [count && ('자막 ' + count + '개'), audio && '녹음'].filter(Boolean).join(', ')
}

export function trimScene(scene: Scene, from: number, to: number): Scene {
  if (!(0 <= from && from < to && to <= scene.length)) throw new Error('이 장면 안에서 끝을 시작보다 뒤로 옮겨요.')
  const length = to - from
  const clip = (time: number) => Math.min(length, Math.max(0, time - from))
  const voiceOffset = scene.voiceOffset + from
  const voiceLength = clip(voiceDuration(scene))
  const voice = voiceLength > 0 ? scene.voice : undefined
  const times = scene.news?.times && Object.fromEntries(
    Object.entries(scene.news.times).map(([key, range]) => [key, { from: clip(range.from), to: clip(range.to) }])
  )
  return {
    ...scene, length, offset: scene.offset + from,
    voice, voiceOffset: voice ? voiceOffset : 0, voiceLength: voice ? voiceLength : undefined,
    news: scene.news && { ...scene.news, times, from: clip(scene.news.from), to: clip(scene.news.to) },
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

// News notes can add captions out of order. Report the first collision in time.
export function captionConflict(scene: Scene) {
  const until = { top: 0, middle: 0, bottom: 0 }
  for (const c of scene.captions.filter(c => c.text.trim()).sort((a,b) => a.from - b.from)) {
    if (c.from < until[c.position]) return c
    until[c.position] = c.to
  }
}

export function scriptCaptions(script: string, length: number): Caption[] {
  const lines = script.split(/\r?\n/).map(line => line.trim()).filter(Boolean)
  const boundary = (i: number) => i / lines.length * length
  return lines.map((line, i) => newCaption(line, boundary(i + 1), boundary(i)))
}
