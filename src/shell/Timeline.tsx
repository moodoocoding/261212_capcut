import {Fragment, useEffect, useLayoutEffect, useRef, useState, type RefObject} from 'react'
import {ArrowDown, ArrowLeft, ArrowRight, ArrowUp, Blend, ChevronLeft, ChevronRight, Check, CircleHelp, Mic, Music, LibraryBig, Layers, Play, Plus, Trash2, ZoomIn, ZoomOut} from 'lucide-react'
import {duration,voiceDuration,type Project,type Scene,type Notify,type Asset,type Layer} from '../types'
import {isAudio,placeLayer,sceneStart,sliceLayers} from '../layers'
import {readAsset,remainingSpace} from '../store'
import {Player, type FrameListener} from '../Player'
import {Dialog, message, type Help} from './common'
import {bounds, LayerDialog, seconds} from './LayerDialog'
import {CaptionActions, CaptionLane, type CaptionControls} from './CaptionLane'
import {Library} from './Library'
import './timeline.css'

type TrackKind='visual'|'audio'
type Track={kind:TrackKind;lane:1|2}
const trackName=({kind,lane}:Track)=>(kind==='audio'?'소리 ':'화면 ')+lane
const belongsTo=(l:Layer,row:Track)=>isAudio(l)===(row.kind==='audio') && (l.lane??1)===row.lane
const kinds:TrackKind[]=['visual','audio']


type TimelineProps = {
  project:Project; select:(index:number)=>void; move:(from:number,to:number)=>void;
  add:()=>void; remove:()=>void; transition:(index:number)=>void; help:Help; readOnly:boolean
  playing:boolean; pause:()=>void; notify:Notify; seek:(at:number)=>void
  head:RefObject<FrameListener|null>
  apply:(layers:Layer[],at:number)=>boolean
  captions?:CaptionControls
  addScene?:(s:Scene)=>boolean
  practice?:(audio:boolean)=>Promise<Asset>
}

