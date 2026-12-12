import {locate, sliceLayers, sceneStart, shorteningNotice} from '../layers'
import {useMemo, useEffect, useRef, useState} from 'react'
import {BookOpen, Captions, CheckCircle2, Download, House, Images, Maximize, Pause, Pencil, Play, Redo2, RotateCcw, Scissors, Tv, Undo2, Volume2} from 'lucide-react'
import type {Active} from '../App'
import {duration, limit, maxDuration, newScene, type Caption, type Notify, type Project, type Scene} from '../types'
import {Player, type FrameListener} from '../Player'
import {Tools, addCaption} from '../Tools'
import {NewsPanel} from '../NewsPanel'
import {cutError, cutImpact, splitScene, trimScene, type CutRange} from '../edit'
import {Session} from './session'
import {useSave} from './useSave'
import {PickScenes, Studios, type Pick} from './Pickers'
import {Timeline, Transition} from './Timeline'
import {Rename, Finish, Exporter} from './SaveDialogs'
import {clock, Dialog, message, type Help} from './common'
import {seconds} from './LayerDialog'
import './editor.css'

const tabs = [
  ['cut','자르기',Scissors], ['news','뉴스 꾸미기',Tv], ['captions','자막',Captions],
  ['sound','소리',Volume2], ['media','자료',Images]
] as const
type Tab = (typeof tabs)[number][0]
type Mode = 'add'|'replace'|'studio'|'decorate'|'rename'|'finish'|'savedCut'|'export'|'transition'
type Confirmation = {title:string; detail:string; label:string; accept:()=>void}
type Props = {active:Active; home:()=>void; notify:Notify; help:Help}

function startTab(s:Scene):Tab {
  return s.news?'news':s.media?'cut':'media'
}

