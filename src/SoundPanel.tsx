import { useEffect, useMemo, useRef, useState } from 'react'
import { Check, Mic, Play, RotateCcw, Square, Trash2, Volume2, VolumeX } from 'lucide-react'
import type { Asset, Controls } from './types'
import { Player } from './Player'
import { newProject } from './types'
import { readAsset } from './store'

type SoundProps = Controls & {
  practice?: boolean
  levels: Map<string, number>
  preview?: (from: number, to: number) => void
}

function Level({ name, value, change, levels, id }: {
  name: string; value: number; change: (n: number) => void
  levels: Map<string, number>; id: string
}) {
  const percent = Math.round(value * 100)
  function set(n: number) {
    if (value > 0) levels.set(id, value)
    change(n)
  }
  return <div className="ed-field" role="group" aria-label={name + ' 조절'}>
    <div className="ed-heading">{name}<b>{percent}%</b></div>
    <div className="ed-volume">
      <input type="range" aria-label={name} min="0" max="100" value={percent}
        onChange={e => set(+e.target.value / 100)}/>
      <button className="outline" onClick={() => set(value > 0 ? 0 : (levels.get(id) ?? 1))}>
        {value > 0 ? <><VolumeX size={18}/>소리 끄기</> : <><Volume2 size={18}/>소리 켜기</>}
      </button>
    </div>
  </div>
}

// Practice uses a generated sound so it never requests a real microphone.
async function practiceAudio() {
  const context = new AudioContext()
  const tone = context.createOscillator()
  const volume = context.createGain()
  const speaker = context.createMediaStreamDestination()
  tone.frequency.value = 520
  volume.gain.value = .12
  tone.connect(volume).connect(speaker)
  tone.start()
  return { stream: speaker.stream, release: () => { tone.stop(); void context.close() } }
}

async function microphone() {
  const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
  return { stream, release: () => {} }
}

