import { useEffect, useRef, useState } from 'react'
import { ArrowDown, Camera, Captions, CloudSun, Images, MonitorPlay, School, Tv, Video } from 'lucide-react'
import { trimScene } from './edit'
import { maxDuration, newCaption, type NewsField, type Asset, type Controls, type News } from './types'
import { readAsset, remainingSpace } from './store'
import { newsScene, studios } from './newsRender'
import './news.css'
import { StudioCamera } from './StudioCamera'

type Props = Controls & { maxLength?:number; practice?:{file:Asset;camera:Asset} }
type Slot = 'main'|'side'
const icons = { blue:Tv, school:School, weather:CloudSun }
const desks = { light:'밝은 책상', dark:'짙은 책상', none:'숨기기' }
const fields = {
  title:['뉴스 제목',32], role:['역할 이름표',14], logo:['방송 로고',14],
  place:['현장 위치',16], source:['자료 출처',24], date:['자료 날짜',16]
} as const

export function NewsPanel(props:Props){
  if(!props.scene.news) return <button className="primary" onClick={()=>{
    const scene=props.scene
    props.update({...scene,news:{...newsScene('blue').news!,to:scene.length}})
  }}>뉴스 꾸러미 적용</button>
  return <NewsControls key={props.scene.id} {...props}/>
}

