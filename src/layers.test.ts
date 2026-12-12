import {newsScene} from './newsRender'
import {it,expect} from 'vitest'
import {newProject,newScene,uid,type Asset,type Layer} from './types'
import {placeLayer,makeLayer,layerSpans,sliceLayers,sourceTime,shorteningNotice} from './layers'
import {Session} from './shell/session'
import {separate} from './projectFiles'

function project() {
  const p=newProject('이어 보기',[newScene(),newScene()])
  const media:Asset={id:uid(),kind:'video',blob:new Blob(['video']),thumb:'',duration:12}
  const overlay:Layer={...makeLayer(p,media,2),offset:1,length:5}
  const audio=makeLayer(p,{...media,id:uid(),kind:'audio',duration:2},3)
  return {...p,layers:[overlay,audio]}
}
it('keeps picture and sound aligned across a cut with independent source offsets',()=>{
  const p=project()
  expect(layerSpans(p,0).map(s=>[s.from,s.to,!!s.overlay,!!s.sound])).toEqual([
    [0,2,false,false],[2,3,true,false],[3,4,true,true]])
  const [first,second,last]=layerSpans(p,1)
  expect([first.to,second.to,last.to]).toEqual([1,3,4])
  expect(sourceTime(first.overlay!,4)).toBe(3)
  expect(sourceTime(first.sound!,4)).toBe(1)
  expect(sliceLayers(p,4,4).map(l=>[l.start,l.offset,l.length])).toEqual([[0,3,3],[0,1,1]])
})
it('saves added media, prevents double booking, and fits new clips to the gap',()=>{
  const p=project()
  const {assets,edits}=separate(p)
  expect(assets.size).toBe(2)
  expect(JSON.parse(edits).layers[0].media).toBe(p.layers[0].media.id)
  expect(makeLayer(p,p.layers[0].media,0).length).toBe(2)
  expect(()=>makeLayer(p,p.layers[1].media,4)).toThrow()
  expect(()=>separate({...p,layers:[...p.layers,{...p.layers[0],id:uid()}]})).toThrow()
})
it('shortening the project clips its tracks together and undo restores them',()=>{
  const p=project(), work=new Session(p)
  work.remove()
  expect(work.project.layers!.map(l=>l.length)).toEqual([2,1])
  work.undo()
  expect(work.project.layers).toEqual(p.layers)
})
it('구간이 줄어드는 자료와 통째로 빠지는 자료를 구분한다',()=>{
  const p=project()
  expect(shorteningNotice(p,7)).toBe('')
  expect(shorteningNotice(p,4)).toBe('겹친 영상이 3초 짧아져요. 소리가 1초 짧아져요.')
  expect(shorteningNotice(p,3)).toBe('소리 1개가 빠져요. 겹친 영상이 4초 짧아져요.')
  expect(shorteningNotice(p,2)).toBe('겹친 영상 1개, 소리 1개가 빠져요.')
  expect(p.layers.map(l=>l.length)).toEqual([5,2])
})

