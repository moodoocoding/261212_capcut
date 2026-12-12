import {useEffect, useLayoutEffect, useRef, useState} from 'react'
import {ArchiveRestore, BookOpen, CheckCircle2, ChevronRight, Clapperboard, History, Plus, Tablet, Trash2, Video} from 'lucide-react'
import {deleteProject, listProjects, loadProject, lock, MissingMedia, offlineReady, readAsset, remainingSpace, restore} from '../store'
import {newProject, type Asset, type Notify, type Project} from '../types'
import type {Active} from '../App'
import {clock, date, Dialog, message, type Help} from './common'
import {availableName} from './session'
import {example, examples} from './examples'
import {PickScenes, Studios, type Pick} from './Pickers'
import {DeviceCheck} from './DeviceCheck'
import './home.css'

type Card = Awaited<ReturnType<typeof listProjects>>[number]
type Mode = 'device'|'free'|'news'|'delete'|'restore'|'busy'|'error'|MissingMedia
function Art({id}:{id:string}) {
  return <svg aria-hidden="true"><use href={'/art.svg#'+id}/></svg>
}

export function Home({open, notify, help}:{open:(work:Active)=>void; notify:Notify; help:Help}) {
  const [cards, setCards] = useState<Card[]>([])
  const [ready,setReady]=useState(false)
  const [mode,setMode]=useState<Mode|undefined>(()=>location.hash==='#device-check'?'device':undefined)
  const [gallery,setGallery]=useState(false)
  const [deletedIndex,setDeletedIndex]=useState<number>()
  const nextFocus=useRef<HTMLButtonElement>(null)
  useLayoutEffect(()=>{
    if (deletedIndex!==undefined) nextFocus.current?.focus()
  },[deletedIndex])
  useEffect(()=>{
    if (mode) setDeletedIndex(undefined)
  },[mode])
  function showGallery(show:boolean) {
    setDeletedIndex(undefined)
    setGallery(show)
  }
  const [target,setTarget]=useState<Card>()
  const [error,setError]=useState('')
  const input = useRef<HTMLInputElement>(null)
  function close() {
    if(mode==='device' && location.hash==='#device-check') history.replaceState(history.state,'',location.pathname+location.search)
    setMode(undefined)
  }
  function fail(err:unknown) {
    if (err instanceof MissingMedia) {
      setMode(err)
      return
    }
    setError(message(err))
    setMode('error')
  }
  function refresh() {listProjects().then(setCards).catch(fail)}
  useEffect(()=>{
    refresh()
    offlineReady.then(setReady).catch(()=>{})
    const deviceLink=()=>setMode(current=>{
      if(!current && location.hash==='#device-check') return 'device'
      return current==='device' && !location.hash ? undefined : current
    })
    window.addEventListener('focus',refresh)
    window.addEventListener('hashchange',deviceLink)
    return ()=>{
      window.removeEventListener('focus',refresh)
      window.removeEventListener('hashchange',deviceLink)
    }
  },[])
  async function begin(source:string|(()=>Promise<Project>), sample=false, failures:string[]=[]) {
    setMode('busy')
    let release:(()=>void)|null=null
    try {
      const fresh=typeof source!=='string'
      let p:Project
      if (!fresh) {
        release=await lock(source)
        p=await loadProject(source)
      } else {
        p=await source()
        release=await lock(p.id)
        const names=(await listProjects()).map(c=>c.name)
        const name=availableName(p.name,names)
        if (name!==p.name) notify('같은 별칭이 있어 ‘'+name+'’으로 열었어요. 위에서 바꿀 수 있어요.')
        p={...p,name}
      }
      if (!release) notify('다른 탭에서 편집 중이라 여기서는 보기만 할 수 있어요.')
      else if (!fresh) notify(date(p.updated)+'에 저장한 작품을 열었어요.')
      open({project:p,release,fresh,example:sample,failures})
      window.scrollTo(0,0)
    } catch(err) {release?.(); fail(err)}
  }
  const pick:Pick=(scenes,failures)=>begin(async()=>newProject(scenes[0].news?'학교 뉴스 1':'우리 반 영상 1',scenes),false,failures)
  async function remove(card:Card) {
    setMode('busy')
    try {
      await deleteProject(card.id,card)
      setCards(all=>all.filter(item=>item.id!==card.id))
      close()
      setDeletedIndex(cards.findIndex(item=>item.id===card.id))
    } catch(err) {
      refresh()
      fail(err)
    }
  }
  function backupFile(file:File) {
    void begin(async()=>{
      if (!await remainingSpace(file.size)) throw Error('기기에 여유 공간을 만들고 다시 불러와요.')
      return restore(file)
    })
  }
  const tile=(card:Card,focus:boolean)=><div key={card.id} className="vr-tile">
    <button ref={focus?nextFocus:undefined} className="vr-tile-open" onClick={()=>begin(card.id)}>
      <span className="vr-photo">
        {card.thumb?<img src={card.thumb} alt=""/>:<Clapperboard size={45}/>}
        <span className="vr-duration">{clock(card.duration)}</span>
      </span>
      <strong>{card.name}</strong><small>{date(card.updated)} 저장 <span>장면 {card.count}개</span></small>
    </button>
    <button className="vr-delete" aria-label={card.name+' 삭제'} onClick={()=>{setTarget(card); setMode('delete')}}><Trash2 size={19}/></button>
  </div>
  const samples=(current:boolean)=><div className="vr-shelf">{examples.map((ex,i)=>
    <button key={ex.img} data-help={current?(i===1?'news-example':ex.img):undefined} className="vr-tile-open" onClick={()=>begin(()=>example(i),true)}>
      <span className="vr-photo">
        <img src={'/examples/'+ex.img+'.webp'} alt=""/>
        <span className="vr-duration">{clock(ex.duration)}</span>
        <span className="vr-sample">예시</span>
      </span>
      <strong>{ex.name}</strong><small>장면 {ex.count}개 · 열어서 고쳐 보기</small>
    </button>)}</div>
  function collection(expanded:boolean) {
    const current=gallery===expanded
    const deleted=current && deletedIndex!==undefined
    const visible=expanded ? cards : cards.slice(0,3)
    return <>
      <div className="vr-recent">
        <h2><History size={24}/>내 작품 <span>{cards.length}개</span></h2>
        {deleted ? <span role="status">작품을 지웠어요. {cards.length ? '내 작품 '+cards.length+'개가 남았어요.' : '예시 작품만 남았어요.'}</span>
          : !cards.length && <span>아직 저장한 작품이 없어요.</span>}
        <div className="vr-row">
          <button className="tint" ref={deleted&&!cards.length?nextFocus:undefined}
            data-help={current?'restore':undefined} aria-hidden={!current}
            onClick={()=>setMode('restore')}><ArchiveRestore size={19}/>백업 불러오기</button>
          {!expanded && <button data-help="resume" onClick={()=>showGallery(true)}>모두 보기<ChevronRight size={20}/></button>}
        </div>
      </div>
      {!!cards.length && <div className="vr-shelf">{visible.map((card,i)=>tile(card,deleted && i===Math.min(deletedIndex,visible.length-1)))}</div>}
      {(expanded || !cards.length) && <>
        <h2 className="vr-sample-title">예시 작품</h2>
        {samples(current)}
      </>}
    </>
  }
  return <>
    <header className="vr-header">
      <div className="vr-wrap vr-row vr-between vr-top">
        <div className="vr-brand vr-row"><Art id="brand"/>우리반 영상실</div>
        <button className="tint" data-help="help" onClick={()=>help('start')}><BookOpen size={22}/>따라 하기</button>
      </div>
    </header>
    <main className="vr-wrap vr-home">
      <h1>어떤 영상을 만들까요?<svg aria-hidden="true" viewBox="0 0 36 33"><path d="M5 16 8 6m5 14L24 9m-5 18 13-4" fill="none" stroke="#ffb31e" strokeWidth="4" strokeLinecap="round"/></svg></h1>
      <div className="vr-starts">
        <button className="vr-start" data-help="free" onClick={()=>setMode('free')}>
          <span><strong>자유 편집</strong>사진과 영상으로 나만의<br/>작품을 만들어요.</span>
          <span className="vr-go"><Plus size={23}/>새로 만들기</span><Art id="freeart"/>
        </button>
        <button className="vr-start vr-news" data-help="start-news" onClick={()=>setMode('news')}>
          <span><strong>뉴스 만들기</strong>스튜디오를 고르고<br/>앵커가 되어 봐요.</span>
          <span className="vr-go"><Video size={22}/>뉴스 시작하기</span><Art id="newsart"/>
        </button>
      </div>
      {collection(false)}
      <footer className="vr-row">
        <span className="vr-row">{ready?<CheckCircle2 size={17}/>:<Tablet size={17}/>}{ready?'오프라인 준비 완료 · ':''}이 기기의 같은 브라우저에서 이어 만들 수 있어요.</span>
        <button data-help="device" onClick={()=>setMode('device')}><Tablet size={17}/>기기 점검</button>
      </footer>
    </main>
    {mode==='device' && <DeviceCheck close={close}/>}
    {mode==='free' && <PickScenes pick={pick} close={close} news={()=>setMode('news')} help={help}/>}
    {mode==='news' && <Studios pick={pick} close={close} help={help}/>}
    {gallery && <Dialog title="이어서 만들기" close={()=>showGallery(false)} wide guide={()=>help('resume')}>
      {collection(true)}
      <p className="vr-note">기기를 돌려주기 전에 백업을 확인하고 내 작품을 지워요. 다운로드한 파일은 따로 정리해요.</p>
    </Dialog>}
    {mode instanceof MissingMedia && <Recover missing={mode} close={close} retry={()=>begin(mode.projectId)}
      backup={()=>setMode('restore')} next={result=>result instanceof MissingMedia ? setMode(result) : begin(async()=>result)}/>}
    {mode==='restore' && <Dialog title="백업 불러오기" close={close} guide={()=>help('backup')}>
      <p>편집용 백업(.vroom)을 골라요. 원본 자료와 편집 내용을 새 작품으로 열어요. 기존 작품은 그대로 남아요.</p>
      <input ref={input} type="file" hidden accept=".vroom,application/octet-stream" onChange={e=>{const f=e.target.files?.[0]; if(f) backupFile(f)}}/>
      <div className="vr-actions"><button className="primary" onClick={()=>input.current?.click()}>백업 파일 고르기</button></div>
    </Dialog>}
    {mode==='delete' && target && <Dialog title="작품을 지울까요?" close={close}>
      <div className="vr-row vr-prompt vr-delete-preview">
        {target.thumb && <img alt="" src={target.thumb}/>}
        <div><strong>{target.name}</strong><br/>{date(target.updated)} 저장</div>
      </div>
      <p>이 작품의 작업 사본, 녹음, 미리보기와 메모를 지워요. <strong>되돌릴 수 없어요.</strong></p>
      <p>갤러리 원본과 저장한 영상 파일, 백업은 남아요.</p>
      <div className="vr-actions"><button className="outline" onClick={close}>취소</button><button className="danger" onClick={()=>remove(target)}>작품 지우기</button></div>
    </Dialog>}
    {mode==='busy' && <Dialog title="작품을 준비하고 있어요"><p role="status">잠시만 기다려 주세요.</p></Dialog>}
    {mode==='error' && <Dialog title="확인해 주세요" close={close}><p role="alert">{error}</p>
      <div className="vr-actions"><button className="primary" onClick={close}>{gallery?'목록으로 돌아가기':'처음 화면으로'}</button></div></Dialog>}
  </>
}

