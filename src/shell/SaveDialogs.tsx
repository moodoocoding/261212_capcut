import {useEffect, useMemo, useRef, useState} from 'react'
import {Archive, Download, Pencil, RotateCcw} from 'lucide-react'
import {listProjects, backup, remainingSpace} from '../store'
import {captionConflict} from '../edit'
import {duration, type Caption, type Project} from '../types'
import {availableName} from './session'
import {Dialog, message, date, clock, safeName, useObjectURL, type Help} from './common'

type Props = {project:Project; close:()=>void; help:Help}

export function Rename({project:p,close,apply}:{project:Project; close:()=>void; apply:(name:string)=>void}) {
  const [name,setName]=useState(p.name)
  const [issue,setIssue]=useState('')
  async function check() {
    try {
      const others=(await listProjects()).filter(card=>card.id!==p.id).map(card=>card.name)
      const next=availableName(name.trim(),others)
      if(next===name.trim()) apply(next)
      else {
        setName(next)
        setIssue('이미 있는 별칭이에요. ‘'+next+'’은 어때요?')
      }
    } catch(err) {setIssue(message(err))}
  }
  return <Dialog title="작품 별칭 바꾸기" close={close}>
    <p>실명 대신 다음 수업에 알아볼 수 있는 별칭을 써요.</p>
    <form onSubmit={e=>{e.preventDefault(); void check()}}>
      <input aria-label="작품 별칭" maxLength={100} value={name} onChange={e=>{setIssue('');setName(e.target.value)}}/>
      {issue && <p role="alert">{issue}</p>}
      <div className="vr-actions"><button className="outline" type="button" onClick={close}>취소</button>
        <button className="primary" disabled={!name.trim()}>적용</button></div>
    </form>
  </Dialog>
}

function Backup({project,help}:Pick<Props,'project'|'help'>) {
  const [blob,setBlob]=useState<Blob>()
  const [error,setError]=useState('')
  const [busy,setBusy]=useState(false)
  const url=useObjectURL(blob)
  async function prepare() {
    setBusy(true)
    try {setBlob(await backup(project))} catch(err) {setError(message(err))}
    finally {setBusy(false)}
  }
  return <div className="vr-prompt">
    <strong>다른 기기에서 이어서 고치려면</strong>
    <p>원본과 녹음이 든 백업 파일(.vroom)을 안전하게 보관해요. 새 기기에서는 최신 앱의 ‘백업 불러오기’로 열어요.</p>
    {error && <p className="vr-error">{error}</p>}
    <div className="vr-actions">
      {url?<a className="vr-button primary" download={safeName(project.name)+'.vroom'} href={url}><Download size={19}/>백업 파일 받기</a>:
        <button data-help="backup" className="outline" disabled={busy} onClick={prepare}><Archive size={19}/>{busy?'준비 중…':'편집용 백업 받기'}</button>}
      <button onClick={()=>help('backup')}>백업 따라 하기</button>
    </div>
  </div>
}

export function Finish({project,close,help,home,saved,error,flush,savingCut}:Props & {
  savingCut:boolean
  home:()=>void; saved:number; error:string; flush:(p:Project)=>Promise<boolean|undefined>
}) {
  const [step,setPhase]=useState<'check'|'writing'|'done'|'failed'|'auto'>(savingCut?'auto':error?'failed':'check')
  const phase=step==='auto' ? (error?'failed':saved?'done':'writing') : step
  async function save() {
    setPhase('writing')
    setPhase(await flush(project)?'done':'failed')
  }
  const done=phase==='done' && saved>0
  const failed=phase==='failed'
  const busy=phase==='writing'
  return <Dialog title={done?'이 기기에 저장했어요':busy?'저장하고 있어요':failed?'저장되지 않았어요':'저장하고 나가기'}
    close={busy?undefined:close} guide={()=>help('resume')}>
    {done?<><p><strong>{project.name}</strong> · {date(saved)}</p>
      <p>다음 시간에 같은 기기와 브라우저를 열고 ‘내 작품’에서 찾아요. 안 보이면 ‘모두 보기’를 눌러요.</p></>:
      failed?<p className="vr-error" role="alert">{error || '편집 내용이 바뀌었어요. 다시 저장해요.'}</p>:
      <p>‘{project.name}’에 쓰던 글과 멈춘 위치를 저장해요. 다음 시간에 이 기기에서 이어서 고칠 수 있어요.</p>}
    {!busy && <>
      <Backup project={project} help={help}/>
      <div className="vr-actions">
        <button className="outline" onClick={close}>{failed?'자료 줄이기':'계속 편집'}</button>
        {done?<button className="primary" onClick={home}>처음 화면으로</button>:
          <button className="primary" onClick={save}>{failed?'다시 시도':'적용하고 저장'}</button>}
      </div>
    </>}
  </Dialog>
}

