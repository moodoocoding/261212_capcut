import { useEffect, useRef, useState } from 'react'
import { Circle, Square, X } from 'lucide-react'
import { openCamera, type Camera } from './camera'
import { drawGraphics } from './newsRender'
import type { News, Asset } from './types'

type Props={
  news:News; practice?:Asset; close:()=>void; importFile:()=>void
  accept:(asset:Asset, news:News)=>void; maxLength:number
}
type Phase='opening'|'ready'|'counting'|'recording'|'saving'|'review'|'failed'

function reason(error:unknown){
  if(error instanceof DOMException && error.name==='NotAllowedError') return '카메라나 마이크 사용이 허용되지 않았어요.'
  if(error instanceof Error && /[가-힣]/.test(error.message)) return error.message
  return '카메라나 마이크를 쓸 수 없어요. 다른 앱에서 사용 중인지 확인해요.'
}

export function StudioCamera(props:Props){
  const dialog=useRef<HTMLDialogElement>(null)
  const [tries,retry]=useState(0)
  useEffect(()=>{
    const el=dialog.current!
    el.showModal()
    return ()=>el.close()
  },[])
  return <dialog ref={dialog} className="nw-camera" aria-label="스튜디오에서 찍기"
    onCancel={e=>{e.preventDefault();props.close()}}>
    <header><h2>{props.practice && '연습용 · '}스튜디오에서 찍기</h2>
      <button aria-label="닫기" onClick={props.close}><X/></button></header>
    <Take {...props} key={tries} again={()=>retry(t=>t+1)}/>
  </dialog>
}