type Mode = 'idle' | 'waiting' | 'preparing' | 'countdown' | 'starting' | 'recording' | 'loading' | 'listen' | 'replaying' | 'failed'
type Session = { begin: () => void; stop: () => void; fail: () => void }
export function SoundPanel({ scene, layers, pause, seek, update, notify, practice, levels, preview }: SoundProps) {
  const { voice, length } = scene
  const [mode, setMode] = useState<Mode>('idle')
  const [count, setCount] = useState(3)
  const [elapsed, setElapsed] = useState(0)
  const [problem, setProblem] = useState('')
  const [take, setTake] = useState<Asset>()
  const dialog = useRef<HTMLDialogElement>(null)
  const session = useRef<Session | null>(null)

  // A single muted scene keeps the original trim, captions and news overlays.
  // The editor's scene and any previous take are untouched until confirmation.
  const project = useMemo(() => ({...newProject('목소리 녹음', [{
    ...scene, volume: 0, voice: take, voiceVolume: 1, voiceOffset: 0,
    voiceLength: undefined, length: take ? Math.min(length, take.duration) : length,
  }]), layers: layers?.filter(l => l.media.kind !== 'audio').map(l => ({...l, volume: 0}))}),
  [scene, take, length, layers])
  const duration = project.scenes[0].length
  const reviewing = mode === 'listen' || mode === 'replaying'
  const running = mode === 'starting' || mode === 'recording' || mode === 'replaying'
  const showVideo = running || reviewing || mode === 'preparing' || mode === 'countdown'

  useEffect(() => {
    if (mode !== 'countdown') return
    const timer = window.setTimeout(() => {
      if (!session.current) return
      if (count > 1) setCount(count - 1)
      else setMode('starting')
    }, 1000)
    return () => clearTimeout(timer)
  }, [mode, count])

  function cancel() {
    const previous = session.current
    session.current = null
    previous?.stop()
    setTake(undefined)
    setMode('idle')
    dialog.current?.close()
  }

  useEffect(() => {
    function interrupt() {
      if (dialog.current?.open) cancel()
    }
    const hide = () => { if (document.hidden) interrupt() }
    window.addEventListener('pagehide', interrupt)
    document.addEventListener('visibilitychange', hide)
    return () => {
      window.removeEventListener('pagehide', interrupt)
      document.removeEventListener('visibilitychange', hide)
      const previous = session.current
      session.current = null
      previous?.stop()
    }
  }, [])

  async function start() {
    pause()
    setTake(undefined)
    setElapsed(0)
    setCount(3)
    setProblem('')
    setMode('waiting')
    if (!dialog.current?.open) dialog.current?.showModal()
    const token: Session = { begin: () => {}, stop: () => {}, fail }
    session.current = token
    function fail() {
      if (session.current !== token) return
      session.current = null
      token.stop()
      setProblem('마이크 사용을 허용하고 다시 시도해요. 자막으로 설명해도 좋아요.')
      setMode('failed')
    }
    try {
      if (typeof MediaRecorder === 'undefined') throw new Error()
      const { stream, release } = await (practice ? practiceAudio() : microphone())
      let end = 0
      function close() {
        window.clearTimeout(end)
        stream.getTracks().forEach(t => t.stop())
        release()
      }
      if (session.current !== token) return close()
      token.stop = close
      const track = stream.getAudioTracks()[0]
      if (!track || track.readyState === 'ended') return fail()
      track.onended = fail
      const mimeType = ['audio/webm;codecs=opus', 'audio/mp4', 'audio/ogg;codecs=opus']
        .find(type => MediaRecorder.isTypeSupported(type))
      const recorder = new MediaRecorder(stream, mimeType ? { mimeType } : {})
      const chunks: Blob[] = []
      token.stop = () => {
        if (recorder.state !== 'inactive') recorder.stop()
        close()
        token.stop = () => {}
        if (session.current === token) setMode('loading')
      }
      recorder.ondataavailable = e => { if (e.data.size) chunks.push(e.data) }
      recorder.onerror = fail
      recorder.onstop = async () => {
        if (session.current !== token) return
        token.stop()
        try {
          const clip = await readAsset(new Blob(chunks, { type: recorder.mimeType }))
          if (session.current !== token) return
          session.current = null
          setElapsed(0)
          setTake(clip)
          setMode('listen')
        } catch { fail() }
      }
      token.begin = () => {
        if (session.current !== token) return
        try {
          recorder.start()
          setMode('recording')
          // The microphone also stops if the browser suspends animation frames.
          end = window.setTimeout(token.stop, length * 1000)
        } catch { fail() }
      }
      setMode('preparing')
    } catch { fail() }
  }

  function playbackError(message: string) {
    session.current?.fail()
    setProblem(message)
    setMode('failed')
  }
  function endPlayback() {
    if (reviewing) {
      setElapsed(0)
      setMode('listen')
    } else session.current?.stop()
  }
  return <>
    {scene.media?.kind === 'video' && <Level name="촬영 소리" value={scene.volume} levels={levels}
      id={scene.id} change={volume => update({ ...scene, volume })}/>}
    {voice && <Level name="내 목소리" value={scene.voiceVolume} levels={levels}
      id={scene.id + '-voice'} change={voiceVolume => update({ ...scene, voiceVolume })}/>}
    {!voice && <div className="ed-intro"><Mic size={27}/><strong>목소리로 설명해 볼까요?</strong>
      <p>3, 2, 1 뒤에 장면을 보며 말해요.<br/>{length.toFixed(1)}초 뒤에 저절로 멈춰요.</p></div>}
    {voice && preview && <button className="tint" onClick={() => preview(0, length)}>
      <Play size={18}/>이 장면 다시 듣기
    </button>}
    <button className="primary" onClick={start} data-help="voice"><Mic size={19}/>{voice ? '다시 녹음' : '내 목소리 녹음'}</button>
    {voice && <button className="danger" onClick={() => {
      update({ ...scene, voice: undefined, voiceOffset: 0, voiceLength: undefined, voiceVolume: 1 })
      notify('녹음을 뺐어요. 되돌리기로 다시 넣을 수 있어요.')
    }}><Trash2 size={18}/>녹음 빼기</button>}
    <dialog aria-label="내 목소리 녹음" className="ed-recorder" ref={dialog}
      onCancel={e => { e.preventDefault(); e.stopPropagation(); cancel() }}>
      <header>
        <strong><Mic size={22}/>{practice ? '연습용 소리로 녹음해요' : '내 목소리 녹음'}</strong>
        <span role="status" className={mode === 'recording' ? 'ed-live' : ''}>
          {mode === 'recording' && <>녹음 중 · {Math.max(0, length - elapsed).toFixed(1)}초 남음</>}
          {mode === 'countdown' && '잠시 후 시작해요'}
          {mode === 'replaying' && '다시 듣는 중'}
          {mode === 'listen' && '녹음한 시간 ' + duration.toFixed(1) + '초'}
        </span>
      </header>
      {showVideo && <>
        <div className="ed-film">
          <Player project={project} playing={running}
            onReady={() => { if (mode === 'preparing' && session.current) setMode('countdown') }}
            onStart={() => { if (!reviewing) session.current?.begin() }}
            onTime={(_, time) => setElapsed(time)} onEnd={endPlayback} notify={playbackError}/>
          {mode === 'countdown' && <div className="ed-count" aria-live="assertive">
            <b key={count} data-help="voice-count">{count}</b>
            <span>숫자가 사라지면 말해요</span>
          </div>}
        </div>
        <progress value={elapsed} max={duration} aria-label={reviewing ? '다시 듣는 위치' : '녹음한 시간'}/>
      </>}
      {mode === 'waiting' && <p role="status">마이크를 준비하고 있어요.</p>}
      {mode === 'loading' && <p role="status">녹음을 확인하고 있어요.</p>}
      {mode === 'failed' && <p role="alert">{problem}</p>}
      {reviewing && <p>장면과 내 목소리를 함께 확인해요. {voice && '사용하면 이전 녹음이 바뀌어요.'}</p>}
      <footer>
        <button className="outline" onClick={cancel}>취소</button>
        {mode === 'failed' && <button className="primary" onClick={start}>다시 시도</button>}
        {mode === 'recording' && <button className="ed-stop" data-help="voice-stop" onClick={() => session.current?.stop()}>
          <Square size={16} fill="currentColor"/>멈춤
        </button>}
        {reviewing && take && <>
          <button className="outline" onClick={start}><RotateCcw size={18}/>다시 녹음</button>
          {mode === 'replaying'
            ? <button className="tint" onClick={endPlayback}><Square size={16} fill="currentColor"/>듣기 멈춤</button>
            : <button className="tint" onClick={() => setMode('replaying')}><Play size={18}/>다시 듣기</button>}
          <button className="primary" data-help="voice-apply" onClick={() => {
            if (update({ ...scene, voice: take, voiceOffset: 0, voiceLength: undefined, voiceVolume: 1 }) !== false) seek(0)
            cancel()
          }}><Check size={18}/>이 녹음 사용</button>
        </>}
      </footer>
    </dialog>
  </>
}