function NewsControls({scene, update, time, pause, notify, help, practice, maxLength=maxDuration}:Props){
  const n=scene.news!
  const change=(settings:Partial<News>)=>update({...scene,news:{...n,...settings}})
  const file=useRef<HTMLInputElement>(null)
  const title=useRef<HTMLInputElement>(null)
  const slot=useRef<Slot>('main')
  const [busy,setBusy]=useState(false)
  const [error,setError]=useState('')
  const active=useRef(true)
  const currentScene=useRef(scene)
  currentScene.current=scene
  useEffect(()=>{active.current=true;return ()=>{active.current=false}},[])
  const [camera,setCamera]=useState(false)
  const [item,setItem]=useState<NewsField|'all'>('all')
  const range=item==='all'?n:n.times?.[item]??n
  function interval(from:number,to:number){
    if(item==='all') change({from,to,times:undefined})
    else change({times:{...n.times,[item]:{from,to}}})
  }

  function insert(asset:Asset, settings?:News) {
    if(asset.kind==='audio') throw Error('사진이나 영상을 골라요.')
    if(slot.current==='side' && !settings) {
      change({side:asset,fullscreen:false})
      return
    }
    const length=asset.kind==='video'?asset.duration:scene.length
    if(length>maxLength) throw Error('작품이 3분을 넘어요. 더 짧은 영상을 골라요.')
    if(length<.5) throw Error('0.5초 이상의 영상을 골라요.')
    const old=length<scene.length ? trimScene(scene,0,length) : scene
    const next=old.news!
    const adapt=({from,to}:{from:number;to:number})=>({
      from,to:to===scene.length && from<to ? length:to
    })
    const times=next.times && Object.fromEntries(Object.entries(next.times).map(([key,value])=>[key,adapt(value)]))
    return update({...old,media:asset,length,offset:0,news:{
      ...next,...adapt(next),times,height:settings?.height??next.height,capture:!!settings,fullscreen:!!settings
    }},settings?()=>setCamera(false):undefined)
  }
  async function load(source:File|Asset){
    setBusy(true)
    setError('')
    try{
      if(source instanceof File && !await remainingSpace(source.size)) throw Error('저장 공간이 부족해요. 더 작은 자료를 골라요.')
      const asset=source instanceof File?await readAsset(source):source
      if(!active.current) return
      if(currentScene.current!==scene) throw Error('장면이 바뀌었어요. 자료를 다시 골라요.')
      insert(asset)
    }catch(err){
      if(active.current) setError(err instanceof Error && /[가-힣]/.test(err.message)?err.message:'열 수 없는 자료예요. 다른 사진이나 영상을 골라요.')
    }finally{ if(active.current) setBusy(false) }
  }
  function pick(target:Slot){
    pause()
    slot.current=target
    if(practice) void load(practice.file)
    else file.current?.click()
  }
  function field(key:keyof typeof fields){
    const [label,maxLength]=fields[key]
    return <label>{label}
      <input ref={key==='title'?title:undefined} value={n[key]} data-help={'news-'+key} maxLength={maxLength} onFocus={pause}
        placeholder={key==='date'?'예) 2026. 12. 12.':'비워 두면 숨겨요.'}
        onChange={e=>change({[key]:e.target.value})}/>
    </label>
  }
  function send(text:string){
    if(time>=scene.length) return notify('재생 위치를 장면 끝보다 앞으로 옮겨요.')
    if(text.length>72) return notify('한 줄을 72자 안으로 나눠요.')
    const caption=newCaption(text,Math.min(time+3,scene.length),time)
    if(update({...scene,captions:[...scene.captions,caption]})===false) return
    notify('이 문장을 자막으로 보냈어요. 자막 도구에서 시간을 바꿀 수 있어요.')
  }
  const canShoot=practice || (typeof navigator.mediaDevices?.getUserMedia==='function'
    && typeof MediaRecorder!=='undefined' && typeof HTMLCanvasElement.prototype.captureStream==='function')
  return <div className="nw-panel">
    {camera && <StudioCamera news={n} practice={practice?.camera} close={()=>setCamera(false)} maxLength={maxLength}
      accept={insert} importFile={()=>{setCamera(false); pick("main")}}/>}
    <input ref={file} type="file" accept="image/*,video/*" hidden onChange={e=>{
      const source=e.target.files?.[0]
      if(source) void load(source)
      e.target.value=''
    }}/>
    <div className="nw-row">
      <button className="primary" disabled={busy} data-help="news-main" onClick={()=>pick('main')}><Video/>내 영상 넣기</button>
      {!n.capture && <button className="outline" disabled={busy} data-help="news-side" onClick={()=>pick('side')}><Images/>옆 자료 넣기</button>}
    </div>
    {busy && <p role="status">자료를 여는 중이에요.</p>}
    {error && <p role="alert">{error}</p>}
    <div className="nw-capture">
      {canShoot?<button className="tint" disabled={busy} data-help="news-camera"
        onClick={()=>{pause();setCamera(true)}}><Camera/>스튜디오에서 찍기{!practice && <span className="nw-trial">시험 기능</span>}</button>:
        <p>이 기기에서는 촬영이 어려워요. ‘내 영상 넣기’로 사진이나 영상을 골라요.</p>}
      <button className="outline nw-title-link" onClick={()=>{
        title.current?.scrollIntoView({block:'start'})
        title.current?.focus({preventScroll:true})
      }}>제목·이름표<ArrowDown/></button>
    </div>
    <p>사진도 넣을 수 있어요. 짧은 영상을 넣으면 장면과 자막이 잘려요. 옆 자료는 소리가 안 나요.</p>
    {field('title')}
    {field('role')}
    {n.capture?<p>촬영한 배경과 책상은 다시 찍어야 바꿀 수 있어요. 제목과 역할은 여기서 고쳐요.</p>:<>
      <div><strong>스튜디오</strong>
        <div className="nw-row">
          {(Object.keys(icons) as News['studio'][]).map(studio=>{
            const Icon=icons[studio]
            return <button className="outline" key={studio} aria-pressed={!n.fullscreen && studio===n.studio}
              onClick={()=>change({studio,fullscreen:false})}><Icon/>{studios[studio].name}</button>
          })}
        </div>
      </div>
      {scene.media && <button className="outline" aria-pressed={n.fullscreen} onClick={()=>change({fullscreen:!n.fullscreen})}>
        <MonitorPlay/>내 영상 전체 화면
      </button>}
    </>}
    {n.side && !n.capture && <div className="nw-row">
      <img src={n.side.thumb} alt="옆 자료"/>
      <button className="outline" onClick={()=>change({right:!n.right,fullscreen:false})}>{n.right?'왼쪽':'오른쪽'}으로</button>
      <button className="outline" onClick={()=>change({side:undefined})}>옆 자료 빼기</button>
    </div>}
    {!n.capture && <details>
      <summary data-help="news-desk">책상</summary>
      <div className="nw-row">{(Object.keys(desks) as News['desk'][]).map(desk=>
        <button key={desk} className="outline" aria-pressed={desk===n.desk}
          onClick={()=>change({desk,fullscreen:false})}>{desks[desk]}</button>
      )}</div>
      {n.desk!=='none' && <label>책상 높이<input type="range" min={0} max={100} value={Math.round(n.height*100)}
        onChange={e=>change({height:e.target.valueAsNumber/100,fullscreen:false})}/></label>}
    </details>}
    <details>
      <summary data-help="news-details">로고·장소·출처·날짜</summary>
      {field('logo')}{field('place')}{field('source')}{field('date')}
    </details>
    <details>
      <summary>뉴스 글자 표시 시간</summary>
      <label>시간을 정할 글자
        <select value={item} onChange={e=>setItem(e.target.value as NewsField|'all')}>
          <option value="all">전체 글자</option>
          {Object.entries(fields).map(([key,[name]])=><option key={key} value={key}>{name}</option>)}
        </select>
      </label>
      {item==='all' && <p>전체 시간을 바꾸면 글자마다 정한 시간도 함께 바뀌어요.</p>}
      <label>시작 {range.from.toFixed(1)}초<input type="range" min={0} max={scene.length} step={0.1} value={range.from}
        onChange={e=>interval(Math.min(e.target.valueAsNumber,range.to),range.to)}/></label>
      <label>끝 {range.to.toFixed(1)}초<input type="range" min={0} max={scene.length} step={0.1} value={range.to}
        onChange={e=>interval(range.from,Math.max(e.target.valueAsNumber,range.from))}/></label>
      <button className="tint" onClick={()=>interval(0,scene.length)}>장면 내내 보이기</button>
    </details>
    <details>
      <summary data-help="news-notes">취재 수첩</summary>
      <label>사실·의견·질문·근거
        <textarea placeholder="한 줄에 한 문장씩 써요." rows={4} maxLength={2000} value={n.note} onFocus={pause} onChange={e=>change({note:e.target.value})}/>
      </label>
      <p>자막으로 보낸 문장만 영상에 나와요.</p>
      {n.note.split('\n').map((s,i)=>s.trim() && <div key={i} className="nw-line">{s}
        <button className="tint" onClick={()=>send(s.trim())}><Captions/>자막으로 보내기</button>
      </div>)}
    </details>
    {!practice && <button className="outline" onClick={()=>help('camera')}>촬영 따라 하기</button>}
  </div>
}
