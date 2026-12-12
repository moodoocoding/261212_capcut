import {expect, test} from 'vitest'
import {newScene, newProject, newCaption} from '../types'
import {Session, availableName, Saves} from './session'

test('옮긴 장면과 함께 자막도 움직이고, 빼기를 되돌리면 재생 위치도 돌아온다', () => {
  const title = {...newScene(), label: '제목'}
  const clip = {...newScene(), captions: [newCaption('힘내!', 4)]}
  const work = new Session(newProject('운동회', [title, clip]))
  work.go(1, 2)
  work.move(1, 0)
  work.remove()
  expect(work.project.scenes).toEqual([title])
  work.undo()
  expect(work.project).toMatchObject({scenes: [clip, title], index: 0, time: 2})
  work.redo()
  expect(work.project.scenes).toEqual([title])
})

test('스무 번 되돌린 뒤 새로 고치면 이전 편집으로 돌아갈 수 없다', () => {
  const work = new Session(newProject('뉴스', [newScene()]))
  for (let i=1; i<=20; i++) work.update({...work.project.scenes[0], label: String(i)})
  for (let i=1; i<=20; i++) work.undo()
  expect(work.project.scenes[0].label).toBe('')
  work.update({...work.project.scenes[0], label: '학교 소식'})
  expect(work.canRedo).toBe(false)
})

test('동일한 별칭으로 백업을 다시 열면 고유 번호를 제안한다', () => {
  expect(availableName('모둠 1', ['모둠 1','모둠 2'])).toBe('모둠 3')
})

test('용량 부족으로 미저장 상태가 된 작품을 최신 편집 그대로 다시 저장할 수 있다', async () => {
  let full = true
  let saved
  const queue = new Saves(async p => {
    if (full) throw Error('용량 부족')
    saved = p.name
  })
  const p = newProject('뉴스', [newScene()])
  await expect(queue.write(p)).rejects.toThrow('용량 부족')
  full = false
  await queue.write({...p, name: '새 뉴스'})
  expect(saved).toBe('새 뉴스')
})
