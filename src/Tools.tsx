import { SoundPanel } from './SoundPanel'
import { useEffect, useMemo, useRef, useState } from 'react'
import { AlignCenter, Check, ImagePlus, Images, Newspaper, Replace, RotateCcw, Scissors, Type, FileText, Minus, Play, Plus, Trash2 } from 'lucide-react'
import { beforeTime, maxCaptions, newCaption, type Caption, type Controls, type Scene } from './types'
import { cutError, cutImpact, scriptCaptions, trimScene, type CutRange } from './edit'
import './tools.css'

type Panel = Controls & {
  captionTarget?: string
  captionOffset?: number
  captionSelected?: (id: string) => void
  captionRequest?: {id: string; focus?: boolean}
  preview?: (from: number, to: number) => void
}
type Props = Panel & {
  tab: 'cut' | 'captions' | 'sound' | 'media'
  draft?: CutRange
  setDraft: (range?: CutRange) => void
  applyCut: () => void
  split: () => void
  add: () => void
  replace: () => void
  remove: () => void
  only: boolean
  maxLength: number
  addTitle: () => void
  addNews: () => void
  practice?: boolean
  addAfter?: number
}

export function Tools(props: Props) {
  const levels = useRef(new Map<string, number>())
  return <div className="ed-tools" data-help={'tool-' + props.tab} key={props.scene.id}>
    {props.tab === 'captions' && <CaptionPanel {...props}/>}
    {props.tab === 'sound' && <SoundPanel {...props} levels={levels.current}/>}
    {props.tab === 'cut' && <CutPanel {...props}/>}
    {props.tab === 'media' && <MediaPanel {...props}/>}
  </div>
}

const seconds = (n: number) => n.toFixed(1) + '초'
const stepTime = (n: number, delta: number) => Math.round((n + delta) * 10) / 10

function TimeControl({ label, value, set, min, max, mark }: {
  label: string; value: number; set: (value: number) => void
  min: number; max: number; mark: () => void
}) {
  const start = label === '시작'
  return <div className="ed-mark">
    <button className="tint" data-help={start ? 'cut-from' : 'cut-to'} onClick={mark}>
      {start ? '여기서 시작' : '여기까지'}
    </button>
    <button className="outline" aria-label={label + ' 0.1초 앞당기기'} disabled={value <= min}
      onClick={() => set(Math.max(min, stepTime(value, -.1)))}><Minus size={18}/></button>
    <strong>{seconds(value)}</strong>
    <button className="outline" aria-label={label + ' 0.1초 늦추기'} disabled={value >= max}
      onClick={() => set(Math.min(max, stepTime(value, .1)))}><Plus size={18}/></button>
  </div>
}

function Script({ scene, update, cancel, apply }: Pick<Controls, 'scene' | 'update'> & {
  cancel: () => void; apply: (captions: Caption[]) => void
}) {
  const text = scene.scriptDraft ?? ''
  const lines = useMemo(() => scriptCaptions(text, scene.length), [text, scene.length])
  const replacing = scene.captions.length > 0
  const tooLong = lines.some(line => line.text.length > 72)
  const tooMany = lines.length > maxCaptions
  return <>
    <label className="ed-field">대본 내용
      <textarea autoFocus rows={4} placeholder={'한 줄에 한 문장씩 써요.\n빈 줄은 건너뛰어요.'} value={text}
        onChange={e => update({ ...scene, scriptDraft: e.target.value })} maxLength={3600} data-help="script-text"/>
    </label>
    <div className="ed-heading">미리 보기<span>{lines.length}개</span></div>
    {lines.length > 0 && <ol className="ed-script">
      {lines.map(c => <li key={c.id}><span>{seconds(c.from)} ~ {seconds(c.to)}</span>{c.text}</li>)}
    </ol>}
    {tooMany ? <p className="ed-warn">한 장면에 자막을 1,000개까지 넣을 수 있어요.</p>
      : tooLong ? <p className="ed-warn">한 줄에 72자까지 쓸 수 있어요. 긴 문장을 둘로 나눠요.</p>
      : lines.length > scene.length && <p className="ed-warn">글이 1초 안에 사라져요. 문장 수를 줄여 보세요.</p>}
    {replacing && <p>적용하면 이 장면의 자막 {scene.captions.length}개가 새 대본으로 바뀌어요.</p>}
    <div className="ed-actions">
      <button className="outline" onClick={cancel}>취소</button>
      <button className="primary" disabled={!lines.length || tooLong || tooMany} onClick={() => apply(lines)} data-help="script-apply">
        <Check size={20}/> 자막 {lines.length}개로 {replacing ? '바꾸기' : '만들기'}
      </button>
    </div>
  </>
}

