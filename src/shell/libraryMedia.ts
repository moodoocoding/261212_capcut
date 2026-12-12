import {readAsset} from '../media'
import {studios} from '../newsRender'
import type {News} from '../types'
import {sound,type SoundId} from './librarySound'
import {illustration} from './libraryArt'

export const sections={photo:'사진',background:'배경',sticker:'꾸미기',fx:'효과음',music:'배경 음악'}
export type Section=keyof typeof sections
export type Studio=News['studio']
type Photo='school'|'relay'|'cheer'|'sprout'
type Picture='blue'|'campus'|'weather'|'science'
type Sticker='badge'|'star'|'observe'|'location'|'arrow'|'circle'
type Item={name:string;duration:number}&(
  {section:'photo';id:Photo} |
  {section:'background';id:Picture;studio?:Studio} |
  {section:'sticker';id:Sticker} |
  {section:'fx'|'music';id:SoundId}
)

export const materials:Item[]=[
  {section:'photo',id:'school',name:'학교 전경',duration:4},
  {section:'photo',id:'relay',name:'이어달리기',duration:4},
  {section:'photo',id:'cheer',name:'응원단',duration:4},
  {section:'photo',id:'sprout',name:'새싹 관찰',duration:4},
  {section:'background',id:'blue',name:studios.blue.name,studio:'blue',duration:4},
  {section:'background',id:'campus',name:studios.school.name,studio:'school',duration:4},
  {section:'background',id:'weather',name:studios.weather.name,studio:'weather',duration:4},
  {section:'background',id:'science',name:'과학 관찰판',duration:4},
  {section:'sticker',id:'badge',name:'우리 반 뉴스',duration:4},
  {section:'sticker',id:'star',name:'최고예요!',duration:3},
  {section:'sticker',id:'observe',name:'관찰 중',duration:4},
  {section:'sticker',id:'location',name:'현장 연결',duration:4},
  {section:'sticker',id:'arrow',name:'화살표',duration:4},
  {section:'sticker',id:'circle',name:'강조 원',duration:4},
  {section:'fx',id:'bell',name:'시작 종',duration:1.5},
  {section:'fx',id:'pop',name:'톡톡',duration:1},
  {section:'fx',id:'win',name:'성공!',duration:2},
  {section:'fx',id:'clap',name:'박수',duration:2.5},
  {section:'fx',id:'paper',name:'종이 넘김',duration:1},
  {section:'fx',id:'sweep',name:'전환음',duration:1},
  {section:'music',id:'upbeat',name:'신나는 발걸음',duration:16},
  {section:'music',id:'morning',name:'조용한 아침',duration:16},
  {section:'music',id:'theme',name:'뉴스 시작곡',duration:16},
  {section:'music',id:'calm',name:'차분한 설명곡',duration:16}
]

export type MaterialId=Item['id']
export function material(id:MaterialId) {
  return materials.find(item=>item.id===id)!
}

export async function libraryAsset(id:MaterialId) {
  const item=material(id)
  if(item.section==='photo') {
    const response=await fetch('/examples/'+item.id+'.webp')
    if(!response.ok) throw Error('사진이 없어요. 다른 자료를 고르거나 앱을 다시 열어요.')
    return readAsset(await response.blob())
  }
  if(item.section==='background'||item.section==='sticker') {
    if(item.section==='sticker') await document.fonts.load('850 88px "Pretendard Variable"')
    const image=illustration(item.id,item.name,item.section==='background'?item.studio:undefined)
    const blob=await new Promise<Blob>((resolve,reject)=>image.toBlob(result=>result?resolve(result):reject()))
    return {...await readAsset(blob),duration:item.duration}
  }
  return readAsset(sound(item.id,item.duration))
}
