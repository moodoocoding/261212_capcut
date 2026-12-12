import { expect, it } from 'vitest'
import { backup, restore } from './store'
import { newCaption, newProject, newScene } from './types'

it('T31 · 백업을 새 작품으로 열어 자막·전환과 멈춘 위치를 이어서 고친다', async () => {
  const scene = { ...newScene(), label: '운동장', captions: [newCaption('1교시\n달리기', 4)] }
  const original = { ...newProject('우리 학교', [{ ...newScene(), fade: true }, scene]), index: 1, time: 2 }
  const recovered = await restore(await backup(original))
  expect(recovered.id).not.toEqual(original.id)
  expect(recovered).toMatchObject({ name: '우리 학교', scenes: [{ fade: true }, { label: '운동장', captions: [{ text: '1교시\n달리기' }] }], index: 1, time: 2 })
})

it('T31 · 글이 일부 바뀐 백업과 길이가 맞지 않는 자막을 거절한다', async () => {
  const original = newProject('우리 학교', [{ ...newScene(), label: '12345' }])
  const saved = await backup(original)
  const data = new Uint8Array(await saved.arrayBuffer())
  data[new TextDecoder('latin1').decode(data).indexOf('12345')] = 50
  await expect(restore(new Blob([data]))).rejects.toThrow(/백업/)
  original.scenes[0].captions = [newCaption('첫 장면', 50)]
  await expect(restore(await backup(original))).rejects.toThrow(/백업/)
})
