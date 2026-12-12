import { useEffect, useRef, useState } from 'react'
import { Check, Mic, Play, RotateCcw, Square, Trash2, Volume2, VolumeX } from 'lucide-react'
import type { Asset, Controls } from './types'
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

function Listen({ asset }: { asset: Asset }) {
  const audio = useRef<HTMLAudioElement>(null)
  useEffect(() => {
    const el = audio.current!
    const url = URL.createObjectURL(asset.blob)
    el.src = url
    return () => {
      el.pause()
      URL.revokeObjectURL(url)
    }
  }, [asset])
  return <audio aria-label="녹음 다시 듣기" controls controlsList="nodownload" ref={audio}/>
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

type Mode = 'idle' | 'waiting' | 'recording' | 'loading' | 'listen' | 'failed'
export function SoundPanel({ scene, pause, seek, update, notify, practice, levels, preview }: SoundProps) {
  const { voice, length } = scene
  const [mode, setMode] = useState<Mode>('idle')
  const [left, setLeft] = useState(length)
  const [take, setTake] = useState<Asset>()
  const dialog = useRef<HTMLDialogElement>(null)
  const session = useRef<{ stop: () => void } | null>(null)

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
      if (session.current) cancel()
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
    setMode('waiting')
    if (!dialog.current?.open) dialog.current?.showModal()
    const token: { stop: () => void } = { stop: () => {} }
    session.current = token
    function fail() {
      if (session.current !== token) return
      session.current = null
      token.stop()
      setMode('failed')
    }
    try {
      if (typeof MediaRecorder === 'undefined') throw new Error()
      const { stream, release } = await (practice ? practiceAudio() : microphone())
      let timer = 0
      let end = 0
      function close() {
        window.clearInterval(timer)
        window.clearTimeout(end)
        stream.getTracks().forEach(t => t.stop())
        release()
      }
      if (session.current !== token) return close()
      token.stop = close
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
          setTake(clip)
          setMode('listen')
        } catch { fail() }
      }
      recorder.start()
      setMode('recording')
      setLeft(length)
      const startTime = performance.now()
      timer = window.setInterval(() => setLeft(Math.max(0, length - (performance.now() - startTime) / 1000)), 100)
      end = window.setTimeout(() => token.stop(), length * 1000)
    } catch { fail() }
  }
  return <>
    {scene.media?.kind === 'video' && <Level name="촬영 소리" value={scene.volume} levels={levels}
      id={scene.id} change={volume => update({ ...scene, volume })}/>}
    {voice && <Level name="내 목소리" value={scene.voiceVolume} levels={levels}
      id={scene.id + '-voice'} change={voiceVolume => update({ ...scene, voiceVolume })}/>}
    {!voice && <div className="ed-intro"><Mic size={27}/><strong>목소리로 설명해 볼까요?</strong>
      <p>장면 처음부터 {length.toFixed(1)}초 동안 녹음해요.<br/>끝까지 가면 저절로 멈춰요.</p></div>}
    {voice && preview && <button className="tint" onClick={() => preview(0, length)}>
      <Play size={18}/>이 장면 다시 듣기
    </button>}
    <button className="primary" onClick={start} data-help="voice"><Mic size={19}/>{voice ? '다시 녹음' : '내 목소리 녹음'}</button>
    {voice && <button className="danger" onClick={() => {
      update({ ...scene, voice: undefined, voiceOffset: 0, voiceLength: undefined, voiceVolume: 1 })
      notify('녹음을 뺐어요. 되돌리기로 다시 넣을 수 있어요.')
    }}><Trash2 size={18}/>녹음 빼기</button>}
    <dialog aria-label="내 목소리 녹음" className="ed-recorder" ref={dialog} onCancel={cancel}>
      <div className="ed-field">
        <strong>{practice ? '연습용 소리로 녹음해요' : '내 목소리 녹음'}</strong>
        {mode === 'waiting' && <p>마이크를 준비하고 있어요.</p>}
        {mode === 'loading' && <p>녹음을 확인하고 있어요.</p>}
        {mode === 'recording' && <>
          <div className="ed-left"><Mic size={20}/>녹음 중 · {left.toFixed(1)}초 남음</div>
          <progress value={length - left} max={length} aria-label="녹음한 시간"/>
          <button className="primary" onClick={() => session.current?.stop()}><Square size={16} fill="currentColor"/>멈춤</button>
        </>}
        {mode === 'failed' && <>
          <p role="alert">녹음하지 못했어요. 마이크 사용을 허용하고 다시 해 보세요. 자막으로 설명해도 좋아요.</p>
          <button className="primary" onClick={start}>다시 시도</button>
        </>}
        {mode === 'listen' && take && <>
          <p>들어 보고 골라요. {voice && '사용하면 이전 녹음이 바뀌어요.'}</p>
          <Listen asset={take}/>
          <button className="primary" onClick={() => {
            if (update({ ...scene, voice: take, voiceOffset: 0, voiceLength: undefined, voiceVolume: 1 }) !== false) seek(0)
            cancel()
          }}><Check size={18}/>이 녹음 사용</button>
          <button className="outline" onClick={start}><RotateCcw size={18}/>다시 녹음</button>
        </>}
        <button className="outline" onClick={cancel}>취소</button>
      </div>
    </dialog>
  </>
}