const styles = { dark: '어두운 바탕에 흰 글씨', yellow: '어두운 바탕에 노란 글씨', white: '흰 바탕에 남색 글씨', blue: '파란 바탕에 흰 글씨' }
const positions = { bottom: '아래', middle: '가운데', top: '위' }
const sizes = { s: '작게', m: '보통', l: '크게' }

function Choices<T extends string>({ title, options, value, select, color }: {
  title: string; options: Record<T, string>; value: T; select: (next: T) => void; color?: boolean
}) {
  return <div className="ed-field" role="group" aria-label={title}>
    <span>{title}</span>
    <div className="ed-choices">
      {(Object.keys(options) as T[]).map(key => <button key={key} aria-pressed={value === key}
        aria-label={options[key]} className="outline" onClick={() => select(key)}>
        {color ? <span className={'ed-chip ed-' + key}>가</span> : options[key]}
      </button>)}
    </div>
  </div>
}

// A blank draft may contain an unfinished Korean syllable. Reopen it intact.
export function addCaption(scene: Scene, time: number, notify: Controls['notify']) {
  const { captions, length } = scene
  if (!beforeTime(time, length)) return notify('장면이 끝났어요. 재생 줄에서 글이 나올 곳을 먼저 골라요.')
  const blank = captions.find(c => !c.text.trim() && !beforeTime(time, c.from) && beforeTime(time, c.to))
  if (blank) return blank
  if (captions.length >= maxCaptions) return notify('한 장면에 자막을 1,000개까지 넣을 수 있어요.')
  let from = time
  const sorted = [...captions].sort((a, b) => a.from - b.from)
  for (const c of sorted) {
    if (beforeTime(from, c.from)) break
    if (beforeTime(from, c.to)) {
      if (!c.text.trim()) return c
      from = c.to
    }
  }
  // If this scene has no gap left, keep both texts editable at different heights.
  if (!beforeTime(from, length)) from = time
  else if (beforeTime(time, from)) notify('앞 자막이 끝나는 자리부터 넣었어요.')
  const next = sorted.find(c => beforeTime(from, c.from))
  return newCaption('', Math.min(from + 3, next?.from ?? length), from)
}

