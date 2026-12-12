import { type Asset, type News } from './types'
import { drawStage } from './newsRender'
import { readAsset } from './store'

export type Framing = {scale:number; shift:number; height:number}
export type Camera = {
  frame:(view:Framing)=>void
  start:()=>void; finish:()=>Promise<Asset>
}

const stopTracks=(stream:MediaStream)=>stream.getTracks().forEach(track=>track.stop())
const onExit=(signal:AbortSignal, cleanup:()=>void)=>{
  if(signal.aborted) cleanup()
  else signal.addEventListener('abort',cleanup,{once:true})
}

async function picture(asset:Asset, signal:AbortSignal) {
  const url=URL.createObjectURL(asset.blob)
  onExit(signal,()=>URL.revokeObjectURL(url))
  if(asset.kind==='image'){
    const image=new Image()
    image.src=url
    await image.decode()
    return image
  }
  const video=document.createElement('video')
  video.muted=video.playsInline=true
  video.src=url
  onExit(signal,()=>{video.pause();video.removeAttribute('src');video.load()})
  await video.play()
  return video
}

async function liveCamera(signal:AbortSignal, fail:(msg:string)=>void){
  const stream=await navigator.mediaDevices.getUserMedia({
    video:{facingMode:'user',width:{ideal:640},height:{ideal:360},frameRate:{ideal:24}},audio:true
  })
  const video=document.createElement('video')
  onExit(signal,()=>{stopTracks(stream);video.srcObject=null})
  signal.throwIfAborted()
  for(const track of stream.getTracks()) track.addEventListener('ended',()=>fail('카메라나 마이크가 꺼졌어요.'),{signal})
  video.muted=video.playsInline=true
  video.srcObject=stream
  await video.play()
  return {video,stream}
}

async function segmenter(video:HTMLVideoElement, signal:AbortSignal){
  const controller=new AbortController()
  onExit(signal,()=>controller.abort())
  let timeout=0
  try{
    return await Promise.race([
      import('./personMask').then(m=>m.prepareMask(video,controller.signal)),
      new Promise<never>((_,reject)=>{timeout=window.setTimeout(reject,6500)})
    ])
  }catch{
    controller.abort()
    throw Error('인물 분리가 안 되거나 너무 느려서 촬영을 멈췄어요. 허락받은 영상을 골라요.')
  }finally{clearTimeout(timeout)}
}

export async function openCamera(canvas:HTMLCanvasElement, news:News, signal:AbortSignal,
  fail:(msg:string)=>void, practice?:Asset):Promise<Camera>{
  const live=practice?null:await liveCamera(signal,fail)
  const sample=practice?await picture(practice,signal):null
  const mask=live?await segmenter(live.video,signal):null
  signal.throwIfAborted()
  const side=news.side?await picture(news.side,signal):null
  signal.throwIfAborted()
  const ctx=canvas.getContext('2d',{alpha:false})!
  let view:Framing={scale:1,shift:0,height:news.height}
  let tick=0
  let finished=false
  async function render(){
    try{
      // Never hand an unmasked live frame to the preview or recording canvas.
      const image=mask ? await mask() : sample!

      if(signal.aborted || finished) return
      drawStage(ctx,{...news,height:view.height},null,side,{...view,image,masked:!!mask})
      tick=requestAnimationFrame(render)
    }catch{
      if(!signal.aborted && !finished) fail('인물 분리가 멈춰서 녹화하지 않았어요. 내 영상을 넣어 봐요.')
    }
  }
  const frame=(next:Framing)=>{view=next}
  onExit(signal,()=>cancelAnimationFrame(tick))
  await render()
  signal.throwIfAborted()
  if(practice) return {frame,start(){},finish:async()=>practice}
  const output=canvas.captureStream(24)
  onExit(signal,()=>stopTracks(output))
  output.addTrack(live!.stream.getAudioTracks()[0])
  const mimeType=['video/webm;codecs=vp8,opus','video/mp4','video/webm'].find(type=>MediaRecorder.isTypeSupported(type))
  if(!mimeType) throw Error('이 기기에서는 녹화를 지원하지 않아요.')
  const recorder=new MediaRecorder(output,{mimeType})
  const chunks:Blob[]=[]
  recorder.ondataavailable=e=>{if(e.data.size && !signal.aborted) chunks.push(e.data)}
  recorder.onerror=()=>fail('녹화할 수 없어요. 기기 저장 공간을 확인해요.')
  onExit(signal,()=>{
    if(recorder.state!=='inactive') recorder.stop()
    chunks.length=0
  })
  return {
    frame,
    start(){
      if(side instanceof HTMLVideoElement){side.currentTime=0;void side.play().catch(()=>{})}
      recorder.start()
    },
    async finish(){
      finished=true
      const stopped=new Promise<void>(resolve=>{recorder.onstop=()=>resolve()})
      recorder.stop()
      stopTracks(live!.stream)
      stopTracks(output)
      await stopped
      signal.throwIfAborted()
      const asset=await readAsset(new Blob(chunks,{type:mimeType}))
      if(asset.kind!=='video' || asset.duration<.5) throw Error('조금 더 길게 찍어 봐요.')
      return asset
    }
  }
}
