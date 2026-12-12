import { useLayoutEffect, useRef, useState } from 'react'
import { Captions, Plus } from 'lucide-react'
import { sceneStart } from '../layers'
import type { Caption, Project } from '../types'
import { Dialog } from './common'
import './caption.css'

export type CaptionControls = {
  selected?: string
  select: (index: number, caption: Caption) => void
  edit: (index: number, caption: Caption, time: number) => void
  preview?: (caption?: Caption, time?: number) => void
  add: () => void
}

type Props = {
  project: Project
  captions?: CaptionControls
  readOnly: boolean
  pause: () => void
}

type Group = {index: number; from: number; to: number; items: Caption[]}
const positions = {top:'위', middle:'가운데', bottom:'아래'}
const byTime = (a: Caption, b: Caption) => a.from - b.from
const byPosition = (c: Caption) => Object.keys(positions).indexOf(c.position)

function groups(captions: Caption[], index: number) {
  const result: Group[] = []
  for (const c of [...captions].sort(byTime)) {
    const last = result.at(-1)
    if (last && c.from < last.to) {
      last.items.push(c)
      last.to = Math.max(c.to, last.to)
    } else result.push({index, from:c.from, to:c.to, items:[c]})
  }
  return result
}

function CaptionList({project, captions, group, close}: Pick<Props,'project'|'captions'> & {
  group?: Group; close: () => void
}) {
  const rows = group ? [{index:group.index,items:[...group.items].sort((a,b)=>byPosition(a)-byPosition(b))}]
    : project.scenes.map((s,index)=>({index,items:[...s.captions].sort(byTime)}))
  return <Dialog title={group ? '겹친 자막 ' + group.items.length + '개' : '자막 목록'} close={close}>
    <p>고칠 자막을 누르면 그 장면으로 이동해요.</p>
    <div className="vr-caption-list">
      {rows.map(({index,items}) => {
        const offset = sceneStart(project, index)
        return items.map(c =>
          <button key={c.id} aria-pressed={index === project.index && c.id === captions?.selected}
            onClick={() => { close(); captions?.select(index,c) }}>
            <span>{index+1}번 장면 · {seconds(offset+c.from)} ~ {seconds(offset+c.to)} · {positions[c.position]}</span>
            {c.text.trim() || '빈 자막'}
          </button>)
      })}
    </div>
  </Dialog>
}

export function CaptionActions({ project, captions, readOnly, pause }: Props) {
  const [open, setOpen] = useState(false)
  return <div className="vr-caption-actions">
    <button data-help="caption-list" disabled={!captions || !project.scenes.some(s=>s.captions.length)}
      onClick={() => { pause(); setOpen(true) }}><Captions size={17}/>자막 목록</button>
    <button data-help="caption-add" aria-label="자막 추가" disabled={readOnly || !captions} onClick={captions?.add}>
      <Plus size={18}/>
    </button>
    {open && <CaptionList project={project} captions={captions} close={()=>setOpen(false)}/>}
  </div>
}

type Grip = 'from' | 'clip' | 'to'

function adjust(c: Caption, grip: Grip, delta: number, length: number) {
  const { from, to } = c
  const clamp = (n: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, +n.toFixed(8)))
  const min = Math.min(.1, to - from)
  if (grip === 'from') return {...c, from:clamp(from + delta, 0, to - min)}
  if (grip === 'to') return {...c, to:clamp(to + delta, from + min, length)}
  const start = clamp(from + delta, 0, length - (to - from))
  return {...c, from:start, to:clamp(start + (to - from), 0, length)}
}

const labels = {from:'시작 조절', clip:'자막 이동', to:'끝 조절'}
const seconds = (time: number) => time.toFixed(1) + '초'