function CaptionPanel({ scene, time, update, seek, pause, notify, preview,
  captionTarget, captionOffset = 0, captionSelected, captionRequest }: Panel) {
  const { captions, length } = scene
  const [local, setLocal] = useState(captionTarget)
  const select = captionSelected ?? setLocal
  const selected = captionSelected ? captionTarget : local
  const [script, showScript] = useState(false)
  const box = useRef<HTMLTextAreaElement>(null)
  useEffect(() => {
    if (captionRequest) {
      showScript(false)
      if (captionRequest.focus) requestAnimationFrame(() => box.current?.focus())
    }
  }, [captionRequest])
  const current = captions.find(c => c.id === selected)
    ?? captions.find(c => c.from <= time && time < c.to) ?? captions[0]
  function choose(c: Caption) {
    select(c.id)
    seek(c.from)
  }
  function setAll(next: Caption[]) {
    pause()
    update({ ...scene, captions: next.sort((a, b) => a.from - b.from) })
  }
  function edit(changes: Partial<Caption>) {
    select(current.id)
    setAll(captions.map(c => c === current ? { ...c, ...changes } : c))
    if (time < current.from || time >= current.to) seek(current.from)
  }
  function add() {
    const c = addCaption(scene, time, notify)
    if (!c) return
    if (!captions.includes(c)) setAll([...captions, c])
    choose(c)
    requestAnimationFrame(() => box.current?.focus())
  }
  function changeTime(from: number, to: number, end = false) {
    if (to <= from) {
      notify('자막 끝이 시작보다 뒤에 오게 해요.')
      return
    }
    edit({ from, to })
    seek(end ? Math.max(from, to - .1) : from)
  }
  const buttons = <div className="ed-choices ed-caption-actions">
    <button className={current ? 'tint' : 'primary'} data-help="add-caption" onClick={add}>
      <Plus size={19}/>자막 넣기
    </button>
    <button className="outline" data-help="script" onClick={() => { pause(); showScript(true) }}>
      <FileText size={18}/>대본으로 만들기
    </button>
  </div>
  if (script) return <Script scene={scene} update={update} cancel={() => {
    if (scene.scriptDraft !== undefined) update({ ...scene, scriptDraft: undefined })
    showScript(false)
  }} apply={next => {
    update({ ...scene, captions: next, scriptDraft: undefined })
    choose(next[0])
    showScript(false)
  }}/>
  if (!current) return <>
    <div className="ed-intro"><AlignCenter size={28}/><strong>어떤 말을 넣을까요?</strong>
      <p>재생 줄에서 글이 나올 곳을 고르고<br/>‘자막 넣기’를 눌러요.</p></div>
    {buttons}
    <p>대본이 있으면 한 줄씩 자막으로 만들 수 있어요.</p>
  </>
  const { from, to, position, size } = current
  const others = captions.filter(c => c !== current)
  const isFree = (pos: Caption['position']) =>
    !others.some(c => c.from < to && c.to > from && c.position === pos && !!c.text.trim())
  const free = (Object.keys(positions) as Caption['position'][]).find(isFree)
  const rows = current.text.split('\n').reduce((n, s) => n + Math.max(1, Math.ceil(s.length / ({ s: 30, m: 23, l: 18 })[size])), 0)
  return <>
    <div className="ed-caption-main">
      <div className="ed-field">
        <div className="ed-heading">자막 내용<span>{current.text.length}/72</span><b>길이 {seconds(to - from)}</b></div>
        <textarea ref={box} value={current.text} onChange={e => edit({ text: e.target.value })}
          aria-label="자막 내용" data-help="caption-text" onFocus={pause} maxLength={72} rows={2} placeholder="여기에 자막을 써요."/>
      </div>
      <div className="ed-caption-times" data-help="caption-times">
        {(['시작', '끝'] as const).map((label, i) => {
          const value = i ? to : from
          const step = (delta: number) => {
            const next = Math.max(0, Math.min(length, +(value + delta).toFixed(8)))
            if (i) changeTime(from, next, true)
            else changeTime(next, to)
          }
          return <div key={label}>
            <span>{label}</span>
            <div>
              <button aria-label={label + ' 0.1초 앞당기기'} data-help={i ? 'caption-end-less' : 'caption-start-less'}
                disabled={i ? value - .1 <= from + 1e-8 : value <= 0} onClick={() => step(-.1)}><Minus size={18}/></button>
              <strong>{seconds(captionOffset + value)}</strong>
              <button aria-label={label + ' 0.1초 늦추기'} data-help={i ? 'caption-end-more' : 'caption-start-more'}
                disabled={i ? value >= length : value + .1 >= to - 1e-8} onClick={() => step(.1)}><Plus size={18}/></button>
            </div>
          </div>
        })}
      </div>
      <div className="ed-choices ed-caption-play">
        {preview && <button className="primary" data-help="caption-preview" onClick={() => preview(from, to)}><Play size={18}/>이 자막만 재생</button>}
        <button className="outline" aria-label="이 자막 빼기" onClick={() => {
          setAll(others)
          if (others.length) choose(others[0])
          notify('자막을 뺐어요. 되돌리기로 다시 넣을 수 있어요.')
        }}><Trash2 size={17}/>빼기</button>
      </div>
    </div>
    <p>자막 양끝을 끌거나 − / +로 0.1초씩 바꿔요.</p>
    {captions.length > 1 && <select value={current.id} aria-label="고칠 자막" onChange={e => {
      choose(captions.find(c => c.id === e.target.value)!)
    }}>
      {captions.map((c, i) => <option key={c.id} value={c.id}>
        {i + 1}번 · {seconds(captionOffset + c.from)} · {c.text || '새 자막'}
      </option>)}
    </select>}
    <div className="ed-caption-grid">
      <Choices title="글자 모양" color options={styles} value={current.style} select={style => edit({ style })}/>
      <Choices title="자막 위치" options={positions} value={position} select={position => edit({ position })}/>
      <Choices title="글자 크기" options={sizes} value={size} select={size => edit({ size })}/>
    </div>
    {rows > 2 && <p className="ed-warn">글이 두 줄을 넘을 수 있어요. 자막을 둘로 나눠 보세요.</p>}
    {!isFree(position) && <div className="ed-warn">
      자막이 겹쳐요. {free ? <button className="outline" onClick={() => edit({ position: free })}>빈 곳으로 옮기기</button>
      : '글이 나오는 시간을 바꿔요.'}
    </div>}
    {to - from < 1 && <p className="ed-warn">글이 1초 안에 사라져요. 시간을 늘려 보세요.</p>}
    <div className="ed-choices">
      <button className="tint" onClick={() => changeTime(time, to)}>여기서 시작</button>
      <button className="tint" onClick={() => changeTime(from, time, true)}>여기까지</button>
    </div>
    {buttons}
  </>
}

