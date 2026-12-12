import { newScene, type News, type NewsField, type Scene } from './types'

export const studios = {
  blue: { name: '파란 뉴스룸', title: '오늘의 주요 뉴스', role: '학생 앵커', ink: '#103581', tag: '#007889', accent:'#ffda39' },
  school: { name: '학교 소식', title: '우리 학교 이야기', role: '학교 기자', ink: '#075467', tag: '#057758', accent:'#ffbd40' },
  weather: { name: '날씨 예보', title: '오늘의 날씨', role: '날씨 기자', ink: '#2949ad', tag: '#6551bc', accent:'#ffb322' }
}

export function newsScene(studio:News['studio']): Scene {
  const { name, role, title } = studios[studio]
  return {
    ...newScene(), label:name, length:8,
    news:{studio, title, role, desk:'light', height:0.5, right:true, logo:'우리반 뉴스',
      note:'', place:'', source:'', date:'', fullscreen:false, from:0, to:8}
  }
}

type C = CanvasRenderingContext2D
type Paint = string | CanvasGradient

function gradient(c:C, x:number,y:number,dx:number,dy:number, ...colors:string[]) {
  const g = c.createLinearGradient(x,y,x+dx,y+dy)
  colors.forEach((color,i) => g.addColorStop(i/(colors.length-1),color))
  return g
}
function box(c:C, paint:Paint, x:number,y:number,w:number,h:number,r=0){
  c.fillStyle = paint
  if (!r) return c.fillRect(x,y,w,h)
  c.beginPath()
  c.roundRect(x,y,w,h,r)
  c.fill()
}
function circle(c:C, paint:Paint, x:number,y:number,r:number){
  c.fillStyle=paint
  c.beginPath()
  c.arc(x,y,r,0,Math.PI*2)
  c.fill()
}
function path(c:C, paint:Paint, d:string, width=0){
  if(width) {
    c.strokeStyle=paint
    c.lineWidth=width
    c.stroke(new Path2D(d))
  } else {
    c.fillStyle=paint
    c.fill(new Path2D(d))
  }
}

function newsroom(c:C) {
  box(c,gradient(c,0,0,1280,470,'#00c2e7','#007cc7','#003e95','#0087d3'),0,0,1280,720)
  for(let x=-400;x<1750;x+=355){
    const left=x-171
    path(c,gradient(c,x,0,x+157,55,'#0015503b','#00418000'),`M${x} 0h170l-171 570h-170Z`)
    path(c,'#81ecff64',`M${x} 0L${left} 570`,1.4)
  }
  // Original dotted continental silhouettes behind the anchor.
  const atlas = new Path2D('M95 202L114 172L183 171L229 138L293 137L333 178L369 169L401 196L311 247L258 261L243 298L297 330L244 325L197 288L164 228L188 202L139 194Z M291 320L333 307L417 351L394 385L365 394L338 450L317 459L327 399L286 365Z M357 123L462 101L446 141L388 168Z M486 273L519 222L599 254L623 292L670 301L624 349L590 411L560 425L551 351L498 342Z M495 211L537 166L589 143L648 152L714 124L767 136L851 101L998 120L1087 153L1178 148L1143 182L1095 176L1035 216L1001 219L958 290L904 312L900 347L857 286L798 273L765 327L733 265L704 285L635 246L616 215L575 225L531 200Z M931 317L980 354L1041 369L987 368Z M985 403L1021 388L1071 367L1103 412L1072 446L1032 423L981 433Z M1124 458L1156 420L1142 449Z')
  c.save()
  c.clip(atlas)
  for(let y=98;y<464;y+=8) for(let x=84;x<1185;x+=8) circle(c,'#c0f8ffb5',x,y,2.7)
  c.restore()
  for(const [a,b,x,y] of [[227,226,583,242],[583,242,935,249],[935,249,1081,406],[935,249,308,346]]){
    path(c,'#91efffc4',`M${a} ${b} Q${(a+x)/2} ${y-240} ${x} ${y}`,2)
    circle(c,'#82f5ff70',a,b,14)
    circle(c,'#fff',a,b,6)
  }
  path(c,gradient(c,0,0,1280,0,'#011949','#0149a1','#012054','#017cca','#061446'),'M0 0H1280V30Q640 123 0 30Z')
  c.shadowColor='#49fcff'
  c.shadowBlur=12
  path(c,'#7bffff','M0 40Q640 134 1280 40M0 483Q640 393 1280 483',8)
  c.shadowBlur=0
  path(c,'#0956a9','M0 491Q640 401 1280 491V720H0Z')
  for(let x=144;x<1200;x+=165){
    circle(c,'#4abbff7c',x,27,12)
    circle(c,'#fff',x,27,6)
  }
}

