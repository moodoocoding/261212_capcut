// Canonical interfaces. Seconds, relative to trimmed start except where specified.
export type Asset = {
  id: string; kind: 'image'|'video'|'audio'; blob: Blob; thumb: string; duration: number
} // thumb is a small data URL, audio may be empty. No external URLs.
export type Caption = {
  id: string; text: string; from: number; to: number; position: 'bottom'|'middle'|'top';
  style: 'dark'|'yellow'|'white'|'blue'; size: 's'|'m'|'l'
}
export const newsFields=['title','role','logo','source','place','date'] as const
export type NewsField=(typeof newsFields)[number]
export type News = {
  times?:Partial<Record<NewsField, {from:number; to:number}>>
  capture?: boolean; // accepted camera take has a baked backdrop
  studio:'blue'|'school'|'weather'; desk:'light'|'dark'|'none'; height:number; // 0-1
  title:string; role:string; logo:string; place:string; source:string; date:string;
  side?:Asset; note:string; fullscreen:boolean; // show main scene full with graphics if true
  right:boolean; // side asset on right
  from:number; to:number; // graphics interval
}
export type Scene = {
  id:string; media?:Asset; label:string; background:string; // no media = solid background + text label or a news template
  offset:number; length:number; fade:boolean; volume:number; // 0-1
  voice?:Asset; voiceOffset:number; voiceLength?:number; voiceVolume:number;
  captions:Caption[]; scriptDraft?:string; news?:News; credit:string
}
// Layer start is absolute on the project clock. Offset is in the source file.
export type Layer = {
  id:string; media:Asset; start:number; offset:number; length:number; volume:number
  lane?:1|2; follow?:boolean; name?:string; sticker?:boolean; credit?:string
  size:number; position:'tl'|'tr'|'bl'|'br'|'center'
}
export type Project = {
  layers?:Layer[]
  id:string; name:string; updated:number; scenes:Scene[]; index:number; time:number // time relative to scene, clamp on seek
}
export type Topic = 'timeline'|'start'|'media'|'cut'|'captions'|'sound'|'news'|'transition'|'save'|'resume'|'order'|'camera'|'backup'|'bell'|'stickers'|'photos'
export type Notify = (message:string)=>void
export type Controls = {
  layers?:Layer[]; scene:Scene; time:number; // selected scene time
  update:(scene:Scene, onCommit?:()=>void)=>boolean|void; // may wait for confirmation before committing
  seek:(seconds:number)=>void; // local time
  pause:()=>void; notify:Notify; help:(topic:Topic)=>void
}
export const uid=()=>crypto.randomUUID()
export const limit=20
export const maxDuration=180
export const maxCaptions=1000
export const visibleSide=(scene:Scene)=>scene.media && (scene.news?.fullscreen || scene.news?.capture)
  ? undefined : scene.news?.side
export const voiceDuration=(scene:Scene)=>scene.voice
  ? Math.min(scene.length,scene.voiceLength ?? scene.length,scene.voice.duration-scene.voiceOffset) : 0
// Decimal playhead times and the sum of scene lengths can differ by rounding.
export const beforeTime=(at:number,boundary:number)=>at<boundary-1e-6
export const duration=(p:Project)=>p.scenes.reduce((s,c)=>s+c.length,0)
export const newCaption=(text:string, to:number, from=0):Caption=>({id:uid(),text,from,to,position:'bottom',style:'dark',size:'m'})
export const newScene=(media?:Asset):Scene=>({
  id:uid(),media,label:'',background:'#274fc6',offset:0,length:media?.kind==='video'?media.duration:4,fade:false,
  volume:1,voiceOffset:0,voiceVolume:1,captions:[],credit:''
})
export const newProject=(name:string,scenes:Scene[]):Project=>({id:uid(),name,updated:Date.now(),scenes,index:0,time:0})
