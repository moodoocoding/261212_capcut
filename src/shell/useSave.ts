import {useCallback, useEffect, useRef, useState} from 'react'
import type {Project} from '../types'
import {saveProject} from '../store'
import {message} from './common'
import {Saves} from './session'

// Use the last committed project as the status source. Edits made during
// an active write remain pending. Never show the earlier write as their result.
export function useSave(initial:Project, fresh:boolean, readOnly:boolean) {
  const [queue]=useState(()=>new Saves(saveProject))
  const [saved,setSaved]=useState(fresh?0:initial.updated)
  const [error,setError]=useState('')
  const latest=useRef(initial)
  const timer=useRef<number>(undefined)
  const revision=useRef(0)
  const pending=useRef(false)
  const flush=useCallback(async(project:Project)=>{
    if (readOnly) return
    window.clearTimeout(timer.current)
    timer.current=undefined
    const id=++revision.current
    const updated=Date.now()
    pending.current=true
    setSaved(0)
    setError('')
    try {
      await queue.write({...project,updated})
      if (id!==revision.current) return false
      pending.current=false
      setSaved(updated)
      return true
    } catch(err) {
      if (id===revision.current) setError(message(err))
      return false
    }
  },[queue,readOnly])
  const schedule=useCallback((p:Project)=>{
    if (readOnly) return
    latest.current=p
    ++revision.current
    pending.current=true
    setSaved(0)
    if (timer.current===undefined) timer.current=window.setTimeout(()=>flush(latest.current),350)
  },[flush,readOnly])
  useEffect(()=>{
    if (fresh) schedule(initial)
    const warn=(e:BeforeUnloadEvent)=>{
      if (!pending.current) return
      e.preventDefault()
      e.returnValue=true
    }
    const persist=()=>{
      if (document.hidden && timer.current!==undefined) void flush(latest.current)
    }
    window.addEventListener('beforeunload',warn)
    document.addEventListener('visibilitychange',persist)
    return ()=>{
      window.clearTimeout(timer.current)
      window.removeEventListener('beforeunload',warn)
      document.removeEventListener('visibilitychange',persist)
    }
  },[initial,fresh,schedule,flush])
  return {saved,error,flush,schedule}
}
