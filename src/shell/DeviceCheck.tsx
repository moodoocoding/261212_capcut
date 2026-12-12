import {useEffect,useRef,useState} from 'react'
import {Download,Mic,MonitorPlay,Play,ShieldCheck,Square,Volume2} from 'lucide-react'
import {Player} from '../Player'
import {checkProject,playbackMeter} from '../devicePlayback'
import {checkSound} from '../soundCheck'
import type {Project} from '../types'
import {Dialog} from './common'
import './device.css'

type Mode='video'|'sound'
type Result={title:string;detail:string;warn?:boolean}

export function DeviceCheck({close}:{close:()=>void}){
  const [active,setActive]=useState<Mode>()
  const [project,show]=useState<Project>()
  const [progress,setProgress]=useState(0)
  const [listening,setListening]=useState(false)
  const [video,setVideo]=useState<Result>()
  const [sound,setSound]=useState<Result>()
  const job=useRef<AbortController|null>(null)
  const meter=useRef<ReturnType<typeof playbackMeter>|null>(null)
  function stop(){
    job.current?.abort()
    job.current=null
    meter.current?.()
    meter.current=null
  }
  function finish(){
    stop()
    setActive(undefined)
    setListening(false)
    show(undefined)
  }
  useEffect(()=>{
    const hide=()=>{if(document.hidden) finish()}
    document.addEventListener('visibilitychange',hide)
    window.addEventListener('pagehide',finish)
    return ()=>{
      document.removeEventListener('visibilitychange',hide)
      window.removeEventListener('pagehide',finish)
      stop()
    }
  },[])
  function start(mode:Mode){
    stop()
    const controller=job.current=new AbortController()
    setActive(mode)
    const timer=window.setTimeout(()=>{
      const report=mode==='video'?setVideo:setSound
      report({title:'점검 시간이 길어졌어요',detail:'다른 앱을 닫고 다시 해 보세요.',warn:true})
      finish()
    },25000)
    controller.signal.addEventListener('abort',()=>clearTimeout(timer),{once:true})
    return controller.signal
  }
  function videoError(){
    if(!job.current) return
    setVideo({title:'영상을 열지 못했어요',detail:'인터넷에 연결하고 최신 Chrome에서 다시 열어 보세요.',warn:true})
    finish()
  }
  async function runVideo(){
    setProgress(0)
    setVideo(undefined)
    const signal=start('video')
    try {
      const p=await checkProject(signal)
      if(!signal.aborted) show(p)
    } catch {if(!signal.aborted) videoError()}
  }
  function videoEnd(){
    if(!job.current) return
    const measurement=meter.current?.()
    meter.current=null
    if(measurement){
      const {fps,duration,gap}=measurement
      const warn=fps<15 || gap>=500 || Math.abs(duration-8)>.25
      setVideo({
        title:'초당 약 '+fps.toFixed(1)+'장 · '+duration.toFixed(2)+'초',
        detail:'가장 긴 화면 간격 '+gap+'ms. '+(warn?'다른 앱을 닫고 다시 해 보세요. 계속 끊기면 사진을 겹쳐 보세요.':'두 영상 중 느린 쪽의 수치예요.'),
        warn,
      })
    } else setVideo({title:'화면 수를 잴 수 없어요',detail:'두 영상이 고르게 움직이는지 눈으로 확인해 주세요.',warn:true})
    finish()
  }
  async function runSound(){
    setSound(undefined)
    const signal=start('sound')
    try {
      const delay=await checkSound(signal,()=>setListening(true))
      if(signal.aborted) return
      if(delay===null) setSound({title:'신호음을 찾지 못했어요',detail:'이어폰을 빼고 조용한 곳에서 음량을 조금 올려 다시 해 보세요.',warn:true})
      else {
        const warn=Math.abs(delay)>200
        setSound({title:'녹음 시차 '+delay+'ms',warn,detail:warn?'시차가 커요. 블루투스를 끄고 다시 점검해 보세요.':
          (delay===0?'신호음이 제때 들어왔어요.':'신호음이 '+(Math.abs(delay)/1000).toFixed(3)+'초 '+(delay>0?'늦게':'일찍')+' 녹음됐어요.')+' 실제 녹음은 다시 듣기로 확인해요.'})
      }
    } catch(err) {
      if(!signal.aborted) setSound(err instanceof DOMException && err.name==='NotAllowedError'
        ?{title:'마이크 사용을 허용해 주세요',detail:'Chrome의 사이트 설정에서 마이크 권한을 확인해 주세요.',warn:true}
        :{title:'녹음을 확인하지 못했어요',detail:'마이크를 쓰는 다른 앱을 닫고 다시 해 보세요.',warn:true})
    } finally {if(!signal.aborted) finish()}
  }
  function download(){
    const describe=(r?:Result)=>r?r.title+' · '+r.detail:'미실시'
    const note=['우리반 영상실 · 기기 점검',new Date().toLocaleString('ko-KR'),
      '720p 영상 2개 · 8초 · 효과음 2회',describe(video),'스피커에서 마이크까지 신호음 시차',describe(sound),
      '화면 수는 두 영상 중 낮은 추정값입니다. 소리 점검은 녹음 파일에서 신호음이 예정 시각보다 늦으면 양수, 빠르면 음수입니다.',
      '학교 촬영분과 실제 목소리의 동기화는 내보낸 영상으로 확인해 주세요.'].join('\r\n')
    const a=document.createElement('a')
    a.href=URL.createObjectURL(new Blob(['\uFEFF',note],{type:'text/plain;charset=utf-8'}))
    a.download='우리반 영상실 기기 점검.txt'
    a.click()
    setTimeout(()=>URL.revokeObjectURL(a.href),30000)
  }
  function status(mode:Mode,result?:Result){
    return <div role="status" data-help={mode+'-result'} className={'device-result'+(result?.warn?' caution':'')}>
      {result && <><strong>{result.title}</strong><span>{result.detail}</span></>}
    </div>
  }
  return <Dialog wide title="기기 점검" close={()=>{stop();close()}}>
    <div className="device-intro"><ShieldCheck size={21}/>예제만 사용해요. 작품은 그대로 두고 점검용 녹음은 저장하거나 보내지 않아요.</div>
    <div className="device-grid">
      <section>
        <h3><MonitorPlay/>영상 두 개 재생<span>8초</span></h3>
        <div className="device-screen">
          {project?<Player project={project} playing notify={videoError} onTime={(_,t)=>setProgress(t)}
            onStart={(main,overlay)=>{meter.current=playbackMeter(main,overlay)}} onEnd={videoEnd}/>:
            <><img src="/examples/school.webp" alt="학교 운동장"/><img src="/examples/relay.webp" alt="겹쳐 보이는 운동회 영상"/></>}
          <span>720p</span>
        </div>
        {active==='video'?<progress max={8} value={progress} aria-label="영상 점검 진행"/>:
          !video && <p>두 화면의 움직임을 살펴보세요. 재생 중에 효과음이 두 번 들려요.</p>}
        {status('video',video)}
        {active==='video'?<button className="outline" onClick={finish}><Square size={16}/>점검 멈춤</button>:
          <button className="primary" disabled={!!active} onClick={runVideo}><Play size={18}/>영상 점검 시작</button>}
      </section>
      <section>
        <h3><Mic/>녹음 시차<span>약 3초</span></h3>
        <p>이어폰을 빼고 블루투스를 꺼 주세요. 조용한 곳에서 미디어 음량을 중간으로 맞춰요.</p>
        <div className="device-signal"><Volume2 size={24}/>
          {active==='sound'?(listening?'신호음 세 번을 녹음하고 있어요.':'마이크 권한을 확인하고 있어요.'):'신호음이 녹음되는 시간을 재요. 이때만 마이크를 사용해요.'}
        </div>
        {status('sound',sound)}
        {active==='sound'?<button className="outline" onClick={finish}><Square size={16}/>점검 멈춤</button>:
          <button className="tint" onClick={runSound} disabled={!!active}><Mic size={18}/>마이크로 점검</button>}
      </section>
    </div>
    <div className="device-footer">
      <small>촬영한 영상의 화질과 길이에 따라 실제 편집 성능은 달라져요.</small>
      <button className="outline" onClick={download} disabled={!!active||(!video&&!sound)}><Download size={18}/>결과 받기</button>
    </div>
  </Dialog>
}
