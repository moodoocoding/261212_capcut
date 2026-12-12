import { expect, test } from 'vitest'
import { newCaption, newScene, type Asset } from './types'
import { trimScene, splitScene, scriptCaptions } from './edit'

const video: Asset = { id: '운동장', kind: 'video', blob: new Blob(), thumb: '', duration: 10 }
const voice: Asset = { ...video, id: '녹음', kind: 'audio', duration: 9 }

test('10초 영상의 2~8초를 남기면 보이는 자막과 녹음이 6초 구간에 맞춰진다', () => {
  const scene = {
    ...newScene(video), voice, voiceVolume: .75, fade: true,
    captions: [
      newCaption('앞', 2), newCaption('하나', 5, 1),
      newCaption('둘', 9, 6), newCaption('끝', 10, 8)
    ]
  }
  const result = trimScene(scene, 2, 8)
  expect(result).toMatchObject({
    length: 6, offset: 2, voiceOffset: 2, voiceVolume: .75, fade: true,
    captions: [{ text: '하나', from: 0, to: 3 }, { text: '둘', from: 4, to: 6 }]
  })
  expect(result.voice).toBe(voice)
  expect(result.media).toBe(video)
  expect(scene.length).toBe(10)
  expect(scene.captions[1].from).toBe(1)
})

test('3초에서 나누면 대본과 녹음은 끊김 없이 이어지고 전환은 뒤 조각에만 남는다', () => {
  const scene = {
    ...newScene(video), offset: 1, length: 8, voice, voiceOffset: .5, fade: true,
    captions: [newCaption('첫 줄', 4), newCaption('둘째 줄', 8, 4)]
  }
  const [a, b] = splitScene(scene, 3)
  expect(a).toMatchObject({
    length: 3, offset: 1, voiceOffset: .5, fade: false,
    captions: [{ text: '첫 줄', from: 0, to: 3 }]
  })
  expect(b).toMatchObject({
    length: 5, offset: 4, voiceOffset: 3.5, fade: true,
    captions: [{ text: '첫 줄', from: 0, to: 1 }, { text: '둘째 줄', from: 1, to: 5 }]
  })
  expect(b.id).not.toEqual(a.id)
  expect(b.captions[0].id).not.toEqual(a.captions[0].id)
  expect(b.voice).toBe(voice)
})

test('나누는 위치의 양쪽에 0.5초씩 남기고 거꾸로 된 구간은 거부한다', () => {
  const scene = newScene(video)
  for (const time of [.49, 9.51, NaN]) expect(() => splitScene(scene, time)).toThrow('0.5초')
  expect(splitScene(scene, 9.5)[1].length).toBe(.5)
  expect(() => trimScene(scene, 7, 7)).toThrow('끝')
  expect(() => trimScene(scene, 6, 1)).toThrow('끝')
  expect(() => trimScene(scene, 0, 12)).toThrow('끝')
})

test('녹음이 끝난 뒤의 조각에서는 뉴스 글자가 남은 시간에만 보인다', () => {
  const scene = {
    ...newScene(video), voice, voiceOffset: 7,
    news: {
      studio: 'blue' as const, desk: 'light' as const, height: .5,
      title: '운동장 소식', role: '', logo: '', place: '', source: '', date: '',
      note: '', fullscreen: false, right: true, from: 3, to: 6
    }
  }
  const [a, b] = splitScene(scene, 2)
  expect(b.voice).toBeUndefined()
  expect(b.voiceOffset).toBe(0)
  expect(a.news).toMatchObject({ from: 2, to: 2 })
  expect(b.news).toMatchObject({ from: 1, to: 4 })
})

test('8초짜리 장면의 두 줄 대본은 빈 줄을 뛰어넘어 4초씩 보인다', () => {
  expect(scriptCaptions('운동장 소식입니다.\r\n \n우리 반 1등!\n', 8)).toMatchObject([
    { text: '운동장 소식입니다.', from: 0, to: 4 },
    { text: '우리 반 1등!', from: 4, to: 8 }
  ])
})

test('0.1초씩 조절한 2.3초 장면도 끝에서 정확히 0.5초 앞에서 나뉜다', () => {
  const scene = { ...newScene(video), length: 2.3 }
  expect(splitScene(scene, 1.8)[1].length).toBeCloseTo(.5)
})

test('8초 사진을 반으로 나눈 다음 앞 장면을 늘려도 뒤 4초 목소리가 반복되지 않는다', () => {
  const scene = { ...newScene({...video,kind:'image'}), length:8, voice:{...voice,duration:8} }
  const [first, second] = splitScene(scene, 4)
  const extended = { ...first, length:6 }
  expect(extended.voiceLength).toBe(4)
  expect(second.voiceOffset).toBe(4)
  expect(splitScene(extended, 5)[1].voice).toBeUndefined()
})
