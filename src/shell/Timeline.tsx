import {Fragment, useEffect, useRef, useState} from 'react'
import {ArrowLeft, ArrowRight, Blend, Check, CircleHelp, Play, Plus, Trash2} from 'lucide-react'
import type {Project, Notify} from '../types'
import {Player} from '../Player'
import {Dialog, type Help} from './common'

type TimelineProps = {
  project:Project; select:(index:number)=>void; move:(from:number,to:number)=>void;
  add:()=>void; remove:()=>void; transition:(index:number)=>void; help:Help; readOnly:boolean
}
export function Timeline({project,select,move,add,remove,transition,help,readOnly}:TimelineProps) {
  const {index, scenes}=project
  const strip=useRef<HTMLDivElement>(null)
  const drag=useRef<{from:number; x:number; y:number}|undefined>(undefined)
  const [over,setOver]=useState<number>()
  const suppressClick=useRef(false)
  useEffect(()=>{
    const root=strip.current!
    const item=root.querySelectorAll<HTMLButtonElement>('[data-index]')[index]
    if (item.offsetLeft < root.scrollLeft) root.scrollLeft=item.offsetLeft-5
    else if (item.offsetLeft+item.offsetWidth>root.scrollLeft+root.clientWidth) root.scrollLeft=item.offsetLeft+item.offsetWidth-root.clientWidth+5
  },[index,scenes.length])
  function stop() {
    drag.current=undefined
    setOver(undefined)
  }
  return <section className="vr-strip" data-help="timeline" aria-label="장면 순서">
    <div className="vr-row vr-between vr-strip-top">
      <div className="vr-row">
        <h2>장면 순서</h2><span>{index+1} / {scenes.length} 장면</span>
        <button aria-label="장면 순서 따라 하기" onClick={()=>help('order')}><CircleHelp size={18}/></button>
      </div>
      {!readOnly && <div className="vr-row">
        <button data-help="prev" disabled={!index} onClick={()=>move(index,index-1)}><ArrowLeft size={18}/>앞으로</button>
        <button data-help="next" disabled={index===scenes.length-1} onClick={()=>move(index,index+1)}><ArrowRight size={18}/>뒤로</button>
        <button data-help="remove" disabled={scenes.length===1} onClick={remove}><Trash2 size={18}/>빼기</button>
      </div>}
    </div>
    <div ref={strip} className="vr-story">
      {scenes.map((s,i)=><Fragment key={s.id}>
        {i>0 && <button data-help="transition" className="vr-transition" aria-pressed={scenes[i-1].fade}
          aria-label={i+'번과 '+(i+1)+'번 사이 전환'} onClick={()=>transition(i-1)}>
          <Blend size={22}/>{scenes[i-1].fade?'천천히':'전환'}
        </button>}
        <button className={'vr-frame'+(over===i?' vr-target':'')} data-index={i} data-help="scene"
          aria-label={`${i+1}번 장면, ${s.news?.title || s.label || (s.media?.kind==='video'?'영상':'사진')}, ${+s.length.toFixed(1)}초`}
          aria-pressed={i===index}
          onClick={e=>{if (!suppressClick.current || !e.detail) select(i)}}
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
          style={{backgroundColor:s.background}}>
          {s.media?.thumb || s.news?.side?.thumb ? <img alt="" draggable={false} src={s.media?.thumb || s.news?.side?.thumb}/> :
            <span>{s.news?.title || s.label || '글 화면'}</span>}
          <b>{i+1}</b><em>{+s.length.toFixed(1)}초</em>
        </button>
      </Fragment>)}
      {!readOnly && <button className="vr-add" data-help="add" onClick={add}><Plus/>장면 추가</button>}
    </div>
  </section>
}

export function Transition({project:p, index, apply, close, notify, help, readOnly}:
  {project:Project; index:number; apply:(fade:boolean)=>void; close:()=>void; notify:Notify; help:Help; readOnly:boolean}) {
  const first=p.scenes[index], second=p.scenes[index+1]
  const [fade,setFade]=useState(first.fade)
  const [error,setError]=useState('')
  const [playing,setPlaying]=useState(false)
  const preview={...p,scenes:[{...first,fade},{...second,fade:false}],index:0,time:Math.max(0,first.length-1)}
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
