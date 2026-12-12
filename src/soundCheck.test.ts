import {expect,it} from 'vitest'
import {signalTone,signalTimes,measureDelay} from './soundCheck'

function recording(rate:number,delays:number[]){
  const result=new Float32Array(rate*3)
  const tone=signalTone(rate)
  for (const [i,delay] of delays.entries()) {
    const start=Math.round((signalTimes[i]+delay/1000)*rate)
    for(let j=0;j<tone.length;j++) result[start+j]=tone[j]*.28
  }
  return result
}

it('finds a consistent speaker-to-recording shift even if one signal is missing',()=>{
  for(const rate of [44100,48000]){
    expect(measureDelay(recording(rate,[135,135]),rate)).toBeCloseTo(135,0)
    expect(measureDelay(recording(rate,[-82,-82,-82]),rate)).toBeCloseTo(-82,0)
  }
})
it('does not report silence, room tones, or inconsistent signals as low latency',()=>{
  const rate=48000
  expect(measureDelay(recording(rate,[]),rate)).toBeNull()
  expect(measureDelay(recording(rate,[50,210,398]),rate)).toBeNull()
  const steady=Float32Array.from({length:rate*3},(_,i)=>.1*Math.sin(i*2*Math.PI*1000/rate))
  expect(measureDelay(steady,rate)).toBeNull()
})