function CutPanel({ scene, time, update, pause, seek, preview, split, maxLength, notify, draft, setDraft, applyCut }: Props) {
  const { length, news } = scene
  const video = scene.media?.kind === 'video'
  const { from, to } = draft ?? { from: 0, to: length }
  const changed = from !== 0 || to !== length
  const cap = Math.min(30, Math.floor((maxLength + 1e-6) * 2) / 2)
  const remaining = to - from
  const error = cutError({from,to})
  const impact = cutImpact(scene, from, to)
  function resize(value: number) {
    pause()
    if (value < length && cutImpact(scene, 0, value)) return setDraft({ from: 0, to: value })
    if (value < length) update(trimScene(scene, 0, value), () => setDraft())
    else if (value > length) {
      const full = news && news.to === length && news.from < news.to
      update({ ...scene, length: value, news: full ? { ...news, to: value } : news }, () => setDraft())
    } else setDraft()
  }
  function set(start: number, end: number, at: number) {
    pause()
    setDraft(start === 0 && end === length ? undefined : { from: start, to: end })
    seek(at)
  }
  return <>
    <div className="ed-heading">{video ? '남길 구간' : '장면 길이'}
      <b>{error ? '시간 확인' : seconds(remaining)}</b>
    </div>
    {video ? <>
      <div className="ed-track" aria-hidden>
        <span style={{ left: (from / length * 100) + '%', width: Math.max(0, remaining / length * 100) + '%' }}/>
        <i style={{ left: (time / length * 100) + '%' }}/>
      </div>
      <p>{from > 0 ? '끝낼 곳에서 ‘여기까지’를 눌러요.' : '재생 줄에서 남길 부분의 시작을 골라요.'}</p>
      <TimeControl label="시작" value={from} min={0} max={length}
        set={v => set(v, to, v)} mark={() => set(time, to, time)}/>
      <TimeControl label="끝" value={to} min={0} max={length}
        set={v => set(from, v, v)} mark={() => set(from, time, time)}/>
    </> : <>
      <div className="ed-duration">
        <button className="outline" disabled={to <= .5} aria-label="0.5초 줄이기"
          onClick={() => resize(Math.max(.5, Math.round(to * 2 - 1) / 2))}><Minus size={18}/></button>
        <input type="range" aria-label="장면 길이" aria-valuetext={seconds(to)} min="0.5" max={cap} step="0.5" value={to}
          disabled={cap <= .5} onChange={e => resize(+e.target.value)}/>
        <button className="outline" disabled={to >= cap} aria-label="0.5초 늘리기"
          onClick={() => resize(Math.min(cap, Math.round(to * 2 + 1) / 2))}><Plus size={18}/></button>
      </div>
      <p>0.5초부터 30초까지 0.5초씩 조절해요.
        {cap < 30 && ' 작품이 3분을 넘으면 더 늘릴 수 없어요.'}</p>
    </>}
    {error ? <p className="ed-warn">{error}</p>
      : impact && <p className="ed-warn">{impact} 중 남길 구간 밖의 내용은 함께 잘려요.</p>}
    {(video || changed) && <>
      <div className="ed-choices">
        <button className="outline" onClick={() => set(0, length, 0)}><RotateCcw size={17}/>전체 사용</button>
        {preview && <button className="outline" disabled={!!error} onClick={() => preview(from, to)}><Play size={16}/>미리 보기</button>}
      </div>
      <div className="ed-actions">
        <button className="outline" onClick={() => set(0, length, time)} disabled={!changed}>취소</button>
        <button className="primary" data-help="cut-apply" onClick={applyCut} disabled={!changed || !!error}>
          <Check size={19}/>적용
        </button>
      </div>
    </>}
    <button className="tint" data-help="split" onClick={() => {
      if (changed) notify('먼저 남길 구간을 적용하거나 취소해요.')
      else split()
    }}><Scissors size={18}/>여기서 나누기</button>
    <p>나눌 곳 앞뒤에 0.5초씩은 남겨요.</p>
  </>
}

