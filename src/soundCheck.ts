import {voiceRecorder} from './voiceRecorder'

// Three short frequency sweeps stand out from speech, a sustained note or a clap.
// The signed value includes speaker output, microphone input and encoder startup.
export const signalTimes=[.5,1.32,2.14]
export function signalTone(rate:number) {
  const seconds=.08
  return Float32Array.from({length:Math.round(rate*seconds)},(_,i)=>{
    const t=i/rate
    const phase=2*Math.PI*t*(650+650*t/seconds)
    return .18*Math.sin(phase)*Math.sin(Math.PI*t/seconds)**2
  })
}

export function measureDelay(samples:Float32Array,rate:number) {
  const tone=signalTone(rate)
  const step=Math.max(1,Math.floor(rate/8000))
  let power=0
  for(let i=0;i<tone.length;i+=step) power+=tone[i]*tone[i]
  const hits:number[]=[]
  for(const time of signalTimes){
    const target=Math.round(time*rate)
    const stop=Math.min(samples.length-tone.length,target+Math.round(.48*rate))
    let best=.35, delay:number|undefined
    for(let start=target-Math.round(.18*rate);start<=stop;start+=step){
      let dot=0,energy=0
      for(let i=0;i<tone.length;i+=step){
        const value=samples[start+i]
        energy+=value*value
        dot+=value*tone[i]
      }
      if(energy<.0001) continue
      const score=Math.abs(dot)/Math.sqrt(energy*power)
      if(score>best){best=score;delay=(start-target)*1000/rate}
    }
    if(delay!==undefined) hits.push(delay)
  }
  const consistent=hits.filter(t=>hits.filter(other=>Math.abs(t-other)<=35).length>=2).sort((a,b)=>a-b)
  if(consistent.length<2) return null
  return Math.round(consistent.length===2 ? (consistent[0]+consistent[1])/2 : consistent[1])
}

// No recording or samples leave this function. Release the mic before decoding.
export async function checkSound(signal:AbortSignal,started:()=>void) {
  const ctx=new AudioContext()
  let stream:MediaStream|undefined
  let recorder:MediaRecorder|undefined
  let stopTimer:number|undefined
  const stop=()=>{
    window.clearTimeout(stopTimer)
    if(recorder?.state==='recording') recorder.stop()
    stream?.getTracks().forEach(t=>t.stop())
  }
  const release=()=>{
    stop()
    if(ctx.state!=='closed') void ctx.close()
  }
  signal.addEventListener('abort',release,{once:true})
  try {
    await ctx.resume()
    signal.throwIfAborted()
    stream=await navigator.mediaDevices.getUserMedia({audio:{
      echoCancellation:false,noiseSuppression:false,autoGainControl:false,
    }})
    signal.throwIfAborted()
    const samples=signalTone(ctx.sampleRate)
    const buffer=ctx.createBuffer(1,samples.length,ctx.sampleRate)
    buffer.getChannelData(0).set(samples)
    const mic=recorder=voiceRecorder(stream)
    const blob=await new Promise<Blob>((resolve,reject)=>{
      const chunks:Blob[]=[]
      mic.ondataavailable=e=>chunks.push(e.data)
      mic.onerror=()=>reject(Error())
      mic.onstop=()=>resolve(new Blob(chunks,{type:mic.mimeType}))
      mic.start()
      const base=ctx.currentTime
      for(const time of signalTimes){
        const tone=ctx.createBufferSource()
        tone.buffer=buffer
        tone.connect(ctx.destination)
        tone.start(base+time)
      }
      stopTimer=window.setTimeout(stop,3000)
      started()
    })
    stop()
    signal.throwIfAborted()
    const pcm=await ctx.decodeAudioData(await blob.arrayBuffer())
    signal.throwIfAborted()
    return measureDelay(pcm.getChannelData(0),pcm.sampleRate)
  } finally {
    signal.removeEventListener('abort',release)
    release()
  }
}
