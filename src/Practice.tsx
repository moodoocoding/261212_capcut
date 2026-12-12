import {useEffect, useRef, useState} from 'react'
import {ArrowLeft, Image as ImageIcon, Lightbulb, Pause, Play, RotateCcw} from 'lucide-react'
import {NewsPanel} from './NewsPanel'
import {newsScene} from './newsRender'
import {splitScene,trimScene,type CutRange} from './edit'
import {newCaption,newProject, newScene, uid, type Asset, type Scene, type Project, type Layer} from './types'
import {Timeline} from './shell/Timeline'
import {TimelinePractice} from './TimelinePractice'
import type {TrackLesson} from './practiceTimeline'
import {readAsset} from './media'
import {Player} from './Player'
import {Tools} from './Tools'
import {lessons, type LessonId} from './guideLessons'

type Props={id:LessonId;active:boolean;close:()=>void;retry:()=>void;review:(step:number)=>void}

async function sample(path:string):Promise<Asset> {
  const result=await fetch('/examples/'+path)
  if(!result.ok) throw Error()
  const video=path.endsWith('.mp4')
  return {id:uid(), kind:video?'video':'image', duration:video?8:4,
    thumb:'/examples/'+(video?'relay.webp':path), blob:await result.blob()}
}
async function createSamples() {
  const [video,photo,school]=await Promise.all([sample('practice.mp4'),sample('relay.webp'),sample('school.webp')])
  return {video,photo,school}
}
type Samples=Awaited<ReturnType<typeof createSamples>>

export function Practice(props:Props) {
  const {id}=props
  if(id==='timing'||id==='bell'||id==='stickers'||id==='photos')
    return <TimelinePractice {...props} id={id}/>
  return <ScenePractice {...props} id={id}/>
}

type SceneProps=Props & {id:Exclude<LessonId,TrackLesson>}
function ScenePractice(props:SceneProps) {
  const [data,ready]=useState<Samples>()
  const [error,failed]=useState(false)
  useEffect(()=>{
    let current=true
    createSamples().then(s=>{if(current) ready(s)},()=>{if(current) failed(true)})
    return ()=>{current=false}
  },[])
  if(error) return <p>연습 자료를 열지 못했어요. 연결을 확인해 보세요. <button className="tint" onClick={props.retry}>다시 연습</button></p>
  if(!data) return <p role="status">예제 자료를 열고 있어요.</p>
  return <Exercise {...props} data={data}/>
}

function initialProject(id:LessonId,{photo,video,school}:Samples) {
  const first=newScene(video)
  const second=newScene(photo)
  if(id==='check'){
    const scene=newsScene('blue')
    scene.news!.side=photo
    return newProject('발표 전 점검',[scene])
  }
  if(id==='news'||id==='camera') return newProject('연습 뉴스',[newsScene('blue')])
  if(id==='backup'||id==='resume') first.captions=[newCaption('우리 반 이어달리기',8)]
  if(id==='transition'||id==='play'||id==='order'){
    first.media=school
    first.length=4
    return {...newProject('연습용',[first,second]),index:id==='order'?1:0}
  }
  if(id==='overlap') first.captions=[newCaption('힘내!',8),newCaption('우리 반 이어달리기',8)]
  if(id==='captions'||id==='overlap') first.media=photo
  return newProject('연습용',[first])
}

