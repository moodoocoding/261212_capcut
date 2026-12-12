import {newProject, newCaption, newScene} from '../types'
import {newsScene} from '../newsRender'
import {readAsset} from '../store'

export const examples = [
  {name:'우리 반 가을 운동회', img:'relay', duration:24, count:4},
  {name:'학교 소식 한 컷', img:'news', duration:30, count:4},
  {name:'강낭콩이 자라요', img:'sprout', duration:18, count:3}
]
async function photo(img:string, length:number, text='') {
  const response = await fetch('/examples/'+img+'.webp')
  if (!response.ok) throw Error('예시 사진을 불러오지 못했어요. 인터넷 연결을 확인해요.')
  const asset = await readAsset(await response.blob())
  return {...newScene(asset), length, credit:'우리반 영상실 예시', captions:text?[newCaption(text, length)]:[]}
}
export async function example(i:number) {
  const {name}=examples[i]
  if (i===0) {
    const start = await photo('school',6,'신나는 가을 운동회')
    const race = await photo('relay',8,'두근두근, 우리 반 이어달리기!')
    const cheer = await photo('cheer',6,'끝까지 힘내!')
    return {...newProject(name,[start,race,cheer,{...newScene(start.media),credit:start.credit,captions:[newCaption('우리 모두가 주인공!',4)]}]),index:1}
  }
  if (i===1) {
    const studio = newsScene('blue')
    const main = await photo('school',8)
    const first = {...studio,credit:main.credit, news:{...studio.news!,side:main.media,source:main.credit,title:'운동장에 생긴 그늘 쉼터',role:'학생 앵커'}}
    return newProject(name,[first,await photo('school',8,'운동장에 새 그늘이 생겼습니다.'),await photo('relay',8,'달리기를 마친 뒤에는'),await photo('cheer',6,'시원한 곳에서 쉬어 가요.')])
  }
  return newProject(name,[
    {...newScene(), length:5, background:'#007565', label:'강낭콩이 자라요'},
    await photo('sprout',8,'햇빛을 향해 잎이 펼쳐졌어요.'),
    {...newScene(), length:5, background:'#286559', label:'다음 주에는 얼마나 자랄까요?'}
  ])
}
