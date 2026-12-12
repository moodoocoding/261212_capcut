import {useEffect, useLayoutEffect, useRef, useState, type ReactNode} from 'react'
import {BookOpen, X} from 'lucide-react'
import type {Topic} from '../types'

export type Help = (topic: Topic) => void
export const message = (err: unknown) => err instanceof Error && /[가-힣]/.test(err.message) ? err.message : '열 수 없어요. 파일과 기기 공간을 확인하고 다시 시도해요.'
export const date = (ms:number) => new Date(ms).toLocaleString('ko-KR', {month:'short', day:'numeric',hour:'numeric',minute:'2-digit'})
export const clock = (sec:number) => [Math.floor(sec/60),Math.floor(sec%60)].map(n => String(n).padStart(2,'0')).join(':')
export const safeName = (name:string) => name.trim().replace(/[<>:"/\\|?*\p{Cc}]/gu, '_').replace(/[. ]+$/, '') || '우리반 영상'

type DialogProps = {
  title:string; close?:()=>void; children:ReactNode; wide?:boolean; guide?:()=>void
}
export function Dialog({title, close, children, wide, guide}:DialogProps) {
  const dialog = useRef<HTMLDialogElement>(null)
  // Close before React removes the element so the browser restores the opener’s focus.
  useLayoutEffect(() => {
    const el=dialog.current!
    el.showModal()
    return () => el.close()
  }, [])
  return <dialog ref={dialog} data-help="modal" className={'vr-dialog'+(wide?' vr-wide':'')} aria-label={title}
    onCancel={e => {e.preventDefault(); e.stopPropagation(); close?.()}}>
    <div className="vr-row vr-heading">
      <h2>{title}</h2>
      {guide && <button onClick={guide} aria-label="따라 하기"><BookOpen size={21}/></button>}
      {close && <button aria-label="닫기" onClick={close}><X/></button>}
    </div>
    {children}
  </dialog>
}

export function useObjectURL(blob?: Blob) {
  const [url, setURL] = useState('')
  useEffect(() => {
    const src = blob ? URL.createObjectURL(blob) : ''
    setURL(src)
    return () => { if (src) URL.revokeObjectURL(src) }
  }, [blob])
  return url
}