// The practice project and its saved copy live only while this exercise is mounted.
function Exercise({id,active,data,close,retry,review}:SceneProps & {data:Samples}) {
  const [p,set]=useState(()=>initialProject(id,data))
  const [run,restart]=useState(0)
  const [playing,play]=useState(false)
  const [message,notify]=useState('')
  const [hint,help]=useState(false)
  const [stage,advance]=useState(0)
  const [draft,setDraft]=useState<CutRange>()
  const [originals,setOriginals]=useState<Layer[]>([])
  const [copies,setCopies]=useState(['학교 뉴스','운동장 소식 사본'])
  const [saved,save]=useState<Project>()
  const [fade,chooseFade]=useState(false)
  const [name,rename]=useState('')
  const head=useRef<((at:number)=>void)|null>(null)
  const area=useRef<HTMLDivElement>(null)
  const stop=useRef<number|undefined>(undefined)
  useEffect(()=>{if(!active) play(false)},[active])
  const scene=p.scenes[p.index]
  const first=p.scenes[0]
  const hasCaption=scene.captions.some(c=>c.text.trim())
  function seek(time:number){
    play(false)
    notify('')
    set(prev=>({...prev,time}))
  }
  function preview(from:number,to?:number,index=p.index){
    if(playing) restart(v=>v+1)
    stop.current=to
    set(prev=>({...prev,time:from,index}))
    play(true)
  }
  function change(project:Project){
    play(false)
    notify('')
    set(project)
  }
  function update(next:Scene,onCommit?:()=>void){
    play(false)
    notify('')
    if(id==='split') return notify('‘여기서 나누기’를 눌러요. 남길 구간을 골랐다면 ‘전체 사용’으로 돌아가요.')
    set(prev=>({...prev,scenes:prev.scenes.map((s,i)=>i===prev.index?next:s),time:Math.min(next.length,prev.time)}))
    onCommit?.()
  }
  function split(){
    if(id!=='split') return notify('나누기는 목록의 ‘나누기와 복구’에서 연습해요.')
    if(Math.abs(p.time-4)>.001) return notify('두 조각의 길이가 달라져요. 재생 위치를 4초에 맞춰요.')
    try{
      change({...p,scenes:splitScene(scene,p.time),time:0,index:1})
      advance(1)
    }catch(e){notify((e as Error).message)}
  }
  const controls={scene,time:p.time,seek,pause:()=>play(false),notify,update,help:()=>review(0)}
  function tools(tab:'cut'|'captions'|'media'|'sound'){
    const explain=()=>notify('다른 도구는 목록에서 따로 연습할 수 있어요.')
    return <Tools {...controls} tab={tab} preview={preview} practice only maxLength={180}
      draft={draft} setDraft={setDraft} applyCut={()=>{
        if (!draft) return
        update(trimScene(scene,draft.from,draft.to))
        setDraft(undefined)
        seek(0)
      }}
      split={split} add={explain} replace={explain} remove={explain} addNews={explain}
      addTitle={()=>p.scenes.length===1?change({...p,scenes:[first,newScene()],index:1,time:0}):explain()}/>
  }
  function action(label:string, doIt:()=>void, style='primary'){
    return <button className={style} onClick={doIt}>{label}</button>
  }
  function task(step:number,goal:string,body:React.ReactNode,target='',success=false){
    return {step,goal,body,target,success}
  }
  function lesson(){
    switch(id){
      case 'captions':
        return scene.captions.length
          ?task(2,'친구를 응원하는 말을 써 보세요.',tools('captions'),'caption-text',hasCaption)
          :task(1,'‘자막 넣기’를 눌러요.',tools('captions'),'add-caption')
      case 'overlap': {
        const [a,b]=scene.captions
        const clear=!!a?.text.trim()&&!!b?.text.trim()&&(a.position!==b.position||a.to<=b.from)
        return task(clear?2:1,'두 글이 함께 잘 읽히도록 자막 위치를 바꿔요.',tools('captions'),'caption-text',clear)
      }
      case 'script':
        return task(scene.captions.length?2:0,'‘대본으로 만들기’에서 두 줄을 쓰고 자막 두 개로 만들어요.',
          tools('captions'),'script',scene.captions.length===2&&scene.captions.every(c=>c.text.trim()))
      case 'cut': {
        const trimmed=scene.offset!==0||scene.length!==8
        if(trimmed) return task(3,'남긴 부분이 달라요. 다시 연습을 눌러 앞 2초만 빼 보세요.',
          tools('cut'),'',scene.offset===2&&scene.length===6)
        if(Math.abs(p.time-2)>.05) return task(0,'재생 줄을 2초에 맞춰요. 아래 버튼으로도 옮길 수 있어요.',
          <>{action('2초로 이동',()=>seek(2),'tint')}{tools('cut')}</>,'seek')
        return task(1,'‘여기서 시작’을 눌러 6초가 남으면 적용해요.',tools('cut'),'cut-from')
      }
      case 'split':
        if(!stage) return task(0,'재생 줄에서 4초를 골라 둘로 나눠요.',
          <>{action('4초로 이동',()=>seek(4),'tint')}{tools('cut')}</>,'split')
        if(stage===1) return task(1,'두 번째 조각을 빼요.',action('빼기',()=>{
          save(p);change({...p,index:0,scenes:[first],time:0});advance(2)
        }))
        return task(2,'되돌리기로 뺀 조각을 다시 넣어요.',p.scenes.length===1?
          action('되돌리기',()=>change(saved!)):
          action('다시 하기',()=>change({...p,index:0,scenes:[first],time:0})), '',p.scenes.length===2)
      case 'title':
        if(p.scenes.length===1) return task(0,'‘글 화면 추가’를 눌러요.',tools('media'))
        return task(2,'제목을 쓰고 ‘앞으로’를 눌러 맨 앞에 놓아요.',<>
          {first.media&&action('앞으로',()=>change({...p,index:0,scenes:[p.scenes[1],first],time:0}))}
          {scene.media?action('글 화면 선택',()=>change({...p,index:first.media?1:0,time:0})):tools('media')}</>,'',!!first.label.trim()&&!first.media)
      case 'order': {
        const photo=p.scenes.find(s=>s.media===data.photo)!
        return task(first===photo?2:1,first===photo?'사진의 길이를 6초로 바꿔요.':'이어달리기 사진을 앞으로 옮겨요.',<>
          {first!==photo&&action('앞으로',()=>change({...p,scenes:[photo,first],index:0,time:0}))}
          {scene===photo?tools('cut'):action('사진 선택',()=>change({...p,index:p.scenes.indexOf(photo),time:0}))}
        </>,'',first===photo&&photo.length===6)
      }
      case 'transition':
        if(stage===0) return task(0,'첫 장면을 골랐어요. 위의 ‘전환’을 눌러요.',<>
          {action('전환',()=>advance(1),'tint')}
          <div className="vg-scenes"><img alt="학교" src="/examples/school.webp"/>
            <img alt="이어달리기" src={data.photo.thumb}/></div></>)
        return task(fade?2:1,'‘천천히 바꾸기’를 골라 적용해요.',<>
          <button className="outline" aria-pressed={!fade} onClick={()=>chooseFade(false)}>바로 잇기</button>
          <button className="outline" aria-pressed={fade} onClick={()=>chooseFade(true)}>천천히 바꾸기</button>
          {action('적용',()=>{
            change({...p,index:0,time:3,scenes:[{...first,fade},p.scenes[1]]})
            if(!fade) notify('바로 잇기는 한 번에 바뀌어요. 천천히 바꾸기를 골라 봐요.')
          })}</>,'',first.fade)
      case 'timeline': {
        const pictures=p.layers?.filter(l=>l.media.kind!=='audio')??[]
        const music=p.layers?.filter(l=>l.media.kind==='audio')??[]
        const adjusted=pictures.some(l=>originals.some(o=>o.id===l.id && (o.size!==l.size || o.position!==l.position)))
        const moved=music.some(l=>originals.some(o=>o.id===l.id && o.start!==l.start))
        const step=!stage?0:!pictures.length?1:!adjusted?2:3
        const goal=['시간 눈금을 눌러 빨간 막대를 옮겨요.','‘화면 겹치기’로 예제 사진을 올려요.',
          '보라색 막대를 눌러 사진의 위치나 크기를 바꾸고 적용해요.',
          music.length?'초록색 막대를 끌거나 눌러 시작 시간을 바꿔요.':'‘소리 넣기’로 효과음을 넣어요.'][step]
        const explain=()=>notify('이번에는 화면 겹치기와 소리 넣기를 해 봐요.')
        return task(step,goal,
          <Timeline project={p} playing={playing} head={head} pause={()=>play(false)} notify={notify}
            practice={async audio=>audio?readAsset(await (await fetch('/examples/chime.wav')).blob()):data.school}
            select={()=>seek(0)} readOnly={false} move={explain} transition={explain} add={explain} remove={explain}
            help={()=>review(step)} seek={at=>{if(at!==p.time) advance(1);seek(at)}} apply={(layers,time)=>{
              setOriginals(layers.map(l=>originals.find(o=>o.id===l.id)??l))
              change({...p,layers,time})
              return true
            }}/>,
          ['ruler','add-overlay','overlay-clip',music.length?'audio-clip':'add-audio'][step],step===3 && moved)
      }
      case 'sound':
        return task(scene.voice?5:1,'예제 녹음을 넣고 촬영 소리를 절반 이하로 낮춰요.',
          tools('sound'),'voice',!!scene.voice&&scene.volume<=.5&&scene.voiceVolume>0)
      case 'news': case 'camera': {
        const camera=id==='camera'
        const panel=<NewsPanel {...controls} practice={{file:camera?data.video:data.photo,camera:data.video}}/>
        if(camera) return task(scene.media?2:0,'스튜디오에서 예제 영상을 찍거나 ‘내 영상 넣기’를 눌러요.',
          panel,'news-camera',!!scene.media)
        if(!scene.news?.side) return task(1,'‘옆 자료 넣기’로 사진을 넣어요.',panel,'news-side')
        return task(2,'사진은 그대로 두고 뉴스 제목을 고쳐요.',panel,'news-title',
          !!scene.news.title.trim()&&scene.news.title!=='오늘의 주요 뉴스')
      }
      case 'check': {
        const news=scene.news!
        if(!stage) return task(0,'예시 뉴스에 빠진 내용을 찾아요.',
          action('1번 · 출처 없음 · 날짜 없음 · 고치기',()=>advance(1)))
        if(news.side!==data.school) return task(1,'달리기 사진을 쓸 허락을 받지 못했어요.',
          action('허락받은 사진으로 교체',()=>update({...scene,news:{...news,side:data.school}})))
        return task(2,'학교 사진을 찍은 모둠과 찍은 날을 써요.',<>
          <label>자료 출처<input placeholder="예) 우리 모둠" value={news.source}
            onChange={e=>update({...scene,news:{...news,source:e.target.value}})} maxLength={24}/></label>
          <label>자료 날짜<input placeholder="예) 10월 10일" value={news.date}
            onChange={e=>update({...scene,news:{...news,date:e.target.value}})} maxLength={16}/></label>
        </>,'',!!news.source.trim()&&!!news.date.trim())
      }
      case 'start': case 'media': {
        if(!stage) return task(0,id==='start'?'자유 편집을 시작해요.':'장면 추가를 눌러요.',
          action(id==='start'?'자유 편집':'장면 추가',()=>advance(1)))
        if(stage===1) return task(1,'연습 자료함에서 이어달리기 사진을 골라요.',<>
          {action('손상된 파일',()=>notify('열 수 없는 파일이에요. 먼저 넣은 자료는 남아 있어요. 다른 사진을 골라요.'),'outline')}
          {action('이어달리기 사진',()=>{
            const scenes=id==='start'?[newScene(data.photo)]:[first,newScene(data.photo)]
            change({...p,index:scenes.length-1,scenes,time:0});advance(2)
          })}</>)
        return task(2,'선택한 장면을 확인해요.',<p>장면 {p.scenes.length}개 · 사진 4초</p>,'',p.scenes.some(s=>s.media===data.photo))
      }
      case 'play':
        if(!stage) return task(0,'전체 화면에서 두 번째 장면으로 이동해요.',action('전체 화면',()=>{advance(1);preview(0)}))
        if(stage===2) return task(2,'같은 장면에서 자막을 넣어 봐요.',tools('captions'),'',true)
        return task(p.index===1?2:1,'두 번째 장면에서 멈추고 ‘여기 고치기’를 눌러요.',<>
          {action('두 번째 장면으로',()=>change({...p,index:1,time:0}),'tint')}
          {action('여기 고치기',()=>{play(false);if(p.index===1) advance(2);else notify('아직 첫 장면이에요. 두 번째 장면을 찾아요.')})}
        </>)
      case 'cleanup': {
        const copy='운동장 소식 사본'
        if(stage===1) return task(1,'지울 이름이 ‘운동장 소식 사본’인지 확인해요.',<>
          <p>‘{copy}’을 지울까요? 갤러리 원본은 남아요.</p>
          {action('취소',()=>advance(0),'outline')}
          {action('작품 지우기',()=>{setCopies(copies.filter(c=>c!==copy));advance(2)},'danger')}
        </>)
        if(copies.includes(copy)) return task(0,'저장 공간이 부족해요. 연습 목록에서 필요 없는 사본만 골라요.',<>
          {copies.map(c=><button className="outline" key={c} onClick={()=>{
            if(c!==copy) return notify('이건 다른 모둠의 뉴스예요. 내 사본을 골라요.')
            notify('');advance(1)
          }}>{c} 삭제</button>)}
        </>)
        return task(2,'공간이 생겼어요. 다시 저장해 봐요.',<>
          <p>남은 작품 · {copies.join(', ')}<br/>갤러리 원본도 그대로예요.</p>
          {saved?<p>연습 자료함에 저장했어요.</p>:action('다시 시도',()=>save(p))}
        </>,'',copies.includes('학교 뉴스')&&saved?.id===p.id)
      }
      case 'backup': case 'resume': {
        const backup=id==='backup'
        if(!saved) return task(1,backup?'예제 작품의 편집용 백업을 만들어요.':'다음 시간에 찾을 별칭을 쓰고 작업을 저장해요.',<>
          {!backup&&<label>작품 별칭<input maxLength={24} value={name} onChange={e=>rename(e.target.value)}/></label>}
          {action(backup?'편집용 백업':'적용하고 저장',()=>{
            if(!backup&&!name.trim()) return notify('작품 별칭을 먼저 써요.')
            save({...p,name:name.trim()||'운동장 소식'})
            notify('연습 자료함에 저장했어요.')
          })}
        </>)
        if(!stage) return task(backup?2:4,'연습 자료함에서 저장한 작품을 열어요.',
          action(saved.name+(backup?' · 백업 불러오기':' · 이어서 만들기'),()=>{
            change({...saved,id:backup?uid():saved.id});advance(1)
          }))
        return task(backup?2:4,'열어 본 작품의 자막을 고쳐요.',tools('captions'),'caption-text',
          hasCaption&&first.captions[0]?.text!==saved.scenes[0].captions[0].text)
      }
      case 'save':
        if(!stage) return task(0,'발표할 파일을 만들려면 무엇을 눌러야 할까요?',<>
          {action('작업 저장',()=>notify('작업 저장은 다음에 고칠 때 써요. 발표하려면 영상 저장을 골라요.'),'outline')}
          {action('영상 저장',()=>{notify('');advance(1)})}</>)
        if(stage===1||stage===3) return task(1,stage===1?'연습용 파일 이름을 쓰고 ‘영상 만들기’를 눌러요.':'저장을 멈췄어요. 다시 시도해요.',<>
          <label>파일 이름<input maxLength={32} value={name} onChange={e=>rename(e.target.value)}/></label>
          {action(stage===1?'영상 만들기':'다시 시도',()=>{
            if(!name.trim()) return notify('파일 이름을 먼저 써요.')
            notify('');advance(stage===1?2:4)
          })}</>)
        if(stage===2) return task(2,'작품이 남는지 저장을 취소해 봐요.',action('저장 취소',()=>advance(3)))
        return task(2,'연습 자료함의 완성 파일을 열어요.',action(name+' · 파일 열기',()=>{
          save(p);advance(5);preview(0)
        }),'',!!saved)
    }
  }
  const {step,goal,body,target,success}=lesson()
  function locate(){
    help(true)
    const mark=target&&area.current?.querySelector<HTMLElement>('[data-help="'+target+'"]')
    const fallback=area.current?.querySelector<HTMLElement>('.vg-panel :is(button:enabled, input:not([hidden]), textarea)')
    const element=mark||fallback
    element?.focus()
    element?.scrollIntoView({block:'nearest'})
  }
  const full=id==='play'&&stage===1
  return <div className={'vg-layout vg-exercise'+(full?' vg-full':'')} ref={area}>
    <div>
      <div className="vg-screen"><Player key={run} project={p} playing={playing&&active} onFrame={t=>head.current?.(t)} onTime={(index,time)=>{
        set(prev=>({...prev,index,time}))
        if(stop.current!==undefined && time>=stop.current) play(false)
      }} onEnd={()=>play(false)} notify={notify}/></div>
      <div className="vg-transport">
        <button aria-label={playing?'멈춤':'재생'} className="primary" onClick={()=>playing?play(false):preview(p.time>=scene.length?0:p.time)}>
          {playing?<Pause size={18}/>:<Play size={18}/>}</button>
        <input data-help="seek" type="range" aria-label="재생 위치" min="0" max={scene.length} step=".1" value={p.time} onChange={e=>seek(+e.currentTarget.value)}/>
        {p.time.toFixed(1)}초 / {+scene.length.toFixed(1)}초
      </div>
      <div className="vg-pair">
        <button className="outline" onClick={()=>review(step)}><ImageIcon size={19}/>화면 보기</button>
        <button className="outline" onClick={retry}><RotateCcw size={19}/>다시 연습</button>
      </div>
      <button className="vg-back" onClick={close}><ArrowLeft size={20}/>내 작품으로</button>
    </div>
    <div className="vg-instructions">
      <section aria-live="polite">
        <strong>{success?'연습 성공!':`연습 중　${step+1} / ${lessons[id].steps.length}`} · 연습용 작품</strong>
        <h3>{success?'재생해서 결과를 확인해 보세요.':goal}</h3>
        {message&&<p>{message}</p>}
      </section>
      {success?<button className="primary" onClick={()=>preview(id==='transition'?3:0,undefined,0)}><Play size={18}/>결과 재생</button>
        :<button className="tint" onClick={locate}><Lightbulb size={18}/>어디를 눌러요?</button>}
      {hint&&!success&&<p>{lessons[id].steps[step]}</p>}
      <div className="vg-panel">
        {body}
      </div>
    </div>
  </div>
}
