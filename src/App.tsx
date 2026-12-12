import {useCallback, useEffect, useState} from 'react'
import {Guide} from './Guide'
import {Home} from './shell/Home'
import {Editor} from './shell/Editor'
import type {Project, Topic} from './types'

export type Active = {project:Project; release:(()=>void)|null; fresh:boolean; example?:boolean; failures?:string[]}

export function App() {
  const [active, setActive] = useState<Active>()
  const [guide, help] = useState<Topic>()
  const [notice, setNotice] = useState<{text:string}>()
  const notify = useCallback((text:string) => setNotice({text}), [])
  useEffect(() => {
    const id = setTimeout(() => setNotice(undefined), 4500)
    return () => clearTimeout(id)
  }, [notice])
  function home() {
    active?.release?.()
    setNotice(undefined)
    setActive(undefined)
    window.scrollTo(0,0)
  }
  return <>
    {active
      ? <Editor active={active} home={home} help={help} notify={notify}/>
      : <Home open={setActive} help={help} notify={notify}/>}
    {notice && <div className="vr-toast" role="status">{notice.text}</div>}
    {guide && <Guide topic={guide} onClose={() => help(undefined)}/>}
  </>
}