export function CaptionLane({ project, captions, readOnly, scale, pause, zoomTo, viewport }: Props & {
  scale: number; viewport?: number; zoomTo: (minScale: number) => void
}) {
  const active = project.scenes[project.index].captions.find(c => c.id === captions?.selected)
  const [expanded,setExpanded] = useState<Group>()
  const drag = useRef<{x: number; caption?: Caption}>(null)
  const [draft, setDraft] = useState<Caption>()
  const moved = useRef(false)
  const bar = useRef<HTMLDivElement>(null)
  function enlarge(c: Caption) {
    // Keep three 48px targets even on a long project. Sub-tenth clips also have the list.
    if ((c.to - c.from) * scale < 144) zoomTo(180 / Math.max(.1, c.to - c.from))
  }
  useLayoutEffect(() => {
    if (!active) return
    enlarge(active)
  }, [active?.id, active?.from, active?.to, viewport])
  useLayoutEffect(() => {
    if (!active || !bar.current) return
    const el = bar.current
    const frame = requestAnimationFrame(() => el.scrollIntoView({block:'nearest',inline:'nearest'}))
    return () => cancelAnimationFrame(frame)
  }, [active?.id, active?.from, active?.to, scale, viewport])
  function stop() {
    drag.current = null
    setDraft(undefined)
    captions?.preview?.()
  }
  function block(group: Group) {
    const {index,items} = group
    const c = items.find(item => item === active) ?? items[0]
    const selected = active === c
    const multiple = items.length > 1
    const current = selected ? (draft ?? c) : group
    const width = (current.to - current.from) * scale
    const offset = sceneStart(project, index)
    const handles = selected && (width >= 144 || !!draft)
    const text = (multiple ? items.length + '개 · ' : '') + (c.text.trim() || '빈 자막')
    const title = text + ' · ' + seconds(offset + current.from) + ' ~ ' + seconds(offset + current.to)
    function time(next: Caption, grip: Grip) {
      return grip === 'to' ? Math.max(next.from, +(next.to - .1).toFixed(8)) : next.from
    }
    function button(grip: Grip) {
      return <button data-help={'caption-' + grip} className={'vr-caption-' + grip} disabled={readOnly || !captions}
        aria-label={labels[grip] + ' · ' + title} aria-pressed={grip === 'clip' ? selected : undefined}
        onPointerDown={e => {
          if (!e.isPrimary || e.button !== 0) return
          moved.current = false
          if (!handles) return
          pause()
          e.currentTarget.setPointerCapture(e.pointerId)
          drag.current = {x:e.clientX}
        }}
        onPointerMove={e => {
          const d = drag.current
          if (!d || !e.currentTarget.hasPointerCapture(e.pointerId)) return
          const dx = e.clientX - d.x
          if (!moved.current && Math.abs(dx) < 5) return
          moved.current = true
          const next = adjust(c, grip, Math.round(dx / scale * 10) / 10, project.scenes[index].length)
          if (next.from === d.caption?.from && next.to === d.caption.to) return
          d.caption = next
          setDraft(next)
          captions?.preview?.(next,time(next,grip))
        }}
        onPointerUp={() => {
          const next = drag.current?.caption
          stop()
          if (next && (next.from !== c.from || next.to !== c.to)) captions?.edit(index, next, time(next, grip))
        }}
        onPointerCancel={stop}
        onClick={e => {
          if (moved.current && e.detail) return
          if (multiple && grip === 'clip') {
            pause()
            setExpanded(group)
          } else {
            enlarge(c)
            captions?.select(index,c)
          }
        }}>
        {grip === 'clip' && <span>{text}</span>}
      </button>
    }
    return <div className={'vr-caption-block' + (selected ? ' chosen' : '')}
      key={c.id} ref={selected ? bar : undefined}
      style={{left:(offset + current.from) * scale, width}}>
      {handles && button('from')}
      {button('clip')}
      {handles && button('to')}
    </div>
  }
  return <div className="vr-caption-lane" data-help="caption-lane">
    {!project.scenes.some(s=>s.captions.length) && <span>글이 나올 곳에서 자막을 넣어요</span>}
    {project.scenes.map((scene,index) => groups(scene.captions,index).map(block))}
    {expanded && <CaptionList project={project} captions={captions} group={expanded} close={()=>setExpanded(undefined)}/>}
  </div>
}