function landscape(c:C,school:boolean){
  box(c,gradient(c,0,0,0,560,...(school ? ['#18abcd','#7ce2eb','#fff8d3']:['#2055c9','#5fbefa','#c0f5ff'])),0,0,1280,720)
  const x=school ? 1003 : 402, y=school ? 184 : 235
  for(let i=0;i<12;i++){
    c.save()
    c.translate(x,y)
    c.rotate(i*Math.PI/6)
    box(c,'#fff3ac',-8,-154,16,42,8)
    c.restore()
  }
  circle(c,gradient(c,0,y-98,0,195,'#ffe775','#ffa537'),x,y,94)
  for(const [x,y,s] of [[128,213,.7],[800,156,.52],[1090,268,.8],[502,314,1.2]]){
    c.save()
    c.translate(x,y)
    c.scale(s,s)
    circle(c,'#fff',-51,-24,47)
    circle(c,'#fff',24,-53,70)
    box(c,'#fff',-146,-56,292,84,42)
    c.restore()
  }
  path(c,school?'#83cfa4':'#71badd','M0 354Q190 251 370 415Q626 246 861 387Q1121 212 1280 316V720H0Z')
  path(c,school?'#50af8d':'#448bcc','M0 360Q273 488 520 391Q825 506 1280 338V720H0Z')
  if(!school){
    for(let y=336;y<461;y+=33) path(c,'#fffc',`M706 ${y}h121a33 33 0 1 0-33 -33`,8)
    return
  }
  box(c,'#ffecd2',252,265,776,220)
  box(c,'#d56740',230,242,820,33,6)
  for(let y=306;y<455;y+=87) for(let x=282;x<960;x+=82) {
    box(c,'#fff',x,y,72,66)
    box(c,'#529bb9',x+6,y+6,60,54)
    box(c,'#fff',x+34,y,4,66)
  }
  box(c,'#ffcd8c',540,208,200,280)
  path(c,'#ed8458','M502 237L640 126L778 237Z')
  circle(c,'#db6139',640,253,58)
  circle(c,'white',640,253,47)
  path(c,'#263877','M640 216V253L662 267',7)
  box(c,'#3393aa',580,346,120,132)
  box(c,'#fff',636,346,8,132)
  for(let i=0;i<17;i++){
    const x=25+i*78
    if(Math.abs(x-640)>128) circle(c,i%2?'#429452':'#61ba59',x,450,55+i%3*22)
    if(Math.abs(x-640)>239) {
      const y=103-0.00036*(x-640)**2
      path(c,['#ffd548','#fa7184','#f9f5dd'][i%3],`M${x} ${y}l58 0l-29 73Z`)
    }
  }
}

// Keep expensive vector painting off the playback and export paths.
const walls = new Map<News['studio'], HTMLCanvasElement>()
function wall(studio:News['studio']){
  let canvas=walls.get(studio)
  if(!canvas) {
    canvas=document.createElement('canvas')
    canvas.width=1280
    canvas.height=720
    const c=canvas.getContext('2d')!
    if (studio==='blue') newsroom(c)
    else landscape(c,studio==='school')
    walls.set(studio,canvas)
  }
  return canvas
}

function desk(c:C,n:News){
  if(n.desk==='none') return
  c.save()
  c.translate(0,565-n.height*110)
  const light=n.desk==='light'
  const top=gradient(c,0,0,1280,0,...(light ?
    ['#7eacdb','#e3f4ff','#fafaff','#a5c6fa','#f4faff','#879adf'] :
    ['#06235a','#1a497d','#153457','#39629b','#122f6b']))
  path(c,top,'M0 14Q640 -61 1280 14V322H0Z')
  path(c,'#eeffff','M0 14Q640 -61 1280 14',6)
  path(c,gradient(c,0,0,1280,0,'#041b56','#315d94','#082f67','#08194f'),'M0 86Q640 5 1280 86V322H0Z')
  path(c,light?'#fff':'#56e2f1','M0 76Q640 -5 1280 76',9)
  path(c,'#45c7fe','M0 261Q640 156 1280 261',10)
  c.restore()
}

