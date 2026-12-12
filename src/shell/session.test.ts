import {placeLayer,shorteningNotice} from '../layers'
import {trimScene,splitScene} from '../edit'
import {expect, test} from 'vitest'
import {newsScene} from '../newsRender'
import {newScene, newProject, newCaption} from '../types'
import {Session, availableName, Saves} from './session'
import {safeName} from './common'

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

test('원본을 공유한 장면은 한 번만 세고 300MB를 넘는 추가·교체·녹음은 이전 상태를 유지한다', () => {
  const full = {id:'학교', kind:'video' as const, thumb:'', duration:8,
    blob:new Blob(Array(300).fill(new Blob([new Uint8Array(1_000_000)])))}
  const extra = {...full, id:'운동장', blob:new Blob(['1'])}
  const first = newScene(full)
  const second = newScene()
  const work = new Session(newProject('뉴스', [first, second]))
  work.go(1)
  work.update({...second,media:full})
  work.undo()
  const unchanged = work.project
  expect(() => work.edit({...unchanged, scenes:[first, second, newScene(extra)]})).toThrow('300MB')
  expect(() => work.update({...second,media:extra})).toThrow('300MB')
  expect(() => work.update({...second,voice:{...extra,kind:'audio'}})).toThrow('300MB')
  expect(work.project).toBe(unchanged)
  expect(work.canUndo).toBe(false)
  expect(work.canRedo).toBe(true)
  work.go(0)
  work.update({...first,media:extra})
  expect(work.project.scenes[0].media).toBe(extra)
})

test('자막 1,000개가 있는 뉴스에 수첩 문장을 더 넣어도 백업 가능한 원래 장면이 남는다', () => {
  const scene = newsScene('blue')
  scene.captions = Array.from({length:1000}, () => newCaption('원래 자막', 4))
  const work = new Session(newProject('뉴스', [scene]))
  expect(() => work.update({...scene,captions:[...scene.captions,newCaption('수첩 문장', 4)]})).toThrow('1,000')
  expect(work.project.scenes[0].captions).toHaveLength(1000)
})

test('발표 파일 이름에 한글은 남기고 경로 문자와 제어 문자를 바꾼다', () => {
  expect(safeName(' 학교/뉴스:5학년\n방송\u0085본. ')).toBe('학교_뉴스_5학년_방송_본')
  expect(safeName(' ... ')).toBe('우리반 영상')
})

const race=()=>{
  const p=newProject('출발',[newScene(),newScene(),newScene(),newScene()])
  const sound={id:'소리',kind:'audio' as const,thumb:'',duration:16,blob:new Blob(['audio'])}
  const song=placeLayer(p,sound,0,{name:'발걸음'})
  const bell=placeLayer({...p,layers:[song]},{...sound,id:'종',duration:1.5},6.5,{name:'시작 종',follow:true})
  return {...p,layers:[song,bell]}
}
test('달리기 앞에 사진을 넣으면 효과음은 장면을 따라가고 음악은 처음부터 흐른다',()=>{
  const p=race(), work=new Session(p)
  const [first,...rest]=p.scenes
  work.edit({...p,scenes:[first,newScene(),...rest]})
  expect(work.project.layers).toMatchObject([{start:0,length:16},{start:10.5,length:1.5}])
  work.move(2,0)
  expect(work.project.layers![1].start).toBe(2.5)
  work.remove()
  expect(work.project.layers).toEqual([p.layers[0]])
  work.undo()
  expect(work.project.layers![1].start).toBe(2.5)
  work.redo()
  expect(work.project.layers).toEqual([p.layers[0]])
})

test('나눈 지점에서 시작한 종은 뒤 조각에 남고, 앞부분을 덜어 낼 때 손실과 시각을 미리 알린다',()=>{
  const p=race(), work=new Session(p)
  const [first,scene,...rest]=p.scenes
  const [before,after]=splitScene(scene,2.5)
  const scenes=[first,before,after,...rest]
  expect(shorteningNotice(p,scenes)).toBe('')
  work.edit({...p,scenes})
  work.go(2)
  expect(work.project.layers![1]).toMatchObject({start:6.5,length:1.5,offset:0})
  const trimmed=trimScene(after,.5,1.5)
  const message=shorteningNotice(work.project,[first,before,trimmed,...rest])
  expect(message).toContain('시작 종')
  expect(message).toContain('0.5초')
  expect(message).toContain('3번 장면')
  expect(work.project.layers![1].length).toBe(1.5)
  work.update(trimmed)
  expect(work.project.layers![1]).toMatchObject({start:6.5,length:1,offset:.5})
  work.move(2,0)
  expect(work.project.layers![1]).toMatchObject({start:0,length:1,offset:.5})
})

test('장면을 옮겨 종과 고정 소리가 겹치면 빈 줄을 미리 안내하고 한 번에 되돌린다',()=>{
  const p=race()
  const [song,bell]=p.layers
  const effect={...bell,id:'박수',name:'박수',follow:false,start:2}
  const work=new Session({...p,layers:[effect,bell]})
  const proposal=work.moved(1,0)
  const notice=shorteningNotice(work.project,proposal.scenes)
  expect(notice).toContain('소리 1')
  expect(notice).toContain('시작 종')
  expect(notice).toContain('2.5초')
  expect(work.project.layers).toEqual([effect,bell])
  work.edit(proposal)
  expect(work.project.layers).toMatchObject([effect,{start:2.5,lane:1}])
  work.undo()
  expect(work.project.layers).toEqual([effect,bell])
  const full=new Session({...p,layers:[effect,bell,song]})
  expect(()=>full.move(1,0)).toThrow('빈')
  expect(full.canUndo).toBe(false)
  expect(full.project.layers).toEqual([effect,bell,song])
})

test('앞 장면 길이가 소수여도 다음 장면 첫 순간의 종은 그 장면에 남는다',()=>{
  const p=race()
  const [first,second,third]=p.scenes
  const short={...second,length:2.1}
  const bell={...p.layers[1],start:6.1}
  const work=new Session({...p,scenes:[first,short,third],layers:[bell]})
  work.go(1)
  work.edit({...work.project,scenes:[first,short,newScene(),third]})
  expect(work.project.layers).toEqual([{...bell,start:10.1}])
  work.undo()
  work.remove()
  expect(work.project.layers).toEqual([{...bell,start:4}])
})
