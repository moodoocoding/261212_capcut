import {useEffect, useRef, useState} from 'react'
import {ArrowLeft, Lightbulb, Minus, Pause, Play, Plus, RotateCcw, Undo2} from 'lucide-react'
import {duration,newScene,type Project,type Scene} from './types'
import {locate,sceneStart} from './layers'
import {lessons} from './guideLessons'
import {practiceProject} from './practiceProject'
import {schoolOverlay,timelineTask,type Progress,type TrackLesson} from './practiceTimeline'
import {readAsset} from './media'
import {Player, type FrameListener} from './Player'
import {Tools} from './Tools'
import {Timeline} from './shell/Timeline'
import {libraryAsset} from './shell/libraryMedia'
import {Session} from './shell/session'
import {message} from './shell/common'

type Props={id:TrackLesson;active:boolean;close:()=>void;retry:()=>void;review:(step:number)=>void}

export function TimelinePractice(props:Props) {
  const [session,ready]=useState<Session>()
  const [error,fail]=useState(false)
  useEffect(()=>{
    let current=true
    practiceProject(props.id).then(p=>{if(current) ready(new Session(p))},()=>{if(current) fail(true)})
    return ()=>{current=false}
  },[props.id])
  if(error) return <p>연습 자료를 열지 못했어요. <button className="tint" onClick={props.retry}>다시 연습</button></p>
  if(!session) return <p role="status">연습 자료를 열고 있어요.</p>
  return <TryTimeline {...props} session={session}/>
}