export function Timeline({project,select,move,add,remove,transition,help,readOnly,
  head,seek,apply,playing,pause,notify,practice,captions,addScene}:TimelineProps) {
  const {index,scenes,layers=[]}=project
  const total=duration(project), elapsed=sceneStart(project,index)+project.time
  const strip=useRef<HTMLDivElement>(null)
  const grid=useRef<HTMLDivElement>(null)
  const labels=useRef<HTMLElement>(null)
  const requestedLane=useRef<1|2>(undefined)
  const [extra,setExtra]=useState<TrackKind[]>([])
  const [manage,setManage]=useState(false)
  const [deleting,setDeleting]=useState<Track>()
  const [library,setLibrary]=useState<{initial?:TrackKind|'scene';lane?:1|2}>()
  const [reveal,setReveal]=useState<Track>()
  const [above,setAbove]=useState(0)
  const [below,setBelow]=useState(0)
  const shown=(kind:TrackKind)=>extra.includes(kind)||layers.some(l=>belongsTo(l,{kind,lane:2}))
  const rows:Track[]=[]
  if(shown('visual')) rows.push({kind:'visual',lane:2})
  rows.push({kind:'visual',lane:1},{kind:'audio',lane:1})
  if(shown('audio')) rows.push({kind:'audio',lane:2})
  const cursor=useRef<HTMLDivElement>(null)
  const video=useRef<HTMLInputElement>(null)
  const audio=useRef<HTMLInputElement>(null)
  const drag=useRef<{from:number; x:number; y:number}|undefined>(undefined)
  const [over,setOver]=useState<number>()
  const suppressClick=useRef(false)
  const [zoom,setZoom]=useState(1)
  const [viewport,setViewport]=useState(640)
  const [editing,setEditing]=useState<Layer>()
  const [loading,setLoading]=useState(false)
  const place=(at:number)=>100*at/total+'%'
  const baseWidth=Math.max(viewport,total*18)
  const width=Math.ceil(baseWidth*zoom)
  const zoomTo=(minScale:number)=>setZoom(z=>Math.max(z,minScale*total/baseWidth))
  const scroll=(direction:number)=>strip.current?.scrollBy({left:direction*viewport*.65,behavior:'smooth'})
  const scale=width/total
  const step=[.1,.2,.5,1,2,5,10,15,30,60].find(v=>v*scale>=62)??60
  function checkScroll() {
    const el=strip.current!
    const bottom=el.scrollHeight-el.scrollTop-el.clientHeight
    // Only the extra tracks scroll behind the pinned ruler, captions and scenes.
    const [first,second]=el.querySelectorAll<HTMLElement>('[data-track]')
    const pitch=second.offsetTop-first.offsetTop
    const count=(distance:number)=>distance>1 && pitch>0 ? Math.ceil((distance-1)/pitch) : 0
    setAbove(count(el.scrollTop))
    setBelow(count(bottom))
  }
  function jump(row:Track,count:number) {
    if(!count) return null
    const down=row.kind==='audio'
    const direction=(down?'아래 ':'위 ')+count+'줄'
    return <button className="vr-jump" data-help="show-track" data-kind={row.kind}
      aria-label={trackName(row)+' 보기'} aria-description={direction+'이 가려져 있어요.'} onClick={()=>setReveal(row)}>
      {down?<ArrowDown size={19}/>:<ArrowUp size={19}/>}
      <span><small>{direction}</small>{trackName(row)} 보기</span>
    </button>
  }
  useLayoutEffect(()=>{
    const root=strip.current!
    if(reveal) {
      root.scrollTop=reveal.kind==='visual'?0:root.scrollHeight
      setReveal(undefined)
    }
    checkScroll()
    const observer=new ResizeObserver(checkScroll)
    observer.observe(root)
    return ()=>observer.disconnect()
  },[reveal,shown('visual'),shown('audio')])
  const alive=useRef(true)
  useEffect(()=>{
    alive.current=true
    const observer=new ResizeObserver(()=>setViewport(strip.current!.clientWidth-labels.current!.offsetWidth))
    observer.observe(strip.current!)
    observer.observe(labels.current!)
    return ()=>{alive.current=false;observer.disconnect()}
  },[])
  const playbackOrigin=useRef<number>(undefined)
  const pausedAt=playing?undefined:elapsed
  useLayoutEffect(()=>{
    const root=strip.current!
    const marker=cursor.current!
    const end=width-3
    let motion:Animation|undefined
    const paint:FrameListener=(at,origin)=>{
      playbackOrigin.current=origin
      const left=Math.min(width,Math.max(0,at*scale))
      const scroll=root.scrollLeft
      if (left>scroll+viewport-4) root.scrollLeft=left-viewport*.35
      else if (left<scroll) root.scrollLeft=left-viewport*.25
      if (origin===undefined) {
        motion?.cancel()
        motion=undefined
        marker.style.transform='translateX('+Math.min(end,left)+'px)'
      } else if (!motion) {
        // The document timeline shares performance.now()'s time origin.
        // Follow the player's clock even while a new clip is decoding.
        motion=marker.animate([{transform:'translateX(0px)'},{transform:'translateX('+end+'px)'}],
          {duration:1000*end/scale,fill:'both'})
        motion.startTime=origin
      }
    }
    head.current=paint
    const origin=playbackOrigin.current
    if (pausedAt!==undefined) paint(pausedAt)
    else if (origin!==undefined) paint((performance.now()-origin)/1000,origin)
    return ()=>{motion?.cancel();head.current=null}
  },[width,scale,pausedAt,head,viewport])
  function stop() {
    drag.current=undefined
    setOver(undefined)
  }
  function selectFrame(i:number) {
    select(i)
    const pixels=scenes[i].length*scale
    if (pixels<48) setZoom(Math.min(8,zoom*2**Math.ceil(Math.log2(48/pixels))))
  }
  function scrub(x:number) {
    const at=(x-grid.current!.getBoundingClientRect().left)/scale
    seek(Math.max(0,Math.min(total,Math.round(at*100)/100)))
  }
  function addLayer(layer:Layer) {
    const row:Track={kind:isAudio(layer)?'audio':'visual',lane:layer.lane??1}
    if(!apply([...layers,layer],layer.start)) return false
    setReveal(row)
    notify(trackName(row)+'에 넣었어요. 색깔 막대를 누르면 고칠 수 있어요.')
    return true
  }
  function dropRow(row:Track) {
    const remaining=layers.filter(l=>!belongsTo(l,row))
    if(remaining.length!==layers.length && !apply(remaining,elapsed)) return
    setExtra(extra.filter(kind=>kind!==row.kind))
    setDeleting(undefined)
    setManage(false)
  }
  function browse(initial?:TrackKind|'scene',lane?:1|2) {
    pause()
    setLibrary({initial,lane})
  }
  async function insert(sound:boolean,file?:File) {
    setLoading(true)
    try {
      if(file && !await remainingSpace(file.size)) throw Error('이 기기의 저장 공간을 확인해요.')
      const media=file?await readAsset(file):await practice!(sound)
      if(!alive.current) return
      if(sound!==(media.kind==='audio')) throw Error(sound?'소리 파일을 골라요.':'영상이나 사진을 골라요.')
      const start=elapsed>=total-.001?0:elapsed
      addLayer(placeLayer(project,media,start,{lane:requestedLane.current}))
    } catch(err) {if(alive.current) notify(message(err))}
    finally {if(alive.current) setLoading(false)}
  }
  function choose({kind,lane}:Track) {
    const sound=kind==='audio'
    requestedLane.current=shown(kind)?lane:undefined
    pause()
    if(practice) void insert(sound)
    else (sound?audio:video).current?.click()
  }
  return <section className="vr-strip" data-rows={rows.length} data-help="timeline" aria-label="타임라인">
    <div className="vr-row vr-between vr-strip-top">
      <div className="vr-row">
        <h2>타임라인</h2>
        <button aria-label="타임라인 따라 하기" onClick={()=>help('timeline')}><CircleHelp size={20}/></button>
        <span>{index+1} / {scenes.length} 장면</span>
      </div>
      <div className="vr-row vr-zoom">
        {width>viewport+1 && <button aria-label="앞 시간 보기" onClick={()=>scroll(-1)}><ChevronLeft size={20}/></button>}
        <button aria-label="타임라인 축소" disabled={zoom===1} onClick={()=>setZoom(Math.max(1,zoom/2))}><ZoomOut size={19}/></button>
        <button aria-label="타임라인 확대" disabled={zoom>=8} onClick={()=>setZoom(zoom*2)}><ZoomIn size={19}/></button>
        {width>viewport+1 && <button aria-label="뒤 시간 보기" onClick={()=>scroll(1)}><ChevronRight size={20}/></button>}
      </div>
      <div className="vr-row vr-additions">
        {jump(rows[0],above)}
        {jump(rows[rows.length-1],below)}
        {!readOnly && <>
          <button className="tint" data-help="library" onClick={()=>browse()}><LibraryBig size={19}/>기본 자료함</button>
          <button className="primary" data-help="add-lane" onClick={()=>{pause();setManage(true)}}><Plus size={19}/>줄 추가</button>
        </>}
      </div>
      <div className="vr-row vr-reorder">
        {index+1<scenes.length && <button data-help="transition" className="vr-transition" title="다음 장면과 전환"
          aria-label={index+1+'번과 '+(index+2)+'번 사이 전환'} aria-pressed={scenes[index].fade} onClick={()=>transition(index)}>
          <Blend size={18}/>전환
        </button>}
        {!readOnly && <>
          <button data-help="prev" disabled={!index} onClick={()=>move(index,index-1)}><ArrowLeft size={18}/>앞으로</button>
          <button data-help="next" disabled={index===scenes.length-1} onClick={()=>move(index,index+1)}><ArrowRight size={18}/>뒤로</button>
          <button data-help="remove" disabled={scenes.length===1} onClick={remove}><Trash2 size={18}/>빼기</button>
        </>}
      </div>
    </div>
    <div className="vr-track-scroll" ref={strip} onScroll={checkScroll}>
      <div className="vr-grid" style={{gridTemplateColumns:'var(--labels) '+width+'px'}}>
        <strong className="vr-label vr-now" ref={labels}>{seconds(elapsed)}</strong>
        <div ref={grid} className="vr-ruler" data-help="ruler" role="slider" tabIndex={0} aria-label="타임라인 재생 위치"
            aria-valuemin={0} aria-valuemax={total} aria-valuenow={elapsed} aria-valuetext={seconds(elapsed)}
            style={{backgroundSize:(step*scale/5)+'px 6px'}}
            onKeyDown={e=>{
              const at=({ArrowRight:elapsed+.1,ArrowLeft:elapsed-.1,Home:0,End:total} as Record<string,number>)[e.key]
              if(at!=null){e.preventDefault();seek(Math.max(0,Math.min(total,at)))}
            }}
            onPointerDown={e=>{if(e.button===0 && e.isPrimary){e.currentTarget.setPointerCapture(e.pointerId);scrub(e.clientX)}}}
            onPointerMove={e=>{if(e.currentTarget.hasPointerCapture(e.pointerId))scrub(e.clientX)}}>
            {Array.from({length:Math.ceil(total/step)},(_,i)=>
              <span key={i} style={{left:place(i*step)}}>{seconds(i*step)}</span>)}
          </div>
        <div className="vr-label vr-caption-label"><CaptionActions project={project} captions={captions} readOnly={readOnly} pause={pause}/></div>
        <div className="vr-caption-box"><CaptionLane project={project} viewport={viewport} captions={captions} readOnly={readOnly} scale={scale} pause={pause} zoomTo={zoomTo}/></div>
        <div className="vr-label vr-scene-label">
          <button data-help="add" disabled={readOnly} aria-label={'장면 추가 · 지금 보는 '+(index+1)+'번 뒤'} onClick={add}>
            <span>장면 추가<small>{index+1}번 뒤에</small></span>
          </button>
          <button data-help="scene-library" disabled={readOnly||!addScene} aria-label="장면 기본 자료함" onClick={()=>browse('scene')}>기본 자료</button>
        </div>
        <div className="vr-story">
            {scenes.map((s,i)=>
              <button key={s.id} className={'vr-frame'+(over===i?' vr-target':'')} data-index={i} data-help="scene"
                aria-label={`${i+1}번 장면, ${s.news?.title || s.label || (s.media?.kind==='video'?'영상':'사진')}, ${+s.length.toFixed(1)}초`}
                aria-pressed={i===index}
                onClick={e=>{if (!suppressClick.current || !e.detail) selectFrame(i)}}
                onPointerDown={e=>{
                  suppressClick.current=false
                  if (readOnly || e.button!==0 || !e.isPrimary) return
                  e.currentTarget.setPointerCapture(e.pointerId)
                  drag.current={from:i,x:e.clientX,y:e.clientY}
                }}
                onPointerMove={e=>{
                  const d=drag.current
                  if (!d || Math.hypot(d.x-e.clientX,d.y-e.clientY)<10) return
                  suppressClick.current=true
                  const target=document.elementFromPoint(e.clientX,e.clientY)?.closest<HTMLElement>('[data-index]')
                  setOver(target?Number(target.dataset.index):undefined)
                }}
                onPointerUp={()=>{
                  if (drag.current && over!==undefined && i!==over) move(i,over)
                  stop()
                }}
                onPointerCancel={stop}
                style={{width:place(s.length),backgroundColor:s.background}}>
                {s.media?.thumb || s.news?.side?.thumb ? <img alt="" draggable={false} src={s.media?.thumb || s.news?.side?.thumb}/> :
                  <span>{s.news?.title || s.label || '글 화면'}</span>}
                <b>{i+1}</b><em>{seconds(s.length)}</em>
                {s.voice && <i style={{width:100*voiceDuration(s)/s.length+'%'}}><Mic size={13}/>내 목소리</i>}
              </button>
            )}
          </div>
        {rows.map(row=>{
          const {kind,lane}=row
          const sound=kind==='audio'
          const clips=layers.filter(l=>belongsTo(l,row))
          const title=trackName(row)
          const action=sound?'소리 넣기':'화면 겹치기'
          return <Fragment key={title}>
            <div className={'vr-label '+(sound?'vr-audio-label':'vr-visual-label')} data-track={title}>
              <strong>{shown(kind)?title:action}</strong>
              <button data-help={(sound?'add-audio':'add-overlay')+(lane===2?'-2':'')} disabled={readOnly||loading}
                aria-label={title+' · '+(sound?action:'화면 겹치기, 영상 겹치기')+' · 내 파일'} onClick={()=>choose(row)}>
                내 파일
              </button>
              <button data-help={(sound?'audio-library':'overlay-library')+(lane===2?'-2':'')}
                disabled={readOnly||loading} aria-label={title+' 기본 자료함'} title={title+' 기본 자료함'}
                onClick={()=>browse(kind,lane)}>기본 자료</button>
            </div>
            <div className={'vr-lane '+(sound?'vr-music':'vr-pip')} role="group" aria-label={title}>
              {!clips.length && <span>{loading?'자료를 읽고 있어요…':sound?'음악이나 효과음을 넣어요':'다른 영상이나 사진을 위에 띄워요'}</span>}
              {clips.map(l=><LayerBlock key={l.id} layer={l} project={project} scale={scale} readOnly={readOnly}
                pause={pause} edit={()=>{pause();setEditing(l)}} apply={apply}/>)}
            </div>
          </Fragment>
        })}
        <div className="vr-head" data-help="playhead" ref={cursor}/>
      </div>
    </div>
    {library && <Library help={practice?undefined:help} project={project} {...library} addScene={addScene??(()=>false)} addLayer={addLayer} close={()=>setLibrary(undefined)}/>}
    {manage && <Dialog title="줄 추가" close={()=>setManage(false)}>
      <p>같은 시간에 두 가지를 넣고 싶을 때 줄을 더해요. 작품 길이는 그대로예요.</p>
      <div className="vr-choices">
        {kinds.map(kind=>{
          const row:Track={kind,lane:2}
          const name=kind==='audio'?'소리':'화면'
          return <div className="vr-row vr-track-choice" key={kind}>
            <button className="tint" onClick={()=>{
            if(!shown(kind)) setExtra([...extra,kind])
            setReveal(row)
            setManage(false)
          }}>
            {kind==='audio'?<Music size={19}/>:<Layers size={19}/>}
            {shown(kind)?name+' 2 보기':name+' 줄 추가'}
            </button>
            {shown(kind) && <button className="outline" aria-label={name+' 2 삭제'} onClick={()=>{
              if(!layers.some(l=>belongsTo(l,row))) return dropRow(row)
              setManage(false)
              setDeleting(row)
            }}><Trash2 size={18}/>줄 삭제</button>}
          </div>
        })}
      </div>
      <p className="vr-note">넣을 줄에서 ‘내 파일’이나 ‘기본 자료’를 눌러요.</p>
    </Dialog>}
    {deleting && <Dialog title={trackName(deleting)+' 줄을 지울까요?'} close={()=>setDeleting(undefined)}>
      <p>이 줄에 있는 자료 {layers.filter(l=>belongsTo(l,deleting)).length}개도 함께 지워져요. 되돌리기로 복구할 수 있어요.</p>
      <div className="vr-actions">
        <button className="outline" onClick={()=>setDeleting(undefined)}>취소</button>
        <button className="danger" onClick={()=>dropRow(deleting)}>함께 삭제</button>
      </div>
    </Dialog>}
    {!practice && <>{[false,true].map(sound=>
      <input hidden key={String(sound)} ref={sound?audio:video} type="file"
        accept={sound?'audio/*,.wav,.mp3,.m4a,.ogg,.opus,.webm':'video/*,image/jpeg,image/png,image/webp'}
        onChange={e=>{const file=e.target.files?.[0];e.target.value='';if(file)void insert(sound,file)}}/>)}</>}
    {loading && !practice && <Dialog title="자료를 읽고 있어요"><progress aria-label="읽는 중"/></Dialog>}
    {editing && <LayerDialog project={project} layer={editing} apply={apply} close={()=>setEditing(undefined)}/>}
  </section>
}

