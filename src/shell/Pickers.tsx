import {useEffect, useRef, useState} from 'react'
import {Images, Type, Tv} from 'lucide-react'
import {maxBytes} from '../media'
import {readAsset, remainingSpace} from '../store'
import {drawNews, newsScene} from '../newsRender'
import {limit, maxDuration, newScene, type Scene} from '../types'
import {Dialog, message, type Help} from './common'

export type Pick = (scenes:Scene[], failures?:string[])=>void
type PickerProps = {pick:Pick; close:()=>void; help:Help}

export function PickScenes({pick, close, help, news, slots=limit, seconds=maxDuration, replace=false, errors=[]}:
  PickerProps & {news:()=>void; slots?:number; seconds?:number; replace?:boolean; errors?:string[]}) {
  const input = useRef<HTMLInputElement>(null)
  const [loading, setLoading] = useState('')
  const [issues,setIssues] = useState(errors)
  async function load(files:File[]) {
    if (!files.length) return
    setLoading('자료를 확인하고 있어요.')
    const good: Scene[] = []
    const failed: string[] = []
    let size = 0, left = seconds
    for (const file of files) {
      setLoading(`자료를 여는 중이에요. ${good.length + failed.length + 1} / ${files.length}`)
      try {
        if (good.length >= slots) throw Error('장면을 20개까지 넣을 수 있어요.')
        if (size + file.size > maxBytes || !await remainingSpace(size+file.size)) throw Error('용량이 커요. 자료를 줄이거나 공간을 확보해요.')
        const asset = await readAsset(file)
        if (asset.kind === 'audio') throw Error('사진이나 영상을 골라요.')
        const scene = newScene(asset)
        if (scene.length < .5) throw Error('0.5초 이상의 영상을 골라요.')
        if (scene.length > left && !(replace && asset.kind==='image')) throw Error('전체가 3분을 넘어요. 더 짧은 자료를 골라요.')
        left -= scene.length
        size += file.size
        good.push(scene)
      } catch (err) { failed.push(file.name+' · '+message(err)) }
    }
    setLoading('')
    setIssues(failed)
    if (good.length) pick(good, failed)
  }
  return <Dialog title={replace?'자료 바꾸기':'사진·영상 고르기'} close={loading?undefined:close} guide={()=>help('media')}>
    {loading ? <p role="status">{loading}</p> : <>
      {issues.length>0 && <div role="alert" className="vr-error"><strong>이 자료를 넣지 못했어요.</strong>
        {issues.map((v,i)=><p key={i}>{v}</p>)}</div>}
      <p>{replace?'새 자료에 맞춰 장면 길이가 달라져요. 장면 밖의 자막과 소리는 잘려요.':'내 기기의 사진과 영상을 여러 개 고를 수 있어요.'}</p>
      <p className="vr-note">사진은 JPG·PNG·WebP, 영상은 MP4·WebM을 권해요. 한 작품에 20장면, 3분, 300MB까지 넣을 수 있어요.</p>
      <input hidden ref={input} type="file" multiple={!replace} accept="image/*,video/*" onChange={e=>{void load(Array.from(e.target.files??[])); e.target.value=''}}/>
      <div className="vr-choices">
        <button className="primary" onClick={()=>input.current?.click()}><Images/>{issues.length?'다시 고르기':'사진·영상 고르기'}</button>
        {!replace && <>
          <button className="outline" onClick={()=>pick([{...newScene(),label:'제목을 써 보세요'}])}><Type/>글 화면 넣기</button>
          <button className="outline" onClick={news}><Tv/>뉴스 화면 넣기</button>
        </>}
      </div>
      <p className="vr-note">사용 허락을 받은 자료만 넣어요. 이 기기의 같은 브라우저를 쓰는 친구도 내 작품을 볼 수 있어요.</p>
    </>}
  </Dialog>
}

function StudioCard({scene, title, pick}:{scene:Scene; title:string; pick:Pick}) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(()=>{
    const ctx=ref.current?.getContext('2d')
    if (ctx) drawNews(ctx, scene, 1, null, null)
  }, [scene])
  return <button className="outline" data-help={'studio-'+scene.news!.studio} onClick={()=>pick([scene])}>
    <canvas ref={ref} width={1280} height={720}/>{title}
  </button>
}

export function Studios({pick, close, help}:PickerProps) {
  const [scenes] = useState(()=>[newsScene('blue'), newsScene('school'), newsScene('weather')])
  return <Dialog title="배경 고르기" close={close} wide guide={()=>help('news')}>
    <p>어떤 스튜디오에서 소식을 전할까요? 배경은 나중에도 바꿀 수 있어요.</p>
    <div className="vr-studios">{scenes.map((s,i)=><StudioCard key={s.id} scene={s} title={['파란 뉴스룸','학교 소식','날씨 예보'][i]} pick={pick}/>)}</div>
  </Dialog>
}
