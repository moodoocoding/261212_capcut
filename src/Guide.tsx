import { useEffect, useRef, useState } from 'react'
import { ArrowLeft, ChevronLeft, ChevronRight, Hand, List, X, ZoomIn } from 'lucide-react'
import type {Topic} from './types'
import { lessons, type LessonId } from './guideLessons'
import { Practice } from './Practice'
import './guide.css'

function Dialog({title, onClose, children}:{title:string;onClose:()=>void;children:React.ReactNode}) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(()=>{
    const dialog=ref.current!
    dialog.showModal()
    return ()=>dialog.close()
  },[])
  return <dialog ref={ref} className="vr-guide" aria-label={title} onCancel={e=>{e.preventDefault(); e.stopPropagation(); onClose()}}>
    {children}
  </dialog>
}

function Lesson({id, list, close}:{id:LessonId;list:()=>void;close:()=>void}) {
  const {name,steps} = lessons[id]
  const [practice,setPractice] = useState(false)
  const [attempt,restart] = useState(0)
  const [photo,show] = useState(0)
  const [zoom,enlarge] = useState(false)
  // The video export control itself occupies the upper-right corner.
  const iconStyle = id==='save' && photo===0 ? {left:8,right:'auto'} : undefined
  const picture = <picture>
    <source media="(orientation:portrait)" srcSet={`/guide/${id}-${photo+1}-p.jpg`}/>
    <img src={`/guide/${id}-${photo+1}.jpg`} alt={`${photo+1}번 표시 · ${steps[photo]}`}/>
  </picture>
  return <>
    <header><h2>따라 하기 · {name}</h2>
      <button className="tint" onClick={list}><List size={19}/>목록</button>
      <button aria-label="따라 하기 닫기" onClick={close}><X/></button>
    </header>
    <div className="vg-layout" hidden={practice}>
      <button className="vg-photo" aria-label="사진 확대" onClick={()=>enlarge(true)}>{picture}<ZoomIn style={iconStyle}/></button>
      <div className="vg-instructions">
        <section aria-live="polite"><strong>화면 보기　{photo+1} / {steps.length}</strong>
          <h3>{steps[photo]}</h3></section>
        <div className="vg-pair">
          <button className="outline" disabled={!photo} onClick={()=>show(photo-1)}><ChevronLeft/>이전</button>
          <button className="outline" disabled={photo===steps.length-1} onClick={()=>show(photo+1)}><ChevronRight/>다음</button>
        </div>
        <button className="primary" onClick={()=>{if (!attempt) restart(1); setPractice(true)}}>
          <Hand size={20}/>{attempt?'연습으로 돌아가기':'직접 해 보기'}
        </button>
        <p>연습할 때 내 작품은 바뀌지 않아요.</p>
        <button onClick={close}><ArrowLeft size={19}/>내 작품으로</button>
      </div>
    </div>
    {attempt>0 && <div hidden={!practice}>
      <Practice id={id} key={attempt} active={practice} close={close}
        retry={()=>restart(attempt+1)} review={step=>{show(step);setPractice(false)}}/>
    </div>}
    {zoom && <Dialog title="화면 사진 확대" onClose={()=>enlarge(false)}>
      <button className="vg-zoom" aria-label="확대 사진 닫기" onClick={()=>enlarge(false)}>{picture}<X style={iconStyle}/></button>
    </Dialog>}
  </>
}

export function Guide({topic,onClose}:{topic:Topic;onClose:()=>void}) {
  const [id,select] = useState<LessonId|null>(topic==='start'?null:topic)
  return <Dialog title="따라 하기" onClose={onClose}>
    {id ? <Lesson key={id} id={id} list={()=>select(null)} close={onClose}/> : <>
      <header><h2>따라 하기</h2><button aria-label="닫기" onClick={onClose}><X/></button></header>
      <div className="vg-list">{(Object.keys(lessons) as LessonId[]).map(key=>{
        const {icon:Icon, name, wish} = lessons[key]
        return <button key={key} className="outline" onClick={()=>select(key)}>
          <Icon size={24}/><span>{name}<small>{wish}</small></span>
        </button>
      })}</div>
    </>}
  </Dialog>
}
