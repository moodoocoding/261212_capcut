import {beforeTime,duration,limit,uid,visibleSide,type Asset,type Layer,type Project,type Scene} from './types'

export const isAudio=(l:Layer)=>l.media.kind==='audio'
export const sceneStart=(p:Project,i:number)=>p.scenes.slice(0,i).reduce((a,s)=>a+s.length,0)
export const sourceTime=(l:Layer,at:number)=>Math.max(0,l.offset+at-l.start)
export const layerEnd=(l:Layer)=>l.start+l.length

const lanes=[1,2] as const
// Device saves and portable backups can contain values outside the TS type.
export function laneOf({lane=1}:{lane?:unknown}):1|2 {
  if (lane!==1 && lane!==2) throw Error('줄 번호를 확인해 주세요. 화면과 소리는 각각 1번과 2번 줄만 쓸 수 있어요.')
  return lane
}
const overlaps=(a:Layer,b:Layer)=>a.start<layerEnd(b)-1e-6 && b.start<layerEnd(a)-1e-6

function available(layers:Layer[],layer:Layer,lane:1|2) {
  const track=layers.filter(l=>isAudio(l)===isAudio(layer) && laneOf(l)===lane)
  return track.length<limit && !track.some(l=>overlaps(l,layer))
}

type LayerOptions=Partial<Pick<Layer,'lane'|'follow'|'name'|'sticker'|'volume'|'credit'>>

// Only the end of the project can shorten a new clip, never a neighbour.
export function placeLayer(p:Project,media:Asset,start:number,options:LayerOptions={}):Layer {
  const layer=makeLayer({...p,layers:[]},media,start)
  if (!isAudio(layer)) {
    const corners:Layer['position'][]=options.name?['tl','tr','br','bl']:['tr','tl','br','bl']
    const active=(p.layers??[]).filter(l=>!isAudio(l) && overlaps(l,layer))
    layer.position=corners.find(c=>!active.some(l=>l.position===c))??corners[0]
  }
  for (const lane of options.lane?[options.lane]:lanes) {
    if (!available(p.layers??[],layer,lane)) continue
    const clip={...layer,...options,lane}
    const next={...p,layers:[...(p.layers??[]),clip]}
    validateLayers(next)
    if (media.kind==='video') checkVideos(p,next)
    return clip
  }
  throw Error('자료가 들어갈 자리가 없어요. 빨간 막대를 빈 곳으로 옮겨요.')
}

// Older projects could already contain three videos. Preserve those sources
// through saves, restores and edits, but do not create new combinations.
function excessVideos(p:Project) {
  const combinations=new Set<string>()
  if (!p.layers?.some(l=>l.media.kind==='video')) return combinations
  p.scenes.forEach((scene,index)=>{
    for (const span of layerSpans(p,index)) {
      const sources=[scene.media,visibleSide(scene),...span.overlays.map(l=>l.media)]
      const ids=sources.flatMap(media=>media?.kind==='video'?[media.id]:[])
      if (ids.length>2) combinations.add(JSON.stringify(ids))
    }
  })
  return combinations
}

export function checkVideos(before:Project,next:Project) {
  const excess=excessVideos(next)
  if (!excess.size) return
  const previous=excessVideos(before)
  for (const group of excess) if (!previous.has(group)) {
    throw Error('뉴스 옆 영상까지 한꺼번에 영상 2개만 틀 수 있어요. 사진을 고르거나 시간을 옮겨요.')
  }
}

export function validateLayers(p:Project) {
  if ((p.layers?.length??0)>limit*2) throw Error('화면과 소리는 모두 합쳐 40개까지 넣을 수 있어요.')
  for (const audio of [true,false]) for (const lane of lanes) {
    const track=(p.layers??[]).filter(l=>isAudio(l)===audio && laneOf(l)===lane).sort((a,b)=>a.start-b.start)
    if(track.length>limit) throw Error('한 줄에 20개까지 넣을 수 있어요.')
    let end=0
    for(const l of track) {
      if(l.start<end-1e-6) throw Error('같은 줄의 다른 자료와 겹쳐요. 빈 곳에 넣어 주세요.')
      if(!(l.length>0 && l.start>=0 && layerEnd(l)<=duration(p)+1e-6 && l.offset>=0 &&
        (l.media.kind==='image' || l.offset+l.length<=l.media.duration+1e-6) &&
        l.volume>=0 && l.volume<=1 && l.size>=.15 && l.size<=1)) throw Error('추가한 자료의 길이나 위치를 확인해 주세요.')
      end=layerEnd(l)
    }
  }
}

export function makeLayer(p:Project,media:Asset,start:number):Layer {
  const audio=media.kind==='audio'
  const lane=(p.layers??[]).filter(l=>isAudio(l)===audio)
  if(lane.length>=limit) throw Error('한 줄에 20개까지 넣을 수 있어요.')
  if(lane.some(l=>start>=l.start && start<layerEnd(l)-1e-6)) throw Error('이 자리에 이미 자료가 있어요. 빨간 막대를 빈 곳으로 옮겨요.')
  const end=Math.min(duration(p),...lane.filter(l=>l.start>start).map(l=>l.start))
  const length=Math.min(end-start,media.duration)
  if(length<.05) throw Error('넣을 자리가 너무 짧아요. 빨간 막대를 앞으로 옮겨요.')
  return {id:uid(),media,start,length,offset:0,volume:audio ? .45 : 0,size:.35,position:'tr'}
}