// Use the editor's timeline, inspector, player and undo history in a private
// session. No auto-save or device file pickers are mounted inside practice.
function TryTimeline({id,session,active,close,retry,review}:Props & {session:Session}) {
  const [p,show]=useState(session.project)
  const [progress,record]=useState<Progress>({})
  const [playing,play]=useState(false)
  const [hint,explain]=useState(false)
  const [notice,notify]=useState('')
  const [run,restart]=useState(0)
  const area=useRef<HTMLDivElement>(null)
  const head=useRef<FrameListener>(null)
  const until=useRef<number>(Infinity)
  const watching=useRef(false)
  useEffect(()=>{if(!active) play(false)},[active])
  const {index,scenes}=p
  const total=duration(p)
  const base=sceneStart(p,index)
  const at=base+p.time
  const {step,goal,target,success}=timelineTask(id,p,progress)
  const help=()=>review(step)
  function go(i:number,time=0) {
    play(false)
    notify('')
    session.go(i,time)
    show(session.project)
  }
  function seek(time:number) {
    const pos=locate(p,Math.min(total,Math.max(0,Math.round(time*10)/10)))
    go(pos.index,pos.time)
  }
  function preview(from:number,to=Infinity) {
    watching.current=id==='timing' && step===3 && from<=5 && to>=8
    until.current=to
    const pos=locate(p,from)
    session.go(pos.index,pos.time)
    show(session.project)
    if(playing) restart(n=>n+1)
    play(true)
  }
  function resetPlayback(){
    watching.current=false
    if(id==='timing') record(prev=>({...prev,played:false}))
  }
  function edit(next:Project){
    try{
      play(false)
      notify('')
      session.edit(next)
      resetPlayback()
      const changed=session.project
      show(changed)
      if(id==='timeline') record(prev=>({...prev,originals:changed.layers?.map(l=>prev.originals?.find(o=>o.id===l.id)??l)}))
      if(id==='photos' && schoolOverlay(changed)) record({overlaid:true})
      // Check the snapshot just before insertion, including any undo. A bell
      // added after the photo at 10.5 is not evidence of following a scene.
      if(id==='bell' && p.scenes.length===3 && changed.scenes.length===4) {
        const bell=p.layers?.find(l=>l.name==='시작 종'&&l.start===6.5&&l.follow&&l.volume)
        record({bellId:bell?.id})
      }
      return true
    }catch(error){notify(message(error));return false}
  }
  function insert(scene:Scene){
    const next=[...scenes]
    next.splice(index+1,0,scene)
    return edit({...p,scenes:next,index:index+1,time:0})
  }
  function undo(){
    play(false)
    notify('')
    session.undo()
    resetPlayback()
    show(session.project)
  }
  function focus(){
    explain(true)
    const i=target==='scene'&&id!=='bell'?1:0
    const element=area.current?.querySelectorAll<HTMLElement>('[data-help="'+target+'"]')[i]
    element?.focus({preventScroll:true})
    element?.scrollIntoView({block:'nearest',inline:'nearest'})
  }
  const pause=()=>{if(playing) seek(at)}
  const other=()=>notify('이번에는 위의 목표를 따라 해 봐요. 다른 편집은 목록에서 연습할 수 있어요.')
  const timing=id==='timing'
  const select=(selected:string)=>record(prev=>({...prev,selected}))
  const scene=scenes[index]
  return <div className={'vg-track-practice'+(timing?' vg-timing':'')} ref={area}>
    <div className="vg-screen"><Player key={run} project={p} playing={playing&&active}
      notify={notify} onEnd={()=>play(false)} onFrame={(t,origin)=>head.current?.(t,origin)}
      onTime={(i,t)=>{
        const time=sceneStart(p,i)+t
        if(playing && watching.current && time>=8) {
          watching.current=false
          record(prev=>({...prev,played:true}))
        }
        if(time>=until.current) return seek(until.current)
        session.go(i,t)
        show(session.project)
      }}/></div>
    <div className="vg-instructions">
      <section aria-live="polite">
        <strong>{success?'연습 성공!':`연습 중　${step+1} / ${lessons[id].steps.length}`} · 연습용 작품</strong>
        <h3>{goal}</h3>
        {notice&&!success&&<p>{notice}</p>}
      </section>
      <div className="vg-track-actions">
        {success?<button className="primary" onClick={()=>preview(0)}><Play size={18}/>결과 재생</button>
          :<button className="tint" onClick={focus}><Lightbulb size={18}/>어디를 눌러요?</button>}
        <button className="outline" onClick={help}>화면 보기</button>
        <button className="outline" onClick={retry}><RotateCcw size={17}/>다시 연습</button>
        <button onClick={close}><ArrowLeft size={17}/>내 작품으로</button>
      </div>
      {hint&&!success&&<p>{lessons[id].steps[step]}</p>}
    </div>
    {timing&&<div className="vg-panel">
      {index===1?<Tools tab="captions" practice only={false} scene={scene} time={p.time}
        seek={time=>go(index,time)} pause={pause} notify={notify} help={help}
        captionOffset={base} captionTarget={progress.selected} captionSelected={select}
        preview={(from,to)=>preview(base+from,base+to)}
        update={next=>edit({...p,scenes:scenes.map(s=>s===scene?next:s)})}
        maxLength={180} setDraft={other} applyCut={other} split={other} add={other}
        remove={other} replace={other} addTitle={other} addNews={other}/>:
        <button className="tint" onClick={()=>go(1,1)}>2번 장면의 응원 글 보기</button>}
    </div>}
    <div className="vg-transport">
      <button className="primary" data-help="practice-play" aria-label={playing?'멈춤':'재생'}
        onClick={()=>playing?pause():preview(at>=total?0:at)}>{playing?<Pause size={19}/>:<Play size={19}/>}</button>
      <button aria-label="0.1초 앞으로" onClick={()=>seek(at-.1)}><Minus size={19}/></button>
      <input type="range" aria-label="연습 작품 재생 위치" min={0} max={total} step={.1} value={at}
        onChange={e=>seek(e.currentTarget.valueAsNumber)}/>
      <button aria-label="0.1초 뒤로" onClick={()=>seek(at+.1)}><Plus size={19}/></button>
      <span>{at.toFixed(1)}초 / {total}초</span>
      <button className="outline" data-help="practice-undo" onClick={undo} disabled={!session.canUndo}><Undo2 size={18}/>되돌리기</button>
    </div>
    <Timeline project={p} playing={playing} pause={pause} head={head} readOnly={false} help={help}
      seek={time=>{
        if(id==='timeline' && time!==at) record(prev=>({...prev,sought:true}))
        seek(time)
      }} select={go} move={other} transition={other} remove={other} notify={notify}
      practice={async sound=>sound?readAsset(await (await fetch('/examples/chime.wav')).blob()):libraryAsset('school')}
      apply={(layers,time)=>edit({...p,layers,...locate(p,time)})}
      add={()=>libraryAsset('school').then(asset=>insert({...newScene(asset),credit:'학교 전경'}),e=>notify(message(e)))}
      addScene={insert}
      captions={timing?{
        selected:progress.selected,add:other,
        select:(i,c)=>{select(c.id);go(i,c.from)},
        edit:(i,c,time)=>{
          select(c.id)
          const next=scenes.map((s,j)=>i===j?{...s,captions:s.captions.map(old=>old.id===c.id?c:old)}:s)
          edit({...p,index:i,time,scenes:next})
        },
      }:undefined}/>
  </div>
}
