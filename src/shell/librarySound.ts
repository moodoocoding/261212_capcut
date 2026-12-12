// Mono PCM travels with the project. No synthesis or external samples during playback.
const rate=24000
const wave=(cycles:number)=>Math.sin(2*Math.PI*cycles)

function wav(samples:Float32Array) {
  const data=new DataView(new ArrayBuffer(samples.length*2+44))
  function tag(offset:number,value:string) {
    for(let i=0;i<value.length;i++) data.setUint8(offset+i,value.charCodeAt(i))
  }
  tag(0,'RIFF')
  data.setUint32(4,data.byteLength-8,true)
  tag(8,'WAVEfmt ')
  data.setUint32(16,16,true)
  data.setUint16(20,1,true)
  data.setUint16(22,1,true)
  data.setUint32(24,rate,true)
  data.setUint32(28,rate*2,true)
  data.setUint16(32,2,true)
  data.setUint16(34,16,true)
  tag(36,'data')
  data.setUint32(40,data.byteLength-44,true)
  let peak=.001
  for (const value of samples) peak=Math.max(peak,Math.abs(value))
  for (let i=0;i<samples.length;i++) data.setInt16(44+i*2,samples[i]*26000/peak,true)
  return new Blob([data.buffer],{type:'audio/wav'})
}

// Eight two-second bars. Chord roots in MIDI and melody notes at eighth-note
// positions (- means rest). Separate arrangements leave space for narration.
const songs={
  upbeat:{roots:[48,55,57,53,48,50,55,48],
    notes:['76 - 74 76 79 - 81 -','- 79 74 - 71 - - -','72 - 76 79 - 76 74 -','72 - - 69 - - 72 74',
      '76 - 74 76 79 - 84 -','81 - - 77 - 74 - -','79 77 74 - 71 - 74 -','72 - - - - - - -']},
  morning:{roots:[53,48,50,57,53,52,50,48],
    notes:['72 - - - 76 - 79 -','- - 76 - 74 - - -','69 - - 72 - - 74 -','76 - - - - - - -',
      '81 - - - 79 - 76 -','71 - - - 67 - - -','69 - - 74 - - 76 -','72 - - - - - - -']},
  theme:{roots:[48,46,53,55,48,46,55,48],
    notes:['60 - 67 72 - 67 72 -','70 - - 65 70 74 - -','69 - 72 - - 69 65 -','67 - - - 74 - - -',
      '72 - 79 84 - 79 84 -','82 - - 77 74 - - -','79 - 74 76 77 - 71 -','72 - - - - - - -']},
  calm:{roots:[57,52,53,48,50,57,53,48],
    notes:['- - 64 - 72 - - -','71 - - - - - - -','69 - - - 65 - - -','67 - - - - - - -',
      '- - 65 - 69 - - -','64 - - - - - - -','60 - - - 65 - 69 -','67 - - - - - - -']}
}

export type SoundId=keyof typeof songs|'bell'|'pop'|'win'|'clap'|'paper'|'sweep'
export function sound(id:SoundId,seconds:number) {
  const samples=new Float32Array(rate*seconds)
  function add(start:number,length:number,play:(t:number)=>number) {
    const offset=Math.round(start*rate)
    const count=Math.min(samples.length-offset,Math.round(length*rate))
    for(let i=0;i<count;i++) samples[offset+i]+=play(i/rate)*Math.min(1,i/65,(count-i)/360)
  }
  if(id==='bell') add(0,seconds,t=>Math.exp(-3*t)*(
    wave(880*t)+.35*wave(886*t)+.28*wave(2075*t)+.14*wave(3218*t)))
  // A fixed seed gives each preview and insertion the same percussion.
  let seed=21
  const noise=()=>((seed=seed*16807%2147483647)/1073741824)-1
  function note(at:number,midi:number,duration:number,gain:number) {
    const hz=440*2**((midi-69)/12)
    add(at,duration,t=>gain*Math.exp(-3.8*t/duration)*
      (wave(hz*t)+.32*wave(hz*2*t)+.13*wave(hz*3.01*t)))
  }
  if(id==='pop') for(const at of [0,.29])
    add(at,.28,t=>Math.exp(-21*t)*wave((at?580:430)*t+600*t*t))
  if(id==='win') [72,76,79,84].forEach((n,i)=>note(.14*i,n,i<3?.65:1.55,1))
  if(id==='clap') for(let i=0;i<100;i++) {
    const at=(noise()+1)*1.1, pitch=530+160*noise()
    add(at,.15,t=>Math.exp(-44*t)*(.75*noise()+.25*wave(pitch*t)))
  }
  if(id==='paper'||id==='sweep') {
    let last=0
    add(0,1,t=>{
      const value=noise()
      if(id==='sweep') {
        last+=(value-last)*(.02+.3*t)
        return last*Math.sin(Math.PI*t)**3
      }
      const diff=value-last
      last=value
      return diff*Math.sin(Math.PI*t)**4*(1+.65*wave(5*t)+.35*wave(31*t))
    })
  }
  if(id==='upbeat'||id==='morning'||id==='theme'||id==='calm') {
    const song=songs[id], lively=id==='upbeat'||id==='theme'
    song.roots.forEach((root,bar)=>{
      const start=bar*2, third=[50,52,57].includes(root)?3:4
      note(start,root-12,1.92,.5)
      const chord=[root,root+third,root+7,root+12]
      chord.forEach((n,i)=>note(start+i*(lively?.012:.3),n,lively?.92:1.85,.23))
      if(lively && bar<7) {
        for(const beat of [0,1]) {
          add(start+beat,.29,t=>.85*Math.exp(-16*t)*wave(54*t+2.7*(1-Math.exp(-31*t))))
          add(start+beat+.5,.2,t=>.22*Math.exp(-28*t)*noise())
          note(start+beat+.75,root+7,.22,.28)
        }
      }
      song.notes[bar].split(' ').forEach((n,i)=>{
        if(n==='-') return
        const at=start+i*.25, length=lively&&bar<7?.53:1.7
        note(at,+n,length,.59)
        note(at+.375,+n,length,.09)
      })
    })
  }
  return wav(samples)
}