function LayerBlock({project,layer,scale,pause,readOnly,edit,apply}:Pick<TimelineProps,'project'|'pause'|'readOnly'|'apply'> & {
  layer:Layer;scale:number;edit:()=>void
}) {
  const drag=useRef<{x:number;start?:number}>(null)
  const prevent=useRef(false)
  const sound=isAudio(layer)
  const title=layer.name||(sound?'추가 소리':layer.media.kind==='image'?'겹친 사진':'겹친 영상')
  const [at,setAt]=useState<number>()
  const start=at??layer.start
  return <button data-help={sound?'audio-clip':'overlay-clip'} disabled={readOnly}
    style={{left:start*scale,width:layer.length*scale}}
    aria-label={title+' '+seconds(start)+'부터 '+seconds(layer.length)+(layer.follow?' 장면과 함께 이동':'')+' 편집'}
    onPointerDown={e=>{
      if(!e.isPrimary || e.button!==0) return
      pause()
      prevent.current=false
      e.currentTarget.setPointerCapture(e.pointerId)
      drag.current={x:e.clientX}
    }}
    onPointerMove={e=>{
      const d=drag.current
      if(!d || (!prevent.current && Math.abs(e.clientX-d.x)<6)) return
      prevent.current=true
      const {min,end}=bounds(project,layer)
      const target=layer.start+(e.clientX-d.x)/scale
      d.start=Math.max(min,Math.min(end-layer.length,Math.round(target*10)/10))
      setAt(d.start)
    }}
    onPointerUp={()=>{
      const value=drag.current?.start
      if(value!=null && value!==layer.start) apply(project.layers!.map(l=>l===layer?{...l,start:value}:l),value)
      drag.current=null
      setAt(undefined)
    }}
    onPointerCancel={()=>{drag.current=null;setAt(undefined)}}
    onClick={e=>{if(!prevent.current || !e.detail) edit()}}>
    {sound?<Music size={17}/>:!layer.sticker && <img alt="" draggable={false} src={layer.media.thumb}/>}
    <span>{at!=null?seconds(at):layer.name||(layer.length*scale<136?'':title+' · ')+seconds(layer.length)}</span>
  </button>
}

