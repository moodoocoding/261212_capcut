import {useEffect,useMemo,useRef,useState} from 'react'
import {Check,Clapperboard,Image,Layers,Music,Play,Plus,Radio,Square,Sticker,Volume2} from 'lucide-react'
import {duration,limit,maxDuration,newScene,type Asset,type Layer,type Project,type Scene} from '../types'
import {layerEnd,placeLayer,sceneStart} from '../layers'
import {newsScene} from '../newsRender'
import {remainingSpace} from '../store'
import {Dialog,message,useObjectURL,type Help} from './common'
import {libraryAsset,material,materials,sections,type MaterialId,type Section} from './libraryMedia'
import './library.css'

type Props={
  project:Project; close:()=>void; addScene:(scene:Scene)=>boolean; addLayer:(layer:Layer)=>boolean
  help?:Help;initial?:'visual'|'audio'|'scene'; lane?:1|2
}
const categories:Record<NonNullable<Props['initial']>|'all',Section[]>={
  all:['photo','background','sticker','fx','music'],visual:['sticker','photo'],
  audio:['fx','music'],scene:['photo','background']
}
const icons={photo:Image,background:Radio,sticker:Sticker,fx:Volume2,music:Music}
const seconds=(value:number)=>value.toFixed(Number.isInteger(value*10)?1:2)+'초'

// Render the actual sound envelope, not a generic pattern. All library sounds
// are mono PCM16 with a 44-byte WAV header.
async function envelope(blob:Blob) {
  const samples=new Int16Array(await blob.slice(44).arrayBuffer())
  return Array.from({length:56},(_,i)=>{
    let peak=0
    const stride=samples.length/56
    for(let j=Math.floor(i*stride);j<(i+1)*stride;j++) peak=Math.max(peak,Math.abs(samples[j]))
    return Math.round(4+76*Math.sqrt(peak/32768))
  })
}

type Source={asset?:Asset;wave?:number[];error?:string}
function useSources(section:Section) {
  const [sources,setSources]=useState<Partial<Record<MaterialId,Source>>>({})
  const [retry,setRetry]=useState(0)
  useEffect(()=>{
    let active=true
    async function load() {
      for(const item of materials) {
        const {id}=item
        if(!active) return
        if(item.section!==section || sources[id]?.asset) continue
        try {
          const asset=await libraryAsset(id)
          const wave=asset.kind==='audio'?await envelope(asset.blob):undefined
          if(active) setSources(prev=>({...prev,[id]:{asset,wave}}))
        } catch {
          if(active) setSources(prev=>({...prev,[id]:{error:'자료를 열 수 없어요. 다시 시도하거나 다른 자료를 골라요.'}}))
        }
      }
    }
    void load()
    return ()=>{active=false}
  },[section,retry])
  return {sources,reload:()=>setRetry(n=>n+1)}
}

function Listen({blob,done,failed}:{blob:Blob;done:()=>void;failed:()=>void}) {
  const src=useObjectURL(blob)
  const player=useRef<HTMLAudioElement>(null)
  useEffect(()=>{
    const audio=player.current
    return ()=>audio?.pause()
  },[src])
  return src?<audio ref={player} src={src} autoPlay onEnded={done} onError={failed}/>:null
}

function plan(p:Project,id:MaterialId,asset:Asset,append:boolean,template:boolean,lane?:1|2) {
  const item=material(id), {name,section}=item
  const credit='우리반 영상실 · 기본 자료함 v1 · '+name
  const total=duration(p)
  if(section==='background'||append&&section==='photo') {
    const studio=item.section==='background'&&item.studio
    const scene=template&&studio?newsScene(studio):newScene(asset)
    if(p.scenes.length>=limit||total+scene.length>maxDuration+1e-6)
      throw Error('장면은 20개, 작품은 3분까지 넣을 수 있어요. 먼저 작품을 줄여요.')
    const start=sceneStart(p,p.index+1)
    return {
      scene:{...scene,credit},
      summary:`${p.index+1}번 장면 뒤 · ${seconds(start)}부터 ${seconds(start+scene.length)}까지`,
      detail:`전체 ${seconds(total+scene.length)} · `+(scene.news?'제목과 역할을 고치고 촬영할 수 있어요.':`${scene.length}초짜리 그림을 이어 붙여요.`)
    }
  }
  const at=sceneStart(p,p.index)+p.time
  if(at>=total) throw Error('작품 끝이에요. 닫고 빨간 막대를 앞으로 옮겨요.')
  const follow=section==='fx'||section==='sticker'
  const layer=placeLayer(p,asset,at,{
    name,credit,lane,follow,sticker:section==='sticker',volume:section==='music' ? .18 : section==='fx' ? .45 : 0
  })
  const where=(asset.kind==='audio'?'소리 ':'화면 ')+layer.lane
  const shorter=layer.length<item.duration-.001
  return {
    layer,
    summary:`${where} · ${seconds(at)}부터 ${seconds(layerEnd(layer))}까지`,
    detail:(shorter?'작품 끝에 맞춰 줄여요. ':'')+(follow?`${p.index+1}번 장면을 따라가요.`:'장면을 옮겨도 시작 시간은 그대로예요.')
  }
}