export function Editor({active,home,notify,help:showGuide}:Props) {
  const readOnly = !active.release
  const [work]=useState(()=>new Session(active.project))
  const [p,render]=useState(work.project)
  const {index,time,scenes}=p
  const scene=scenes[index]
  const [tab,setTab]=useState<Tab>(active.example && !scene.news?'captions':startTab(scene))
  const current=tab==='news' && !scene.news?'cut':tab
  // Scrubbing changes the common add button. The Tools action keeps the
  // last scene the student explicitly selected, even after a reorder.
  const [pinned,setPinned]=useState<string>()
  const after=scenes.findIndex(s=>s.id===pinned)
  const target=after<0?index:after
  const insertAt=useRef(index)
  const [failures,setFailures]=useState(active.failures)
  const [mode,setMode]=useState<Mode|undefined>(active.failures?.length?'add':undefined)
  const [confirmation,confirm]=useState<Confirmation>()
  const [cut,setCut]=useState<(CutRange & {sceneId:string})>()
  const draft=cut?.sceneId===scene.id?cut:undefined
  const [captionDraft,previewCaption]=useState<Project>()
  const [captionRequest,requestCaption]=useState<{sceneId:string;id:string;focus?:boolean}>()
  const request=captionRequest?.sceneId===scene.id?captionRequest:undefined
  const captionTarget=scene.captions.find(c=>c.id===request?.id)
    ?? scene.captions.find(c=>c.from<=time && time<c.to) ?? scene.captions[0]
  const [boundary,setBoundary]=useState(0)
  const [playing,setPlaying]=useState(false)
  const [wide,setWide]=useState(false)
  const [run,restart]=useState(0)
  const until=useRef<{index:number;time:number}|null>(null)
  const panel=useRef<HTMLDivElement>(null)
  const wideClose=useRef<HTMLButtonElement>(null)
  const {saved,error,flush,schedule}=useSave(active.project,active.fresh,readOnly)
  const lastFrame=useRef<number|null>(null)
  const head=useRef<FrameListener>(null)
  const layers=useMemo(()=>sliceLayers(p,sceneStart(p,index),scene.length),[p.layers,scenes,index])
  const total=duration(p)
  const elapsed=scenes.slice(0,index).reduce((sum,s)=>sum+s.length,0)+time
  const maxLength=maxDuration-total+scene.length
  function pause() {
    until.current=null
    setPlaying(false)
    if (playing) {
      if(lastFrame.current!==null) {
        const at=locate(work.project,lastFrame.current)
        work.go(at.index,at.time)
        render(work.project)
      }
      lastFrame.current=null
      schedule(work.project)
    }
  }
  function go(i:number,t=0) {
    pause()
    work.go(i,t)
    render(work.project)
    schedule(work.project)
  }
  function openCaption(i:number,c:Caption,focus=false) {
    if (!focus && matchMedia('(orientation:portrait) and (min-width:720px)').matches) window.scrollTo({top:0})
    go(i,c.from)
    requestCaption({sceneId:scenes[i].id,id:c.id,focus})
    setTab('captions')
  }
  function insertCaption() {
    pause()
    const {index:i,time,scenes}=work.project
    const target=scenes[i]
    const c=addCaption(target,time,notify)
    if (!c) return
    if (!target.captions.includes(c) && !change(()=>work.update({
      ...target,captions:[...target.captions,c].sort((a,b)=>a.from-b.from)
    }))) return
    openCaption(i,c,true)
  }
  function showCaption(c?:Caption,at?:number) {
    previewCaption(c ? {...p,time:at??p.time,scenes:scenes.map((s,i)=>i!==index?s:{
      ...s,captions:s.captions.map(item=>item.id===c.id?c:item)
    })}:undefined)
  }
  function editCaption(i:number,c:Caption,at:number) {
    const target=scenes[i]
    if (change(()=>{
      work.go(i,at)
      work.update({...target,captions:target.captions.map(item=>item.id===c.id?c:item).sort((a,b)=>a.from-b.from)})
    })) {
      requestCaption({sceneId:target.id,id:c.id})
      setTab('captions')
    }
  }
  function play(range?:{from:number;to:number}) {
    lastFrame.current=null
    if (range) {
      work.go(index,range.from)
      until.current={index,time:range.to}
      if (playing) restart(n=>n+1)
    } else {
      if (elapsed>=total-.001) work.go(0)
      until.current=null
    }
    render(work.project)
    setPlaying(true)
  }
  function onTime(i:number,t:number) {
    const end=until.current
    if (end && (i>end.index || t>=end.time)) {
      go(end.index,end.time)
      return
    }
    work.go(i,t)
    render(work.project)
  }
  function close() {
    setMode(undefined)
    setFailures([])
  }
  function show(next:Mode) {
    pause()
    if (cut && (next==='export'||next==='finish')) return applyCut(next)
    setMode(next)
  }
  function returnToCut() {
    if (!cut) return
    go(scenes.findIndex(s=>s.id===cut.sceneId),cut.from)
    setTab('cut')
    notify('먼저 남길 구간을 적용하거나 취소해요.')
  }
  function applyCut(target?:'finish'|'export') {
    if (!cut) return
    const i=scenes.findIndex(s=>s.id===cut.sceneId)
    const source=scenes[i]
    const {from,to}=cut
    go(i,from)
    setTab('cut')
    const error=cutError(cut)
    if (error) return notify(error)
    const length=seconds(to-from)
    const impact=cutImpact(source,from,to)
    const trimmed=trimScene(source,from,to)
    const notice=shorteningNotice(p,scenes.map((s,j)=>j===i?trimmed:s))
    const accept=()=>{
      if (!change(()=>{
        work.update(trimmed)
        work.go(i)
      })) return
      setCut(undefined)
      if (target==='finish') {
        void flush(work.project)
        setMode('savedCut')
      } else if (target==='export') setMode('export')
      else notify(length+'를 남겼어요.')
    }
    if (!target && !notice) return accept()
    confirm({
      title:(i+1)+'번 장면을 '+length+'로 자를까요?',
      detail:[seconds(from)+'부터 '+seconds(to)+'까지 남겨요.',
        impact && impact+' 중 남길 구간 밖의 내용은 잘려요.',notice].filter(Boolean).join(' '),
      label:length+(target==='finish'?'로 자르고 저장':target?'로 자르고 계속':'로 자르기'),accept
    })
  }
  function help(topic:Parameters<Help>[0]) {
    pause()
    showGuide(topic)
  }
  function change(action:()=>void) {
    if (readOnly) return false
    pause()
    try {
      action()
      render(work.project)
      schedule(work.project)
      return true
    } catch(err) {notify(message(err)); return false}
  }
  function edit(next:Project) {
    if (next.scenes.length>limit || duration(next)>maxDuration+1e-6) {
      close()
      notify('한 작품에 20장면, 3분까지 넣을 수 있어요. 다른 장면을 줄여요.')
      return false
    }
    const accepted=change(()=>work.edit(next))
    close()
    return accepted
  }
  function update(next:Scene,onCommit?:()=>void) {
    if (next.length>maxLength+1e-6) {
      notify('3분을 넘어요. 다른 장면을 줄여요.')
      return false
    }
    if (draft && next.media!==scene.media) {
      returnToCut()
      return false
    }
    const detail=next.length!==scene.length && shorteningNotice(p,scenes.map((s,i)=>i===index?next:s))
    const accept=()=>{
      if (!change(()=>work.update(next))) return false
      onCommit?.()
      return true
    }
    if (!detail) return accept()
    pause()
    confirm({title:next.length<scene.length?'장면을 줄일까요?':'장면을 늘릴까요?',detail,
      label:next.length<scene.length?'줄이기':'늘리기',accept})
  }
  function arrange(next:Project,title:string,label:string,onCommit?:()=>void) {
    const detail=shorteningNotice(p,next.scenes)
    const accept=()=>{
      if(!edit(next)) return false
      setPinned(next.scenes[next.index].id)
      onCommit?.()
      return true
    }
    if(!detail) return accept()
    pause()
    close()
    confirm({title,detail,label,accept})
    return true
  }
  function append(items:Scene[],after:number) {
    const next=[...scenes]
    next.splice(after+1,0,...items)
    return arrange({...p,scenes:next,index:after+1,time:0},(after+1)+'번 뒤에 장면을 추가할까요?',
      '장면 추가',()=>setTab(startTab(items[0])))
  }
  const pick:Pick=(items,errors)=>{
    const first=items[0]
    if (mode==='decorate') {
      update({...scene,news:{...first.news!,to:scene.length}})
      setTab('news')
      close()
    } else if (mode==='replace' && first.media) {
      const length=first.media.kind==='video'?first.length:Math.min(30,Math.max(1,scene.length))
      const old=length<scene.length?trimScene(scene,0,length):scene
      const news=old.news && {...old.news,capture:false,to:old.news.to===old.length?length:old.news.to}
      update({...old,news,offset:0,length,media:first.media,label:'',credit:''})
      close()
    } else append(items,insertAt.current)
    if (errors?.length) {setFailures(errors);setMode('add')}
  }
  function split() {
    try {
      const next=[...scenes]
      next.splice(index,1,...splitScene(scene,time))
      arrange({...p,scenes:next,index:index+1,time:0},(index+1)+'번 장면을 나눌까요?',
        '나누기',()=>notify('두 장면으로 나눴어요. 뒤 장면을 선택했어요.'))
    } catch(err) {notify(message(err))}
  }
  function remove() {
    if (draft) return returnToCut()
    const detail=shorteningNotice(p,scenes.filter((_,i)=>i!==index))
    const accept=()=>{
      if (change(()=>work.remove())) notify((index+1)+'번 장면을 뺐어요. 되돌리기를 누르면 다시 넣을 수 있어요.')
    }
    if (!detail) return accept()
    pause()
    confirm({title:(index+1)+'번 장면을 뺄까요?',detail,label:'함께 빼기',accept})
  }
  function chooseScene(i:number) {
    setPinned(scenes[i].id)
    go(i)
  }
  function move(from:number,to:number) {
    arrange(work.moved(from,to),(from+1)+'번 장면을 '+(to+1)+'번으로 옮길까요?','옮기기')
  }
  function add() { addAfter(target) }
  function addAfter(after:number) {
    if (scenes.length>=limit) return notify('한 작품에 20장면까지 넣을 수 있어요. 다른 장면을 먼저 빼요.')
    insertAt.current=after
    show('add')
  }
  useEffect(()=>{
    if(panel.current) panel.current.scrollTop=0
  },[current,scene.id,request?.id])
  useEffect(()=>{
    if (wide) wideClose.current?.focus()
    const leave=(e:KeyboardEvent)=>{
      if (e.key==='Escape' && wide) {setPlaying(false);setWide(false);schedule(work.project)}
    }
    const stop=()=>{if (document.hidden && playing) pause()}
    document.addEventListener('keydown',leave)
    document.addEventListener('visibilitychange',stop)
    return ()=>{document.removeEventListener('keydown',leave);document.removeEventListener('visibilitychange',stop)}
  },[wide,playing])
  const controls={scene,layers,time,update,seek:(t:number)=>go(work.project.index,t),pause,notify,help,maxLength}
  const status=readOnly?'읽기 전용':error?'저장되지 않았어요':cut?'자르기 적용 전':saved?'이 기기에 저장됨 · '+new Date(saved).toLocaleTimeString('ko-KR',{hour:'2-digit',minute:'2-digit'}):'저장 중…'
  const activeTabs=tabs.filter(([id])=>id!=='news' || scene.news)
  return <>
    <header className="vr-header" hidden={wide}>
      <div className="vr-bar vr-row">
        <button className="vr-home-action" data-help="finish" onClick={()=>readOnly?home():show('finish')}>
          <House size={21}/>{readOnly?'처음 화면으로':<>
            <span className="vr-action-full">저장하고 나가기</span><span className="vr-action-short">저장 후 나가기</span>
          </>}
        </button>
        <button data-help="rename" className="vr-title" aria-label={'작품 별칭 '+p.name} disabled={readOnly}
          onClick={()=>show('rename')}><strong>{p.name}</strong>{!readOnly&&<Pencil size={17}/>}</button>
        <span role="status" className={'vr-status'+(error?' vr-error':'')} title={status}>
          {!error && <CheckCircle2 size={21}/>}<span>{status}</span>
        </span>
        <button data-help="undo" title="되돌리기" aria-label="되돌리기" disabled={!work.canUndo} onClick={()=>cut?returnToCut():change(()=>work.undo())}><Undo2 size={22}/></button>
        <button data-help="redo" title="다시 하기" aria-label="다시 하기" disabled={!work.canRedo} onClick={()=>cut?returnToCut():change(()=>work.redo())}><Redo2 size={22}/></button>
        <button data-help="help" className="vr-guide-button" aria-label="따라 하기" onClick={()=>help(current)}><BookOpen size={22}/><span>따라 하기</span></button>
        <button className="primary vr-save" data-help="save" onClick={()=>show('export')}><Download size={21}/>
          <span className="vr-action-full">영상 파일 만들기</span><span className="vr-action-short">발표용 영상</span>
        </button>
      </div>
    </header>
    {!wide && error && <div className="vr-alert vr-row" role="alert"><span>저장되지 않았어요. {error}</span>
      <button className="outline" onClick={()=>{pause();setTab('media')}}>자료 줄이기</button>
      <button className="primary" onClick={()=>flush(p)}>다시 시도</button></div>}
    <main className={'vr-edit'+(wide?' vr-watch':'')}>
      <section className="vr-monitor" data-help="preview" aria-label="미리보기">
        <div className="screen">
          <Player key={run} project={captionDraft??p} playing={playing} onTime={onTime} onFrame={(at,origin)=>{lastFrame.current=at;head.current?.(at,origin)}} onEnd={pause} notify={notify}/>
        </div>
        <div className="vr-transport vr-row">
          <button className="primary" data-help="play" aria-label={playing?'멈춤':'전체 재생'} title={playing?'멈춤':'전체 재생'} onClick={()=>playing?pause():play()}>
            {playing?<Pause size={21}/>:<Play size={21}/>}</button>
          <span>{clock(elapsed)} <b>/ {clock(total)}</b></span>
          <input type="range" aria-label="전체 재생 위치" min={0} max={total} step={.01} value={elapsed}
            onChange={e=>{const at=locate(p,e.target.valueAsNumber);go(at.index,at.time)}}/>
          {wide?<><button className="outline" onClick={()=>go(0)}><RotateCcw size={18}/>처음부터</button>
            <button className="primary" ref={wideClose} onClick={()=>{pause();setWide(false)}}>여기 고치기</button></>:
            <><button className="vr-local-play" onClick={()=>play({from:0,to:scene.length})}>이 장면만</button>
              <button data-help="fullscreen" aria-label="전체 화면" title="전체 화면" onClick={()=>setWide(true)}><Maximize size={21}/></button></>}
        </div>
      </section>
      <aside className="vr-panel" data-help="panel" hidden={wide} aria-label="장면 도구">
        <div className="vr-tabs">{activeTabs.map(([id,label,Icon])=>
          <button key={id} data-help={id} aria-pressed={id===current} onClick={()=>{pause();setTab(id)}}><Icon size={23}/>{label}</button>)}</div>
        <div ref={panel} className="vr-panel-scroll" inert={readOnly}>
          {current==='news'?<NewsPanel key={scene.id} {...controls}/>:
            <Tools {...controls} scene={captionDraft?.scenes[index]??scene} tab={current} captionTarget={captionTarget?.id} captionRequest={request}
              captionOffset={sceneStart(p,index)} captionSelected={id=>{if (id!==request?.id) requestCaption({sceneId:scene.id,id})}} split={split} add={add} replace={()=>draft?returnToCut():show('replace')} remove={remove}
              draft={draft} addAfter={target+1} applyCut={()=>applyCut()} setDraft={range=>{
                if (cut && !draft) {if (range) returnToCut(); return}
                setCut(range && {...range,sceneId:scene.id})
              }}
              preview={(from,to)=>play({from,to})} only={scenes.length===1}
              addTitle={()=>append([{...newScene(),label:'제목을 써 보세요'}],target)}
              addNews={()=>scene.news?setTab('news'):show('decorate')}/>}
        </div>
      </aside>
      {!wide && <Timeline project={p} head={head} playing={playing} pause={pause} notify={notify}
        captions={{selected:current==='captions'?captionTarget?.id:undefined,select:openCaption,add:insertCaption,edit:editCaption,preview:showCaption}}
        seek={at=>{const pos=locate(p,at);go(pos.index,pos.time)}}
        apply={(layers,at)=>change(()=>work.edit({...p,layers,...locate(p,at)}))} select={chooseScene} readOnly={readOnly} move={move}
        add={()=>addAfter(index)} addScene={s=>append([s],index)} remove={remove} transition={i=>{setBoundary(i);show('transition')}} help={help}/>}
    </main>
    {mode==='transition' && <Transition project={p} index={boundary} close={close} help={help} notify={notify} readOnly={readOnly}
      apply={fade=>edit({...p,scenes:scenes.map((s,i)=>i===boundary?{...s,fade}:s)})}/>}
    {(mode==='add' || mode==='replace') && <PickScenes pick={pick} close={close} news={()=>setMode('studio')} help={help} replace={mode==='replace'}
      slots={mode==='replace'?1:limit-scenes.length} seconds={mode==='replace'?maxLength:maxDuration-total} errors={failures}/>}
    {(mode==='studio' || mode==='decorate') && <Studios pick={pick} close={close} help={help}/>}
    {mode==='rename' && <Rename project={p} close={close} apply={name=>edit({...p,name})}/>}
    {confirmation && <Dialog title={confirmation.title} close={()=>confirm(undefined)}>
      <p>{confirmation.detail}</p>
      <div className="vr-actions">
        <button className="outline" onClick={()=>confirm(undefined)}>계속 편집</button>
        <button className="primary" onClick={()=>{confirm(undefined);confirmation.accept()}}>{confirmation.label}</button>
      </div>
    </Dialog>}
    {(mode==='finish'||mode==='savedCut') && <Finish project={p} close={close} help={help} home={home} saved={saved} error={error} flush={flush} savingCut={mode==='savedCut'}/>}
    {mode==='export' && <Exporter project={p} close={close} help={help} fix={(i,caption)=>{
      go(i,caption?.from)
      if (caption) requestCaption({sceneId:scenes[i].id,id:caption.id})
      setTab(caption?'captions':scenes[i].news?'news':'media')
      close()
    }}/>}
  </>
}
