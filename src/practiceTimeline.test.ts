import {it,expect} from 'vitest'
import {newCaption,newProject,newScene} from './types'
import {timelineTask} from './practiceTimeline'

it('응원하는 글을 그대로 두고 5초부터 8초 직전까지 보여야 성공한다',()=>{
  const cheer=newCaption('달려라, 우리 반!',5,1)
  const scene={...newScene(),length:8,captions:[cheer]}
  const project=newProject('운동회',[newScene(),scene,newScene()])
  const progress={selected:cheer.id,played:false}
  const task=()=>timelineTask('timing',project,progress)
  expect(task().success).toBe(false)
  cheer.to=4
  expect(task().success).toBe(false)
  progress.played=true
  expect(task().success).toBe(true)
  cheer.text='다른 글'
  expect(task().success).toBe(false)
  cheer.text='달려라, 우리 반!'
  cheer.from=.9
  expect(task().success).toBe(false)
})

it('종을 신호에 맞춘 다음 앞에 사진을 넣으면 음악은 그대로, 종은 신호와 함께 움직여야 한다',()=>{
  const race={...newScene(),length:8,captions:[newCaption('출발!',4,2.5)]}
  const project=newProject('운동회',[newScene(),race,newScene()])
  const media={id:'a',kind:'audio' as const,duration:16,thumb:'',blob:new Blob()}
  const music={media,start:0,length:16,id:'music',name:'신나는 발걸음',volume:.2,size:.3,position:'tl' as const,offset:0,lane:1 as const}
  const bell={...music,id:'bell',name:'시작 종',lane:2 as const,follow:true,start:6.5,length:1.5}
  project.layers=[music,bell]
  const task=()=>timelineTask('bell',project,{bellId:'bell'})
  expect(task().success).toBe(false)
  project.scenes.splice(1,0,newScene({...media,kind:'image'}))
  expect(task().success).toBe(false)
  bell.start=10.5
  expect(task().success).toBe(true)
  music.volume=0
  expect(task().success).toBe(false)
  music.volume=.2
  bell.follow=false
  expect(task().success).toBe(false)
})

it('두 스티커가 같은 시간에 서로 다른 자리에서 보여야 성공한다',()=>{
  const project=newProject('운동회',[newScene(),newScene(),newScene()])
  const media={id:'img',kind:'image' as const,duration:4,thumb:'',blob:new Blob()}
  const badge={media,start:4,length:4,id:'badge',name:'우리 반 뉴스',volume:0,size:.3,position:'tl' as const,offset:0,lane:1 as const,sticker:true}
  const star={...badge,id:'star',name:'최고예요!',lane:2 as const}
  project.layers=[badge,star]
  const task=()=>timelineTask('stickers',project,{})
  expect(task().success).toBe(false)
  project.layers=[badge,{...star,position:'tr'}]
  expect(task().success).toBe(true)
  project.layers=[badge,{...star,position:'tr',start:8}]
  expect(task().success).toBe(false)
})

it('사진을 겹쳐 본 다음 되돌리고, 같은 사진을 뒤에 붙여 20초가 되어야 한다',()=>{
  const media={id:'img',kind:'image' as const,duration:4,thumb:'',blob:new Blob()}
  const photo={...newScene(media),credit:'학교 전경 · 우리반 영상실'}
  const project=newProject('운동회',[newScene(),{...newScene(),length:8},photo,newScene()])
  expect(timelineTask('photos',project,{}).success).toBe(false)
  expect(timelineTask('photos',project,{overlaid:true}).success).toBe(true)
  photo.credit='이어달리기'
  expect(timelineTask('photos',project,{overlaid:true}).success).toBe(false)
})

it('기본 타임라인은 사진 크기와 효과음 시작이 모두 바뀌어야 성공한다',()=>{
  const p=newProject('연습',[newScene(),newScene()])
  const image={id:'img',kind:'image' as const,duration:4,thumb:'',blob:new Blob()}
  const picture={media:image,start:2,length:4,id:'picture',volume:0,size:.3,position:'tl' as const,offset:0}
  const chime={...picture,id:'sound',media:{...image,id:'sound',kind:'audio' as const},volume:.3}
  const progress={sought:true,originals:[picture,chime]}
  const task=()=>timelineTask('timeline',p,progress)
  p.layers=[{...picture,size:.4},chime]
  expect(task().success).toBe(false)
  p.layers=[{...picture,size:.4},{...chime,start:0}]
  expect(task().success).toBe(true)
})
