import {newCaption,newProject,newScene} from './types'
import {placeLayer} from './layers'
import {libraryAsset} from './shell/libraryMedia'
import type {TrackLesson} from './practiceTimeline'

// The guide photographs and the interactive exercises use the same local media.
export async function practiceProject(id:TrackLesson) {
  const [first,race,last]=(await Promise.all([libraryAsset('cheer'),libraryAsset('relay'),libraryAsset('school')])).map(newScene)
  race.length=8
  const p=newProject('우리 반 이어달리기',[first,race,last])
  if(id==='timing') race.captions=[newCaption('달려라, 우리 반!',5,1)]
  if(id==='bell') {
    race.captions=[{...newCaption('출발!',4,2.5),style:'yellow',size:'l'}]
    p.layers=[placeLayer(p,await libraryAsset('upbeat'),0,{volume:.18,name:'신나는 발걸음',follow:false})]
  }
  if(id==='stickers') p.layers=[placeLayer(p,await libraryAsset('badge'),4,{name:'우리 반 뉴스',sticker:true,follow:true})]
  return p
}