const palette = [
  ['#274fc6', '파랑'], ['#18233e', '남색'], ['#137367', '초록'],
  ['#8246af', '보라'], ['#f9d584', '노랑'], ['#ffe0dc', '분홍']
]

function MediaPanel({ scene, add, addAfter, remove, addNews, addTitle, replace, pause, update, only }: Props) {
  const title = !scene.media && !scene.news
  return <>
    {title && <>
      <label className="ed-field">글 화면 내용
        <textarea value={scene.label} rows={2} placeholder="제목을 써요." maxLength={48} onFocus={pause}
          onChange={e => update({ ...scene, label: e.target.value })}/>
      </label>
      <div className="ed-field">
        배경색
        <div className="ed-palette">
          {palette.map(([color, label]) => <button key={color} className="outline"
            aria-label={label} aria-pressed={scene.background === color}
            onClick={() => update({ ...scene, background: color })}>
            <span style={{ backgroundColor: color }}/>
          </button>)}
        </div>
      </div>
    </>}
    {!title && <>
      <div className="ed-heading">이 장면의 자료</div>
      <button className="tint" onClick={replace}><Replace size={18}/>{scene.media ? '자료 바꾸기' : '내 영상 넣기'}</button>
    </>}
    <label className="ed-field">자료 출처
      <input value={scene.credit} onFocus={pause} maxLength={100} placeholder="예) 우리 모둠이 직접 찍음"
        onChange={e => update({ ...scene, credit: e.target.value })}/>
    </label>
    <div className="ed-heading ed-line">{addAfter ? addAfter + '번 장면 뒤에 추가' : '장면 추가'}</div>
    <button className="primary" onClick={add}><Images size={19}/>사진·영상 추가</button>
    <div className="ed-choices">
      <button className="outline" onClick={addTitle}><Type size={19}/>글 화면 추가</button>
      <button className="outline" onClick={addNews}><Newspaper size={19}/>뉴스 꾸미기</button>
    </div>
    {title && <button className="outline" onClick={replace}><ImagePlus size={18}/>사진·영상으로 바꾸기</button>}
    {!only && <button className="danger" onClick={remove}><Trash2 size={18}/>이 장면 빼기</button>}
  </>
}