const fileKinds = {
  image: ['사진','image/jpeg,image/png,image/webp'],
  video: ['영상','video/*'],
  audio: ['소리','audio/*,.wav,.mp3,.m4a,.ogg,.opus,.webm'],
}
function Recover({missing,close,retry,backup,next}:{
  missing:MissingMedia; close:()=>void; retry:()=>void; backup:()=>void; next:(result:MissingMedia|Project)=>void
}) {
  const input=useRef<HTMLInputElement>(null)
  const [kind,setKind]=useState<Asset['kind']>()
  const [busy,setBusy]=useState(false)
  const [error,setError]=useState('')
  const selected=missing.kinds.length===1 ? missing.kinds[0] : kind
  async function choose(file:File) {
    if (!selected) return
    setBusy(true)
    setError('')
    try {
      const asset=await readAsset(file)
      if (asset.kind!==selected) throw Error('자료 종류를 확인하고 '+fileKinds[selected][0]+' 파일을 골라 주세요.')
      const result=await missing.replace(asset)
      setKind(undefined)
      next(result)
    } catch(err) {setError(message(err))}
    finally {setBusy(false)}
  }
  return <Dialog title="빠진 자료가 있어요" close={busy?undefined:close}>
    <p>찾지 못한 파일이 {missing.count}개 남았어요. 아래 위치에 함께 쓸 파일을 골라요.</p>
    <p className="vr-prompt" role="status">{missing.locations.join(' / ')}</p>
    {missing.kinds.length>1 && <label>예전 작품이에요. 원래 자료 종류를 골라요.
      <select value={kind??''} onChange={e=>setKind(e.target.value as Asset['kind'])} disabled={busy}>
        <option disabled value="">종류 선택</option>
        {missing.kinds.map(k=><option key={k} value={k}>{fileKinds[k][0]}</option>)}
      </select>
    </label>}
    {selected && <strong>{fileKinds[selected][0]}{selected!=='image' && ' · '+Math.ceil(missing.seconds*100)/100+'초 이상'}</strong>}
    <p>모두 고르면 새 작품으로 열어요. 기존 작품은 그대로 남아요. 다시 시도하면 처음부터 골라요.</p>
    <input ref={input} type="file" hidden accept={selected && fileKinds[selected][1]}
      onChange={e=>{const file=e.target.files?.[0]; if(file) void choose(file); e.target.value=''}}/>
    {error && <p className="vr-error" role="alert">{error}</p>}
    <div className="vr-actions">
      <button disabled={busy} onClick={close}>취소</button>
      <button className="outline" disabled={busy} onClick={retry}>다시 시도</button>
      <button className="outline" disabled={busy} onClick={backup}>백업 불러오기</button>
      <button className="primary" disabled={busy||!selected} onClick={()=>input.current?.click()}>{busy?'확인 중…':'다른 파일 고르기'}</button>
    </div>
  </Dialog>
}
