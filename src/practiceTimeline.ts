import {duration,type Project,type Layer} from './types'
import {sceneStart} from './layers'

export type TrackLesson='timeline'|'timing'|'bell'|'stickers'|'photos'
export type Progress = {selected?:string;played?:boolean;bellId?:string;overlaid?:boolean;sought?:boolean;originals?:Layer[]}
export const schoolOverlay=(p:Project)=>duration(p)===16&&p.layers?.some(l=>l.name==='학교 전경'&&l.start>=4&&l.start<12)

const task=(step:number,goal:string,target:string,success=false)=>({step,goal,target,success})

export function timelineTask(id:TrackLesson,p:Project,progress:Progress) {
  if(id==='timing'){
    const caption=p.scenes[1]?.captions.find(c=>c.text==='달려라, 우리 반!')
    if(!caption) return task(0,'응원 문장이 달라졌어요. 되돌리기로 원래 글을 찾아요.','practice-undo')
    const start=sceneStart(p,1)
    if(start+caption.from===5 && start+caption.to===8){
      if(progress.played) return task(3,'5초에 나타나고 8초에 사라져요.','caption-preview',true)
      if(p.index!==1) return task(3,'응원 글을 다시 눌러서 재생해 봐요.','caption-clip')
      return task(3,'‘이 자막만 재생’을 눌러 3초 동안 글이 보이는지 끝까지 확인해요.','caption-preview')
    }
    if(progress.selected!==caption.id || p.index!==1) return task(0,'노란 줄에서 ‘달려라, 우리 반!’을 눌러요.','caption-clip')
    if(start+caption.from!==5) return task(1,'시작도 바뀌었어요. 시작을 5초로 맞춰요.','caption-from')
    return start+caption.to===9 ? task(1,'오른쪽 끝을 8초로 당겨요. 끝 − 버튼을 열 번 눌러도 돼요.','caption-to')
      :task(2,'끝을 8초에 맞춰요. − 또는 +로 0.1초씩 바꿔요.','caption-times')
  }
  const layers=p.layers??[]
  const at=sceneStart(p,p.index)+p.time
  if(id==='timeline'){
    const pictures=layers.filter(l=>l.media.kind!=='audio')
    const music=layers.filter(l=>l.media.kind==='audio')
    const originals=progress.originals??[]
    const adjusted=pictures.some(l=>originals.some(o=>o.id===l.id && (o.size!==l.size || o.position!==l.position)))
    const moved=music.some(l=>originals.some(o=>o.id===l.id && o.start!==l.start))
    if(!progress.sought) return task(0,'시간 눈금을 눌러 빨간 막대를 옮겨요.','ruler')
    if(!pictures.length) return task(1,'‘화면 겹치기’ 줄에서 ‘내 파일’을 눌러 예제 사진을 올려요.','add-overlay')
    if(!adjusted) return task(2,'보라색 막대를 눌러 사진의 위치나 크기를 바꾸고 적용해요.','overlay-clip')
    if(!music.length) return task(3,'‘소리 넣기’ 줄에서 ‘내 파일’을 눌러 예제 효과음을 넣어요.','add-audio')
    return task(3,moved?'사진과 소리의 자리를 바꿨어요.':'초록색 막대를 끌거나 눌러 시작 시간을 바꿔요.','audio-clip',moved)
  }
  if(id==='bell'){
    const music=layers.find(l=>l.name==='신나는 발걸음')
    const bell=layers.find(l=>l.name==='시작 종')
    if(!music || music.start!==0 || music.length!==16 || !music.volume || music.follow)
      return task(0,'원래 음악도 계속 들려야 해요. 되돌리기를 눌러요.','practice-undo')
    if(bell && bell.follow && bell.volume && bell.lane===2 && bell.id===progress.bellId &&
       bell.start===10.5 && p.scenes[1]?.media?.kind==='image' && p.scenes[1].length===4 &&
       p.scenes[2]?.captions.some(c=>c.text==='출발!' && c.from===2.5))
      return task(5,'사진이 4초 늘어 종도 출발 신호를 따라 10.5초에 울려요.','audio-clip',true)
    if(p.scenes.length!==3) return task(3,'되돌려요. 종을 먼저 맞춘 뒤 1번 장면 뒤에 사진을 넣어요.','practice-undo')
    if(!bell){
      if(layers.length>1) return task(2,'다른 자료를 넣었어요. 되돌린 뒤 ‘시작 종’을 골라요.','practice-undo')
      if(at===6.5) return task(2,'기본 자료함에서 ‘시작 종’을 듣고 소리 2에 넣어요.','library')
      return at===0 ? task(0,'재생하면서 ‘출발!’이 처음 보이는 때를 찾아요.','practice-play')
        :task(1,'빨간 막대를 6.5초에 맞춰요. − 또는 +로 조금씩 옮겨요.','ruler')
    }
    if(!bell.follow || !bell.volume || bell.start!==6.5 || bell.lane!==2)
      return task(2,'종을 되돌려요. 6.5초에 ‘시작 종’을 넣고 장면과 함께 이동해요.','practice-undo')
    return p.index===0 ? task(4,'기본 자료함에서 ‘사진’을 골라 1번 뒤에 장면으로 이어 붙여요.','library')
      :task(3,'종을 맞췄어요. 사진을 끼울 자리 바로 앞인 1번 장면을 눌러요.','scene')
  }
  if(id==='stickers'){
    const badge=layers.find(l=>l.name==='우리 반 뉴스')
    const star=layers.find(l=>l.name==='최고예요!')
    if(!badge || badge.start!==4 || (layers.length>1&&!star))
      return task(1,'되돌려요. ‘우리 반 뉴스’는 남기고 ‘최고예요!’를 넣어요.','practice-undo')
    if(!star) return at<4 || at>=8 ? task(0,'2번 장면을 눌러 ‘우리 반 뉴스’를 찾아요.','scene')
      :task(2,'기본 자료함의 꾸미기에서 ‘최고예요!’를 골라 화면 2에 넣어요.','library')
    if(star.lane!==2 || star.start<4 || star.start>=badge.start+badge.length)
      return task(2,'두 스티커가 동시에 보여야 해요. 되돌려서 4초에 다시 넣어 봐요.','practice-undo')
    if(star.position===badge.position) return task(3,'막대를 눌러 한 스티커를 다른 자리로 옮겨요.','overlay-clip')
    return task(3,'화면 1과 2에서 두 스티커가 함께 보여요.','overlay-clip',true)
  }
  if(progress.overlaid && !layers.length && duration(p)===20 && p.scenes[2].credit.includes('학교 전경'))
    return task(4,'학교 사진이 새 장면으로 이어져서 20초가 됐어요.','scene',true)
  if(schoolOverlay(p)) return task(2,'사진을 겹치면 그대로 16초예요. ‘되돌리기’를 눌러요.','practice-undo')
  if(layers.length || duration(p)!==16) return task(2,'되돌린 뒤 2번 장면에서 학교 전경을 다시 골라요.','practice-undo')
  if(p.index!==1) return task(0,'2번 이어달리기 장면을 눌러요.','scene')
  return progress.overlaid ? task(3,'이번에는 기본 자료함의 학교 전경을 2번 뒤에 이어 붙여요.','library')
    :task(1,'기본 자료함에서 사진의 ‘학교 전경’을 골라 화면에 겹쳐요.','library')
}