function fit(c:C, image:CanvasImageSource, x:number, y:number, w:number,h:number){
  const src=image as HTMLVideoElement & HTMLImageElement & VideoFrame
  const width=src.videoWidth||src.naturalWidth||src.displayWidth||src.width
  const height=src.videoHeight||src.naturalHeight||src.displayHeight||src.height
  if(!width||!height) return
  const scale=Math.min(w/width,h/height)
  c.drawImage(image,x+(w-width*scale)/2,y+(h-height*scale)/2,width*scale,height*scale)
}
function screen(c:C, image:CanvasImageSource, x:number,y:number,w:number){
  const h=w*9/16
  c.save()
  c.shadowColor='#00163fa1'
  c.shadowBlur=21
  c.shadowOffsetY=11
  box(c,'#092848',x-12,y-12,w+24,h+24,19)
  c.shadowColor='transparent'
  box(c,'#effaff',x-4,y-4,w+8,h+8,8)
  box(c,'#081c41',x,y,w,h,5)
  fit(c,image,x,y,w,h)
  c.restore()
}

export type Presenter = {image:CanvasImageSource; scale:number; shift:number; masked:boolean}
export function drawStage(c:C,n:News,main:CanvasImageSource|null,side:CanvasImageSource|null,presenter?:Presenter) {
  c.save()
  if(main && (n.fullscreen||n.capture)){
    box(c,'#0c1732',0,0,1280,720)
    fit(c,main,0,0,1280,720)
  } else {
    c.drawImage(wall(n.studio),0,0)
    if(side) screen(c,side,n.right?674:46,110,560)
    if(main) {
      const width=side ? 560:624
      screen(c,main,side ? (n.right?46:674):328,side?110:92,width)
    }
    if(presenter){
      const x=(side?(n.right?334:946):640)+presenter.shift
      const w=(presenter.masked?885:545)*presenter.scale
      c.save()
      c.translate(x,0)
      c.scale(-1,1)
      if(presenter.masked) fit(c,presenter.image,-w/2,547-w*9/16,w,w*9/16)
      else screen(c,presenter.image,-w/2,282-w*9/32,w)
      c.restore()
    }
    desk(c,n)
  }
  c.restore()
}

function text(c:C, value:string, color:string, size:number, x:number, y:number, maxWidth:number){
  c.fillStyle=color
  c.font=`820 ${size}px "Pretendard Variable", sans-serif`
  c.textBaseline='middle'
  c.fillText(value,x,y,maxWidth)
}
export function drawGraphics(c:C,n:News,time=0,length=Infinity){
  c.save()
  const {ink,tag,accent}=studios[n.studio]
  const visible=(field:NewsField)=>{
    const {from,to}=n.times?.[field]??n
    if(time<from || from===to || time>=to && time!==length) return ''
    return time>to?'':n[field].trim()
  }
  const title=visible('title'), role=visible('role'), logo=visible('logo'), place=visible('place')
  const source=[visible('source'),visible('date')].filter(Boolean).join('  ·  ')
  if(logo){
    path(c,ink,'M38 21H290L270 77H18Z')
    path(c,accent,'M38 21H50L30 77H18Z')
    c.textAlign='center'
    text(c,logo,'white',35,156,51,212)
  }
  c.textAlign='left'
  if(place){
    const x=logo?300:22
    box(c,'#0e204bd9',x,21,232,56,6)
    text(c,place,'white',30,x+14,51,206)
  }
  if(source){
    c.textAlign='right'
    c.font='820 25px "Pretendard Variable", sans-serif'
    const w=Math.min(c.measureText(source).width+36,695)
    box(c,'#091330cd',1256-w,25,w,47,6)
    text(c,source,'white',25,1238,50,w-36)
  }
  c.textAlign='left'
  if(title){
    c.shadowColor='#0004'
    c.shadowBlur=20
    box(c,'white',70,581,1140,109)
    c.shadowBlur=0
    box(c,accent,70,581,20,109)
    text(c,title,ink,59,132,640,1035)
  }
  if(role){
    const y=title?529:625
    c.font='820 33px "Pretendard Variable", sans-serif'
    const w=Math.min(510,Math.max(c.measureText(role).width+80,242))
    box(c,tag,101,y,w,54)
    c.textAlign='center'
    text(c,role,'white',33,101+w/2,y+29,w-35)
  }
  c.restore()
}

export function drawNews(ctx:C, scene:Scene, time:number, main:CanvasImageSource|null, side:CanvasImageSource|null):void {
  const n=scene.news
  if(!n) return
  ctx.save()
  ctx.scale(ctx.canvas.width/1280,ctx.canvas.height/720)
  drawStage(ctx,n,main,side)
  drawGraphics(ctx,n,time,scene.length)
  ctx.restore()
}
