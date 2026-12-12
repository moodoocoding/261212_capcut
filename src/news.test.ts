import { expect, test } from 'vitest'
import { newsScene } from './newsRender'

test.each(['blue','school','weather'] as const)('%s 뉴스 꾸러미는 촬영·취재 메모 없이 표지로 쓸 수 있다', studio => {
  const scene = newsScene(studio)
  expect(scene.length).toBe(8)
  expect(scene.media).toBeUndefined()
  expect(scene.news).toMatchObject({ studio, note: '', from: 0, to: 8 })
  expect(scene.news?.title.trim()).toBeTruthy()
  expect(scene.news?.role.trim()).toBeTruthy()
})