export function Library({project,close,addScene,addLayer,initial,lane,help}:Props) {
  const [id,choose]=useState<MaterialId>(initial==='visual'?'badge':initial==='scene'?'school':'bell')
  const item=material(id)
  const {section}=item
  const audio=section==='fx'||section==='music'
  const [listening,setListening]=useState(false)
  const [append,setAppend]=useState(initial==='scene')
  const [template,setTemplate]=useState(false)
  const [error,setError]=useState('')
  const [busy,setBusy]=useState(false)
  const {sources,reload}=useSources(section)
  const source=sources[id]
  const asset=source?.asset
  const dest=useMemo<{summary?:string;detail?:string;scene?:Scene;layer?:Layer;error?:string}>(()=>{
    if(!asset) return {error:source?.error}
    try {return plan(project,id,asset,append,template,lane)}
    catch(err) {return {error:message(err)}}
  },[project,id,source,asset,append,template,lane])
  function select(key:MaterialId,listen=false) {
    setError('')
    setListening(listen)
    choose(key)
  }
  async function insert() {
    if(!asset||!dest.scene&&!dest.layer||busy) return
    setListening(false)
    setBusy(true)
    try {
      if(!dest.scene?.news && !await remainingSpace(asset.blob.size)) throw Error('기기에 저장할 공간이 부족해요. 저장 공간을 확인해요.')
      if(dest.scene?addScene(dest.scene):addLayer(dest.layer!)) close()
      else setError('자료를 넣지 못했어요. 시간과 작품의 길이를 확인해요.')
    } catch(err) {setError(message(err))}
    finally {setBusy(false)}
  }
  const guide=help&&!busy ? ()=>{
    setListening(false)
    help(audio?'bell':section==='sticker'?'stickers':section==='background'?'news':'photos')
  } : undefined
  return <Dialog wide title="기본 자료함" close={busy?undefined:close} guide={guide}>
    <div className="vr-library">
      <nav aria-label="자료 종류" data-help="library-tabs">
        {categories[initial??'all'].map(key=>{
          const Icon=icons[key]
          return <button key={key} aria-pressed={key===section} data-help={'library-tab-'+key}
            disabled={busy} onClick={()=>select(materials.find(m=>m.section===key)!.id)}>
            <Icon size={18}/>{sections[key]}
          </button>
        })}
      </nav>
      <div className={'vr-materials '+section} key={section} data-help="library-choices">
        {materials.filter(m=>m.section===section).map(m=>{
          const selected=m.id===id, playing=selected&&listening
          const src=sources[m.id]
          const tick=selected&&<b><Check size={16} strokeWidth={3}/></b>
          return <div key={m.id} className={selected?'picked':''}>
            {audio&&<button className="vr-library-thumb" disabled={busy||!src?.asset} data-help={'library-listen-'+m.id}
              aria-label={m.name+(playing?' 멈춤':' 미리 듣기')} onClick={()=>select(m.id,!playing)}>
              {src?.wave?.map((height,i)=><i key={i} style={{height:height+'%'}}/>)}
              {tick}
              <span className="vr-listen">
                {playing?<Square size={16} fill="currentColor"/>:<Play size={17}/>}
                {playing?'멈춤':'듣기'}
              </span>
            </button>}
            <button className="vr-material-pick" aria-label={m.name} aria-pressed={selected} data-help={'library-'+m.id}
              disabled={busy} onClick={()=>select(m.id)}>
              {!audio&&<span className="vr-library-thumb">
                {src?.asset?<img alt="" src={src.asset.thumb}/>:src?.error?'다시 시도':'준비 중…'}
                {tick}
              </span>}
              <span>{m.name}<small>{m.duration}초</small></span>
            </button>
          </div>
        })}
      </div>
      {listening&&asset&&<Listen key={id} blob={asset.blob} done={()=>setListening(false)}
        failed={()=>{setListening(false);setError('소리를 재생하지 못했어요. 다시 들어 보세요.')}}/>}
      {section==='photo'&&!initial&&<nav aria-label="사진 넣는 방법">
        <button disabled={busy} aria-pressed={!append} data-help="library-overlay" onClick={()=>setAppend(false)}>
          <Layers size={18}/>화면 위에 겹치기</button>
        <button disabled={busy} aria-pressed={append} data-help="library-append" onClick={()=>setAppend(true)}>
          <Clapperboard size={18}/>다음 장면으로</button>
      </nav>}
      {item.section==='background'&&item.studio&&<nav aria-label="뉴스 배경 넣는 방법">
        <button disabled={busy} aria-pressed={!template} data-help="library-still" onClick={()=>setTemplate(false)}>
          <Image size={18}/>배경 그림만 넣기</button>
        <button disabled={busy} aria-pressed={template} data-help="library-news" onClick={()=>setTemplate(true)}>
          <Radio size={18}/>뉴스 꾸러미로 시작</button>
      </nav>}
      <div className="vr-destination" data-help="library-destination">
        <div role="status">
          <strong>{item.name}</strong>
          {dest.summary&&<span>{dest.summary}</span>}
          {error||dest.error?<span className="vr-error">{error||dest.error}</span>:
            <span className="vr-note">{dest.detail??'자료를 준비하고 있어요…'}</span>}
        </div>
        {source?.error?<button className="outline" onClick={reload}>다시 시도</button>:
          <button className="primary" data-help="library-insert" disabled={!dest.summary||busy} onClick={insert}>
            <Plus size={18}/>{dest.scene?project.index+1+'번 뒤에 추가':'넣기'}
          </button>}
      </div>
    </div>
  </Dialog>
}
