import {drawStage,newsScene} from '../newsRender'
import type {News} from '../types'

type Context=CanvasRenderingContext2D
function path(c:Context,d:string,color:string,width=0) {
  const shape=new Path2D(d)
  if(width) {
    c.lineWidth=width
    c.strokeStyle=color
    c.stroke(shape)
  } else {
    c.fillStyle=color
    c.fill(shape)
  }
}

function science(c:Context) {
  // An open work area for labels, photographs and comparisons.
  c.fillStyle='#104d54'
  c.fillRect(0,0,1280,720)
  for(let i=0;i<1280;i+=40) path(c,`M${i} 0v720 M0 ${i}h1280`,'#56bbb844',1.5)
  path(c,'M24 24H1256V696H24Z','#76d6c9',4)
  // Clipped sheet, paper tape and binder holes.
  c.shadowColor='#03273066'
  c.shadowBlur=22
  c.fillStyle='#fffef0'
  c.beginPath()
  c.roundRect(139,88,1002,548,22)
  c.fill()
  c.shadowBlur=0
  for(let y=158;y<620;y+=56) path(c,`M139 ${y}H1141`,'#b2ddd7',2)
  for(let y=131;y<630;y+=56) path(c,`M169 ${y}h1`,'#206569',14)
  path(c,'M510 49L779 58L777 123L508 114Z','#ffd368eb')
  for(let x=556;x<785;x+=56) path(c,`M${x} ${54+(x-556)/30}l-43 59`,'#fff9',6)
  // Flask and bubbles.
  path(c,'M90 465V514L39 617Q27 652 63 652H192Q226 652 212 622L159 514V465Z','#c7eeff')
  path(c,'M91 557Q116 576 164 557L198 624Q202 636 191 636H61Q51 636 57 624Z','#32bb9c')
  path(c,'M81 459H168M84 610L100 578','#fff',14)
  path(c,'M104 412h1M146 381h1M146 600h1','#8bf8d1',24)
  path(c,'M144 428h1M135 587h1','#fff',13)
  // Leaf under a magnifying glass.
  path(c,'M1180 231L1235 324','#ffc24c',38)
  path(c,'M1126 164h1','#ccf9ee',162)
  path(c,'M1126 78a86 86 0 1 1-1 0','#21afc4',19)
  path(c,'M1096 194Q1046 120 1174 114Q1172 216 1096 194','#27b480')
  path(c,'M1088 209L1151 143M1123 172L1120 151M1110 187L1133 185','#115651',7)
}

const badges={
  badge:{color:'#1744bc',accent:'#95dbff',icon:'M65 74H159V145H65Z M86 95H110V119H86Z M130 95H142M130 117H142'},
  star:{color:'#723ebe',accent:'#ffe369',icon:'M111 49L129 87L174 91L141 120L150 163L111 141L73 163L81 120L49 91L92 87Z'},
  observe:{color:'#007360',accent:'#a9f6a3',icon:'M106 61a40 40 0 1 0 1 0 M135 132L160 157M87 96L100 84'},
  location:{color:'#bd2350',accent:'#ffd78e',icon:'M113 162Q29 66 112 57Q195 66 113 162Z M113 85a12 12 0 1 0 1 0'}
}
function sticker(c:Context,id:keyof typeof badges,name:string) {
  const {color,accent,icon}=badges[id]
  c.beginPath()
  c.roundRect(17,18,686,180,54)
  c.strokeStyle='white'
  c.lineWidth=20
  c.stroke()
  c.fillStyle=color
  c.fill()
  path(c,icon,accent,id==='star'?0:12)
  path(c,'M201 67V149','#ffffff54',4)
  c.fillStyle='white'
  c.font='850 92px "Pretendard Variable", sans-serif'
  c.textAlign='center'
  c.textBaseline='middle'
  c.fillText(name,448,114,432)
}

export function illustration(id:string,name:string,studio?:News['studio']) {
  const canvas=document.createElement('canvas')
  const backdrop=studio||id==='science'
  canvas.width=backdrop?1280:720
  canvas.height=backdrop?720:id==='arrow'||id==='circle'?480:216
  const c=canvas.getContext('2d')!
  c.lineCap=c.lineJoin='round'
  if(studio) drawStage(c,newsScene(studio).news!,null,null)
  else if(id==='science') science(c)
  else if(id==='circle'||id==='arrow') {
    const d=id==='arrow'?'M60 93Q370 40 609 368M388 337L609 368L613 152':
      'M550 61C303 -15 60 130 70 274C79 462 465 497 612 350C758 204 554 17 332 75'
    path(c,d,'white',60)
    path(c,d,'#ee304c',36)
  } else sticker(c,id as keyof typeof badges,name)
  return canvas
}