export function Exporter({project:p,close,help,fix}:Props & {fix:(index:number,caption?:Caption)=>void}) {
  const [name,setName]=useState(safeName(p.name))
  const [ratio,progress]=useState<number>()
  const [result,setResult]=useState<Blob>()
  const [error,setError]=useState('')
  const task=useRef<AbortController|null>(null)
  const url=useObjectURL(result)
  const conflicts=useMemo(()=>p.scenes.map(captionConflict),[p.scenes])
  const total=duration(p)
  const mb=Math.ceil(total*.55)
  const format=result?.type.startsWith('video/mp4')?'MP4':'WebM'
  const invalid=safeName(name)!==name || !name.trim()
  useEffect(()=>{
    function visibility() {
      if (document.hidden && task.current) {
        task.current.abort()
        setError('화면을 벗어나 영상 만들기를 멈췄어요. 화면을 켜 두고 다시 시도해요.')
      }
    }
    document.addEventListener('visibilitychange',visibility)
    return ()=>{task.current?.abort();document.removeEventListener('visibilitychange',visibility)}
  },[])
  async function start() {
    if (task.current) return
    const controller=new AbortController()
    task.current=controller
    setError('')
    progress(0)
    try {
      if (!await remainingSpace(mb*2e6)) throw Error('여유 공간이 부족해요. 자료를 줄이거나 공간을 확보해요.')
      const {exportVideo}=await import('../export')
      const blob=await exportVideo(p,progress,controller.signal)
      if (!controller.signal.aborted) setResult(blob)
    } catch(err) {
      if (!controller.signal.aborted) setError(message(err))
    } finally {
      task.current=null
      progress(undefined)
    }
  }
  function cancel() {
    task.current?.abort()
    setError('영상 만들기를 취소했어요. 편집하던 작품은 그대로예요.')
  }
  return <Dialog title={result?'파일 준비됨':ratio!==undefined?'영상 만드는 중':'영상 파일 만들기'}
    close={ratio!==undefined?cancel:close} guide={ratio===undefined?()=>help('save'):undefined}>
    {result ? <>
      <p><strong>{name}.{format.toLowerCase()}</strong> · {clock(total)} · {result.size<1e6 ? Math.ceil(result.size/1000)+' KB' : (result.size/1e6).toFixed(1)+' MB'}</p>
      {format==='WebM' && <p className="vr-prompt">이 기기에서는 WebM 파일로 만들었어요. 발표할 때 Chrome에서 열어 보세요.</p>}
      {url && <video src={url} controls playsInline aria-label="완성 영상 확인"/>}
      <p>재생해 보고 ‘파일 받기’를 눌러요. 내 파일의 다운로드 폴더에서 파일을 열어 소리와 끝부분도 확인해요.</p>
      <div className="vr-actions">
        <button className="outline" onClick={close}>편집으로</button>
        {url && <a className="vr-button primary" href={url} download={name+'.'+format.toLowerCase()}><Download size={19}/>{format} 파일 받기</a>}
      </div>
    </> : ratio!==undefined ? <>
      <p>화면을 켜고 이곳에서 기다려요. 취소해도 작품은 남아요.</p>
      <div className="vr-row"><progress value={ratio} max={1} aria-label="영상 만들기 진행률"/> {Math.floor(ratio*100)}%</div>
      <div className="vr-actions"><button className="outline" onClick={cancel}>취소</button></div>
    </> : <>
      <label>발표용 파일 이름<input value={name} maxLength={100} onChange={e=>setName(e.target.value)}/></label>
      {invalid && <p className="vr-error">빈칸이나 특수 문자를 확인해요. <button onClick={()=>setName(safeName(name))}>이름 고치기</button></p>}
      <p>{clock(total)} · 720p · 약 {mb} MB · MP4 또는 WebM</p>
      <p className="vr-note">발표할 영상을 한 파일로 만들어요. 이 기기에서 이어서 고치려면 ‘저장하고 나가기’를 눌러요.</p>
      <div className="vr-prompt">
        <strong>발표 전에 확인해요</strong>
        {!!p.layers?.length && <p>추가한 영상과 음악도 사용할 수 있는 자료인지 확인해요.</p>}
        <p>얼굴·명찰·목소리 사용 허락을 받았나요? 자료 출처와 날짜, 뉴스 제목과 인터뷰 내용도 확인해요.</p>
        {conflicts.some(Boolean) && <div className="vr-review">
          <p>같은 자리에 자막이 겹쳐요. 글이 나오는 시간이나 위치를 바꿔요.</p>
          {conflicts.map((caption,i)=>caption &&
            <button key={caption.id} onClick={()=>fix(i,caption)}>{i+1}번 장면 겹친 자막 고치기</button>)}
        </div>}
        <details open={p.scenes.some(s=>s.news && (!s.news.source.trim() || !s.news.date.trim()))}>
          <summary>장면별 출처 확인과 고치기</summary>
          <div className="vr-review">{p.scenes.map((s,i)=>
            <button key={s.id} onClick={()=>fix(i)}><span>{i+1}번 · {s.news ? (s.news.source||'출처 없음')+' · '+(s.news.date||'날짜 없음') : s.credit || (s.media?'출처 없음':'글 화면')}</span><Pencil size={16}/>고치기</button>)}</div>
        </details>
      </div>
      {error && <p className="vr-error" role="alert">{error}</p>}
      <div className="vr-actions"><button className="outline" onClick={close}>계속 편집</button>
        <button className="primary" disabled={invalid} onClick={start}>{error?<><RotateCcw size={18}/>다시 시도</>:<><Download size={18}/>영상 만들기</>}</button></div>
    </>}
  </Dialog>
}