it('종을 넣을 때 구간 전체가 빈 소리 줄을 찾고 고른 줄은 바꾸지 않는다',()=>{
  const p=project()
  const bell=p.layers[1].media
  const ring=placeLayer(p,bell,2,{name:'시작 종',follow:true,volume:.6})
  expect(ring).toMatchObject({lane:2,start:2,length:2,name:'시작 종',follow:true,volume:.6})
  expect(()=>placeLayer(p,bell,2,{lane:1})).toThrow('빈')
  expect(()=>placeLayer({...p,layers:[...p.layers,ring]},bell,3)).toThrow('빈')
  expect(placeLayer(p,bell,7)).toMatchObject({lane:1,start:7,length:1})
  expect(p.layers).toHaveLength(2)
})
it('장면 경계를 넘어간 두 화면과 두 소리를 저장하고, 줄 번호 순서로 재생한다',()=>{
  const p=project()
  const sticker=placeLayer(p,{...p.layers[0].media,id:uid(),kind:'image'},3,{sticker:true})
  const bell=placeLayer(p,p.layers[1].media,3.5)
  const work=new Session(p)
  work.edit({...p,layers:[bell,sticker,...p.layers]})
  const span=layerSpans(work.project,1)[0]
  expect(span.to).toBe(1)
  expect(span.overlays).toEqual([p.layers[0],sticker])
  expect(span.sounds).toEqual([p.layers[1],bell])
  expect(separate(work.project).assets.size).toBe(3)
})
it('동시에 보이는 두 자료는 처음부터 서로 다른 구석에 놓인다',()=>{
  const p=project(), picture={...p.layers[0].media,kind:'image' as const}
  expect(placeLayer(p,picture,3).position).toBe('tl')
  const title=placeLayer({...p,layers:[]},picture,0,{name:'우리 반 뉴스'})
  expect(title.position).toBe('tl')
  expect(placeLayer({...p,layers:[title]},picture,1,{name:'최고예요!'}).position).toBe('tr')
})
it('두 영상 한도에는 보이는 뉴스 옆 영상이 포함되고, 기존 세 영상은 그대로 열고 고친다',()=>{
  const p=project()
  const video=p.layers[0].media
  const scene={...newsScene('school'),length:4,media:video}
  scene.news={...scene.news!,side:{...video,id:uid()},fullscreen:false}
  const next={...p,scenes:[newScene(),scene],layers:[]}
  expect(()=>placeLayer(next,video,3)).toThrow('사진')
  expect(placeLayer(next,{...video,duration:4},0).length).toBe(4)
  const still={...video,kind:'image' as const,id:uid()}
  expect(placeLayer(next,still,3).length).toBe(5)
  const picture={...next,scenes:[newScene(still),newScene()]}
  const one=placeLayer(picture,video,0)
  expect(placeLayer({...picture,layers:[one]},video,1).lane).toBe(2)
  const hidden={...scene,news:{...scene.news,fullscreen:true}}
  const work=new Session({...p,scenes:[newScene(),hidden],index:1})
  expect(()=>work.update(scene)).toThrow('사진')
  const legacy=new Session({...p,scenes:[newScene(),scene],index:1})
  legacy.update({...scene,credit:'학교 뉴스'})
  expect(separate(legacy.project).assets.size).toBe(3)
  expect(legacy.project.layers).toEqual(p.layers)
})
it('한 줄에 20개, 화면과 소리 네 줄에는 모두 40개까지 담는다',()=>{
  const p=project()
  const sound={...p.layers[1].media,duration:.1}
  const layers=Array.from({length:20},(_,i)=>placeLayer(p,sound,i/10))
  const fullTrack={...p,layers}
  expect(placeLayer(fullTrack,sound,2).lane).toBe(2)
  expect(()=>separate({...p,layers:[...layers,{...layers[0],id:uid(),start:2}]})).toThrow('20개')
  const full={...p,layers:[...layers,...layers.map(l=>({...l,lane:2 as const,id:uid()}))]}
  expect(separate(full).assets.size).toBe(1)
  expect(()=>placeLayer(full,p.layers[0].media,0)).toThrow('40개')
  expect(()=>separate({...full,layers:[...full.layers,p.layers[0]]})).toThrow('40개')
})

it('장면을 뺄 때 내 파일에서 넣은 고정 자료도 어느 줄, 몇 초에서 시작했는지 알린다',()=>{
  const p=project()
  p.layers[0].lane=2
  const message=shorteningNotice(p,[{...p.scenes[0],length:3}])
  expect(message).toContain('소리 1개가 빠져요.')
  expect(message).toContain('겹친 영상이 4초 짧아져요.')
  expect(message).toMatch(/화면 2[^.]*2초/)
  expect(message).toMatch(/소리 1[^.]*3초/)
})
