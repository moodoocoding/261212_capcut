// The MediaPipe package is a classic script. Every model and WASM URL is
// resolved at build time, including the small graph (CSP blocks data fetches).
import type { SelfieSegmentation } from '@mediapipe/selfie_segmentation'
import runtime from '@mediapipe/selfie_segmentation/selfie_segmentation.js?url'
import graph from '@mediapipe/selfie_segmentation/selfie_segmentation.binarypb?url&no-inline'
import model from '@mediapipe/selfie_segmentation/selfie_segmentation_landscape.tflite?url'
import simd from '@mediapipe/selfie_segmentation/selfie_segmentation_solution_simd_wasm_bin.js?url'
import wasm from '@mediapipe/selfie_segmentation/selfie_segmentation_solution_simd_wasm_bin.wasm?url'

const assets:Record<string,string>={
  'selfie_segmentation.binarypb':graph,
  'selfie_segmentation_landscape.tflite':model,
  'selfie_segmentation_solution_simd_wasm_bin.js':simd,
  'selfie_segmentation_solution_simd_wasm_bin.wasm':wasm
}

async function library(){
  const host=window as Window & {SelfieSegmentation?:typeof SelfieSegmentation}
  if(!host.SelfieSegmentation) {
    await new Promise<void>((resolve,reject)=>{
      const script=document.createElement('script')
      script.src=runtime
      script.onload=()=>resolve()
      script.onerror=reject
      document.head.append(script)
    })
  }
  return host.SelfieSegmentation!
}

export async function prepareMask(source:HTMLVideoElement,signal:AbortSignal){
  const Segmenter=await library()
  signal.throwIfAborted()
  const detector=new Segmenter({locateFile(path){
    if(!assets[path]) throw Error('이 기기에서는 인물 분리를 지원하지 않아요.')
    return assets[path]
  }})
  detector.setOptions({modelSelection:1})
  const canvas=document.createElement('canvas')
  canvas.width=source.videoWidth
  canvas.height=source.videoHeight
  const ctx=canvas.getContext('2d')!
  let frameDone:()=>void
  detector.onResults(({image,segmentationMask})=>{
    ctx.globalCompositeOperation='copy'
    ctx.drawImage(segmentationMask,0,0)
    ctx.globalCompositeOperation='source-in'
    ctx.drawImage(image,0,0)
    frameDone()
  })
  const frame=async()=>{
    signal.throwIfAborted()
    let timeout=0
    const processed=new Promise<void>((resolve,reject)=>{
      frameDone=resolve
      timeout=window.setTimeout(reject,1800)
    })
    try{ await Promise.all([detector.send({image:source}),processed]) }
    finally{clearTimeout(timeout)}
    return canvas
  }
  try{
    await frame()
    const start=performance.now()
    for(let i=0;i<4;i++) await frame()
    if(performance.now()-start>4000/15) throw Error('인물 분리가 느려요.')
  }catch(err){
    await detector.close()
    throw err
  }
  if(signal.aborted) await detector.close()
  else signal.addEventListener('abort',()=>{void detector.close()},{once:true})
  return frame
}