export function Transition({project:p, index, apply, close, notify, help, readOnly}:
  {project:Project; index:number; apply:(fade:boolean)=>void; close:()=>void; notify:Notify; help:Help; readOnly:boolean}) {
  const first=p.scenes[index], second=p.scenes[index+1]
  const [fade,setFade]=useState(first.fade)
  const [error,setError]=useState('')
  const [playing,setPlaying]=useState(false)
  const preview={...p,layers:sliceLayers(p,sceneStart(p,index),first.length+second.length),scenes:[{...first,fade},{...second,fade:false}],index:0,time:Math.max(0,first.length-1)}
  return <Dialog title="화면 전환" close={close} guide={()=>help('transition')}>
    <div className="screen"><Player project={preview} playing={playing} notify={setError}
      onEnd={()=>setPlaying(false)} onTime={(i,t)=>{if(i===1 && t>=1) setPlaying(false)}}/></div>
    {error && <p className="vr-error">{error}</p>}
    <p>{index+1}번과 {index+2}번 장면 사이에서 화면이 바뀌는 방법을 골라요.</p>
    <div className="vr-actions">
      {[false,true].map(v=><button key={String(v)} aria-pressed={v===fade} className={fade===v?'tint':'outline'} disabled={readOnly}
        onClick={()=>{setPlaying(false);setFade(v)}}>{v===fade&&<Check size={17}/>}{v?'천천히 바꾸기':'바로 잇기'}</button>)}
    </div>
    <div className="vr-actions">
      <button className="outline" onClick={()=>setPlaying(!playing)}><Play size={18}/>{playing?'멈춤':'미리 보기'}</button>
      {!readOnly && <button className="primary" onClick={()=>{apply(fade); notify('화면 전환을 적용했어요.')}}>적용</button>}
    </div>
  </Dialog>
}
