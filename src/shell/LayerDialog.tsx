import {useState} from 'react'
import {Check, Pause, Play, Trash2} from 'lucide-react'
import {duration, type Layer, type Project} from '../types'
import {checkVideos, isAudio, layerEnd, locate, sceneStart} from '../layers'
import {Player} from '../Player'
import {Dialog, message} from './common'

export function bounds(p:Project, layer:Layer) {
  const others=(p.layers??[]).filter(l=>l.id!==layer.id && isAudio(l)===isAudio(layer) && (l.lane??1)===(layer.lane??1))
  return {
    min:Math.max(0,...others.filter(l=>l.start<layer.start).map(layerEnd)),
    end:Math.min(duration(p),...others.filter(l=>l.start>layer.start).map(l=>l.start))
  }
}

export const seconds=(n:number)=>+n.toFixed(2)+'초'
const corners={tl:'왼쪽 위',tr:'오른쪽 위',center:'가운데',bl:'왼쪽 아래',br:'오른쪽 아래'}

function Slider({name,value,min=0,max,step=.01,onChange,ratio=false}:{
  name:string;value:number;min?:number;max:number;step?:number;onChange:(n:number)=>void;ratio?:boolean
}) {
  const label=ratio?Math.round(value*100)+'%':seconds(value)
  return <label className="vr-layer-field">{name}
    <input type="range" aria-label={name} aria-valuetext={label} min={min} max={Math.max(min,max)}
      value={value} disabled={max<=min+1e-6} step={step} onChange={e=>onChange(e.target.valueAsNumber)}/>
    <b>{label}</b></label>
}

type Props={project:Project;layer:Layer;close:()=>void;apply:(layers:Layer[],at:number)=>boolean}
export function LayerDialog({project:p,layer,apply,close}:Props) {
  const [draft,setDraft]=useState(layer)
  const [playing,setPlaying]=useState(false)
  const [error,setError]=useState('')
  const {media,start,length,offset}=draft
  const [volume,setVolume]=useState(layer.volume||.45)
  const {min,end}=bounds(p,layer)
  const audio=isAudio(layer), image=media.kind==='image'
  const layers=p.layers!.map(l=>l.id===draft.id?draft:l)
  const preview={...p,layers,...locate(p,start)}
  let warning=''
  if (media.kind==='video' && (start!==layer.start || length!==layer.length)) {
    try { checkVideos(p,preview) } catch (error) { warning=message(error) }
  }
  const lane=(audio?'소리 ':'화면 ')+(layer.lane??1)
  const obscured=!audio && layers.some(l=>l!==draft && !isAudio(l) && start<layerEnd(l) && layerEnd(draft)>l.start &&
    (l.position===draft.position || l.size===1 || draft.size===1))
  function patch(update:Partial<Layer>) {
    setPlaying(false)
    setDraft({...draft,...update})
  }
  function finish(next:Layer[]) {
    if (apply(next,start)) close()
    else setError('바꾼 내용을 확인해 주세요.')
  }
  return <Dialog wide title={audio?'넣은 소리 편집':'겹친 화면 편집'} close={close}>
    <div className="vr-layer-edit">
      <div>
        <div className="screen">
          {warning ? <strong role="alert">{warning}</strong> :
            <Player project={preview} playing={playing} notify={setError}
              onTime={(i,t)=>{if(sceneStart(p,i)+t>=layerEnd(draft)) setPlaying(false)}} onEnd={()=>setPlaying(false)}/>}
        </div>
        <div className="vr-row">
          <button className="tint" disabled={!!warning} onClick={()=>setPlaying(!playing)}>
            {playing?<Pause size={18}/>:<Play size={18}/>}{playing?'멈춤':'함께 재생'}</button>
          <strong>{lane}{layer.name && ' · '+layer.name}</strong>
        </div>
        <p>작품의 {seconds(start)}부터 {seconds(layerEnd(draft))}까지</p>
        {layer.credit && <details><summary>자료 출처</summary><p>{layer.credit}</p></details>}
      </div>
      <div>
        <Slider name="시작 시간" value={start} min={min} max={end-length} onChange={start=>patch({start})}/>
        <Slider name="길이" value={length} min={Math.min(.1,layer.length)} max={Math.min(end-start,image?Infinity:media.duration-offset)}
          onChange={length=>patch({length})}/>
        {!image && <Slider name="원본 시작" value={offset} max={media.duration-length} onChange={offset=>patch({offset})}/>}
        {!image && <Slider name="소리 크기" value={draft.volume} max={1} ratio onChange={volume=>patch({volume})}/>}
        {!audio && <>
          <Slider name="화면 크기" value={draft.size} min={.15} max={1} ratio onChange={size=>patch({size})}/>
          <div className="vr-corners">{(Object.keys(corners) as Layer['position'][]).map(position=>
            <button key={position} aria-pressed={draft.position===position} disabled={draft.size===1}
              onClick={()=>patch({position})}>{corners[position]}</button>)}</div>
        </>}
        <label className="vr-row vr-layer-option">
          <input data-help="layer-follow" type="checkbox" checked={!!draft.follow} onChange={e=>patch({follow:e.target.checked})}/>
          장면과 함께 이동
        </label>
        <small>{draft.follow?preview.index+1+'번 장면을 옮기면 같이 움직여요.':'장면을 옮겨도 작품의 '+seconds(start)+'에 시작해요.'}</small>
        {!image && <label className="vr-row vr-layer-option">
          <input type="checkbox" checked={!draft.volume} onChange={e=>{
            if(e.target.checked) setVolume(draft.volume)
            patch({volume:e.target.checked?0:volume})
          }}/>이 자료만 음소거
        </label>}
        {obscured && <p role="status">다른 화면과 겹쳐요. 크기나 위치를 바꿔 보세요.</p>}
        <p>{audio?'촬영 소리와 목소리도 함께 들려요.':image?'사진은 크기와 위치를 고를 수 있어요.':'겹친 영상은 처음에 소리가 꺼져 있어요.'}
          {' '}시작을 뒤로 옮기려면 먼저 길이를 줄여요.</p>
      </div>
    </div>
    {error && <p role="alert">{error}</p>}
    <div className="vr-actions">
      <button className="danger" data-help="layer-remove" onClick={()=>finish(layers.filter(l=>l.id!==layer.id))}><Trash2 size={18}/>빼기</button>
      <button className="outline" onClick={close}>취소</button>
      <button className="primary" data-help="layer-apply" disabled={!!warning} onClick={()=>finish(layers)}><Check size={18}/>적용</button>
    </div>
  </Dialog>
}