function Take({news, practice, maxLength, accept, close, again, importFile}:Props & {again:()=>void}){
  const [phase,setPhase]=useState<Phase>('opening')
  const [message,setMessage]=useState('')
  const [count,setCount]=useState(3)
  const [elapsed,setElapsed]=useState(0)
  const [view,adjust]=useState({height:news.height,scale:1,shift:0,masked:false})
  const [recording,setRecording]=useState<Asset>()
  const [url,setUrl]=useState('')
  const canvas=useRef<HTMLCanvasElement>(null)
  const graphics=useRef<HTMLCanvasElement>(null)
  const camera=useRef<Camera|null>(null)
  const controller=useRef<AbortController|null>(null)
  const timer=useRef(0)
  const exit=useRef(close)
  exit.current=close
  const recordingLimit=Math.max(.5,maxLength-.2)
  function fail(msg:string) {
    clearInterval(timer.current)
    controller.current?.abort()
    setPhase('failed')
    setMessage(msg)
  }

  useEffect(()=>{
    const stop=new AbortController()
    controller.current=stop
    const {signal}=stop
    // Stop hardware synchronously before a page can be frozen in the browser cache.
    const leave=()=>{stop.abort(); clearInterval(timer.current); exit.current()}
    const hide=()=>{if(document.hidden) leave()}
    document.addEventListener('visibilitychange',hide)
    window.addEventListener('pagehide',leave)
    const init=window.setTimeout(async()=>{
      if(signal.aborted) return
      try{
        camera.current=await openCamera(canvas.current!,news,signal,why=>{if(!signal.aborted) fail(why)},practice)
        if(signal.aborted) return
        const masked=camera.current.segmented
        adjust(v=>({...v,masked}))
        setPhase('ready')
      }catch(err){if(!signal.aborted) fail(reason(err))}
    },0)
    return ()=>{
      document.removeEventListener('visibilitychange',hide)
      window.removeEventListener('pagehide',leave)
      clearTimeout(init)
      clearInterval(timer.current)
      stop.abort()
    }
  },[news,practice])
  useEffect(()=>{camera.current?.frame(view)},[view])
  useEffect(()=>{
    const c=graphics.current?.getContext('2d')
    if(!c) return
    c.clearRect(0,0,1280,720)
    drawGraphics(c,news)
  },[news,phase])
  useEffect(()=>{
    if(!recording) return
    const url=URL.createObjectURL(recording.blob)
    setUrl(url)
    return ()=>URL.revokeObjectURL(url)
  },[recording])

  async function finish(){
    clearInterval(timer.current)
    const stop=controller.current!
    setPhase('saving')
    try{
      const asset=await camera.current!.finish()
      if(stop.signal.aborted) return
      if(asset.duration>maxLength) throw Error('작품이 3분을 넘어요. 더 짧게 찍어요.')
      stop.abort()
      setRecording(asset)
      setPhase('review')
    }catch(err){
      if(!stop.signal.aborted) fail(reason(err))
    }
  }
  function countdown(){
    setPhase('counting')
    const startAt=performance.now()+3000
    timer.current=window.setInterval(()=>{
      const now=performance.now()
      if(now<startAt) return setCount(Math.ceil((startAt-now)/1000))
      clearInterval(timer.current)
      try{
        camera.current!.start()
        setPhase('recording')
        timer.current=window.setInterval(()=>{
          const seconds=(performance.now()-now)/1000
          setElapsed(seconds)
          if(seconds>=recordingLimit) void finish()
        },100)
      }catch{fail('녹화를 시작하지 못했어요. 내 영상을 넣어 봐요.')}
    },100)
  }

  const ready=phase==='ready'
  return <>
    {phase!=='failed' && <div className="nw-view">
      {recording ? recording.kind==='image' ? <img src={url} alt="촬영 연습 예시"/> : <video src={url||undefined} controls playsInline/>
        :<canvas ref={canvas} width={1280} height={720}/>}
      {!recording && <canvas className="nw-overlay" ref={graphics} width={1280} height={720}/>}
      {ready && <div className="nw-guide" style={{left:((news.side?(news.right?334:946):640)+view.shift)/12.8+'%'}}/>}
      {phase==='counting' && <strong>{count}</strong>}
    </div>}
    {phase==='opening' && <p role="status">카메라와 마이크를 준비하고 있어요.</p>}
    {ready && <>
      <p>{practice?'예시 자료로 연습해요. 실제 촬영은 하지 않아요.':view.masked?'인물 분리 시험 중이에요. 얼굴이 잘 보이는지 확인해요.':
        camera.current?.segmented?'촬영 장소가 사각 틀 안에 보여요.':'이 기기에서 인물 분리가 어려워요. 사각 틀에 촬영 장소가 함께 보여요.'}</p>
      <div className="nw-controls">
        <label>내 크기<input type="range" min={.7} max={1.3} step={.02} value={view.scale} onChange={e=>adjust({...view,scale:e.target.valueAsNumber})}/></label>
        <label>좌우 위치<input type="range" min={-250} max={250} value={view.shift} onChange={e=>adjust({...view,shift:e.target.valueAsNumber})}/></label>
        {news.desk!=='none' && <label>책상 높이<input type="range" min={0} max={1} step={.02} value={view.height} onChange={e=>adjust({...view,height:e.target.valueAsNumber})}/></label>}
      </div>
      {camera.current?.segmented && <label><input type="checkbox" checked={view.masked}
        onChange={e=>adjust({...view,masked:e.target.checked})}/>배경에서 사람만 분리하기</label>}
      <p>3초 뒤 녹화해요. 배경과 책상은 다시 찍어야 바꿀 수 있어요.</p>
    </>}
    {phase==='recording' && <p role="status">● 녹화 중 · {Math.ceil(recordingLimit-elapsed)}초 남음</p>}
    {phase==='saving' && <p role="status">녹화한 영상을 확인하는 중이에요.</p>}
    {phase==='failed' && <p role="alert">{message}</p>}
    {phase==='review' && <p>제목과 역할은 이 장면을 넣은 뒤에 보여요. 다시 찍으면 방금 찍은 영상은 사라져요.</p>}
    <footer>
      <button className="outline" onClick={close}>취소</button>
      {phase==='failed' && <button className="primary" onClick={importFile}>내 영상 넣기</button>}
      {ready && <button className="danger" onClick={countdown}><Circle size={16} fill="currentColor"/>녹화</button>}
      {phase==='recording' && <button className="danger" disabled={elapsed<.6} onClick={finish}><Square size={16} fill="currentColor"/>끝내기</button>}
      {recording && <>
        <button className="outline" onClick={again}>다시 찍기</button>
        <button className="primary" onClick={()=>accept(recording,{...news,height:view.height})}>이 장면 쓰기</button>
      </>}
    </footer>
  </>
}
