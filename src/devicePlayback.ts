import {makeLayer} from './layers'
import {newProject,newScene,uid,type Asset} from './types'

export async function checkProject(signal:AbortSignal){
  async function example(name:string,kind:Asset['kind'],duration:number):Promise<Asset>{
    const response=await fetch('/examples/'+name,{signal})
    if(!response.ok) throw Error()
    return {id:uid(),kind,duration,thumb:'',blob:await response.blob()}
  }
  const [video,audio]=await Promise.all([example('device-720.mp4','video',12),example('chime.wav','audio',2)])
  const p=newProject('기기 점검',[{...newScene(video),length:8,volume:0}])
  p.layers=[{...makeLayer(p,video,0),offset:4,size:.39},makeLayer(p,audio,2),makeLayer(p,audio,5)]
  return p
}

// Sample frames presented by each video decoder, not just the animation clock.
// A callback can be skipped on a busy main thread, so rates are estimates.
export function playbackMeter(main?:HTMLVideoElement,overlay?:HTMLVideoElement) {
  const start=performance.now()
  let gap=0
  function watch(video?:HTMLVideoElement) {
    if(!video?.requestVideoFrameCallback) return null
    let previous=start, count=0
    function frame(){
      const now=performance.now()
      count++
      gap=Math.max(gap,now-previous)
      previous=now
      id=video!.requestVideoFrameCallback(frame)
    }
    let id=video.requestVideoFrameCallback(frame)
    return (end:number)=>{
      video.cancelVideoFrameCallback(id)
      gap=Math.max(gap,end-previous)
      return count
    }
  }
  const first=watch(main),second=watch(overlay)
  return ()=>{
    const end=performance.now(), duration=(end-start)/1000
    const a=first?.(end),b=second?.(end)
    if(a==null||b==null) return null
    return {duration,fps:Math.min(a,b)/duration,gap:Math.round(gap)}
  }
}
