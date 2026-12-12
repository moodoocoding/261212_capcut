import {it,expect} from 'vitest'
import {newProject,newScene,uid,type Asset,type Layer} from './types'
import {makeLayer,layerSpans,sliceLayers,sourceTime} from './layers'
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