// A followed clip belongs to the scene containing its first frame, even after
// a cut. Recompute this anchor from the old clock before changing the scenes.
export function fitLayers(p:Project, scenes:Scene[]) {
  const next={...p,scenes}, end=duration(next)
  const moved=new Set<string>()
  const fitted=(p.layers??[]).flatMap(layer=>{
    let {start,length,offset}=layer
    if (layer.follow) {
      const {index,time}=locate(p,start)
      const scene=p.scenes[index]
      const i=scenes.findIndex(s=>s.id===scene.id)
      if (i<0) return []
      const updated=scenes[i]
      let local=time
      // Splitting leaves the project clock intact. During a trim, retain only
      // the part of the source still heard or seen in the kept interval.
      if (scenes.length===p.scenes.length && updated.length<scene.length) {
        const from=updated.media===scene.media ? updated.offset-scene.offset : 0
        local-=from
        if (local>=updated.length-1e-6) return []
        if (from+updated.length<scene.length-1e-6) length=Math.min(length,updated.length-local)
        if (local<0) {
          offset-=local
          length+=local
          local=0
        }
      }
      start=sceneStart(next,i)+local
      if (Math.abs(start-layer.start)>1e-6) moved.add(layer.id)
    }
    length=Math.min(length,end-start)
    return length>1e-6 ? [{...layer,start,length,offset}] : []
  })
  // Reserve stationary clips first. If both lanes are taken, validation will
  // reject the edit without changing the original project or its undo history.
  const placed=fitted.filter(l=>!moved.has(l.id))
  for (const l of fitted.filter(l=>moved.has(l.id)).sort((a,b)=>a.start-b.start)) {
    const other=laneOf(l)===1?2:1
    if (!available(placed,l,laneOf(l)) && available(placed,l,other)) l.lane=other
    placed.push(l)
  }
  return fitted
}

export function shorteningNotice(p:Project,change:number|Scene[]) {
  const fitted=typeof change==='number' ? sliceLayers(p,0,change) : fitLayers(p,change)
  const removed=new Map<string,number>()
  const notices:string[]=[]
  for (const layer of p.layers??[]) {
    const next=fitted.find(l=>l.id===layer.id)
    const lost=layer.length-(next?.length??0)
    const name=isAudio(layer)?'소리':layer.media.kind==='image'?'겹친 사진':'겹친 영상'
    if (next && laneOf(next)!==laneOf(layer) && typeof change!=='number') {
      const index=locate({...p,scenes:change},next.start).index+1
      const target=(isAudio(next)?'소리 ':'화면 ')+laneOf(next)
      notices.push(index+'번 장면에서 ‘'+(layer.name||name)+'’이 다른 자료와 겹쳐요. '+ +next.start.toFixed(2)+'초에 빈 ‘'+target+'’ 줄로 옮겨요.')
    }
    if (lost<=1e-6) continue
    if (typeof change!=='number' || layer.follow || layer.name) {
      const index=locate(p,layer.start).index+1
      const track=(isAudio(layer)?'소리 ':'화면 ')+laneOf(layer)
      notices.push(index+'번 장면, '+track+'에 넣은 ‘'+(layer.name||name)+'’의 시작은 '+ +layer.start.toFixed(2)+'초예요.')
    }
    if (!next) removed.set(name,(removed.get(name)??0)+1)
    else notices.push(name+(isAudio(layer)?'가 ':'이 ')+(lost<.01?'0.01초 미만':+lost.toFixed(2)+'초')+' 짧아져요.')
  }
  if (removed.size) notices.unshift([...removed].map(([name,n])=>name+' '+n+'개').join(', ')+'가 빠져요.')
  return notices.join(' ')
}

// Slice the timeline for scene-only previews and shorten it after a deletion.
export function sliceLayers(p:Project,start:number,length:number) {
  return (p.layers??[]).flatMap(l=>{
    const at=Math.max(l.start,start), end=Math.min(layerEnd(l),start+length)
    if(end-at<1e-6) return []
    return [{...l,start:at-start,offset:sourceTime(l,at),length:end-at}]
  })
}

// Each span has one fixed set of active sources, shared by preview and export.
export function layerSpans(p:Project,index:number) {
  const base=sceneStart(p,index), length=p.scenes[index].length
  const clips=(p.layers??[]).filter(l=>l.start<base+length && layerEnd(l)>base)
  const cuts=clips.flatMap(l=>[l.start-base,layerEnd(l)-base])
    .filter(t=>t>1e-6 && t<length-1e-6).sort((a,b)=>a-b)
  const points=[0,...cuts.filter((t,i)=>!i || t-cuts[i-1]>1e-6),length]
  return points.slice(1).map((to,i)=>{
    const from=points[i], at=base+(from+to)/2
    const active=clips.filter(l=>l.start<=at && layerEnd(l)>at)
    active.sort((a,b)=>laneOf(a)-laneOf(b))
    const overlays=active.filter(l=>!isAudio(l)), sounds=active.filter(isAudio)
    return {from,to,overlays,sounds,overlay:overlays[0],sound:sounds[0]}
  })
}

export function locate(p:Project, seconds:number) {
  let index=0
  while (index < p.scenes.length-1 && !beforeTime(seconds,p.scenes[index].length)) {
    seconds-=p.scenes[index++].length
  }
  return {index,time:beforeTime(0,seconds)?seconds:0}
}
