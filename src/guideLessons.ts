import { Trash2, ArrowLeftRight, BookOpen, Captions, Clapperboard, Files, Film, Images, Mic, MonitorPlay, Newspaper, Radio, Save, Scissors, Split, Text, Video, type LucideIcon } from 'lucide-react'
import type {Topic} from './types'

type Lesson = {name:string; wish:string; icon:LucideIcon; steps:string[]}
export type LessonId = Topic | 'script' | 'title' | 'split' | 'play' | 'overlap' | 'check' | 'cleanup'
export const lessons:Record<LessonId, Lesson> = {
  start:{name:'자유 편집', wish:'첫 작품을 만들고 싶어요', icon:Clapperboard, steps:[
    '처음 화면에서 ‘자유 편집’을 눌러요.',
    '‘사진·영상 고르기’를 눌러 자료를 넣어요.',
    '준비된 장면을 재생해 봐요.',
  ]},
  media:{name:'자료 넣기', wish:'사진을 더 넣고 싶어요', icon:Images, steps:[
    '장면 줄에서 ‘장면 추가’를 눌러요.',
    '사진이나 영상을 골라요. 열리지 않는 자료만 다시 골라도 돼요.',
    '장면 줄 끝에 새 사진이 들어갔는지 봐요.',
  ]},
  title:{name:'글 화면', wish:'첫 장면에 제목을 넣고 싶어요', icon:Text, steps:[
    '‘자료’에서 ‘글 화면 추가’를 눌러요.',
    '첫 화면에 나올 글을 쓰고 색을 골라요.',
    '글 화면을 골라 ‘앞으로’를 눌러 맨 앞에 놓아요.',
  ]},
  play:{name:'재생과 수정', wish:'보면서 고치고 싶어요', icon:MonitorPlay, steps:[
    '미리보기 옆에서 전체 화면을 열어요.',
    '고치고 싶은 장면에서 멈춰요.',
    '‘여기 고치기’를 눌러 편집하던 곳으로 돌아와요.',
  ]},
  cut:{name:'자르기', wish:'앞부분을 자르고 싶어요', icon:Scissors, steps:[
    '‘자르기’를 열고 재생 줄을 2초로 옮겨요.',
    '‘여기서 시작’을 눌러 앞 2초를 빼요.',
    '남은 길이가 6초이면 ‘적용’을 눌러요.',
    '재생해서 남긴 부분을 확인해요.',
  ]},
  split:{name:'나누기와 복구', wish:'잘못 뺀 장면을 되돌리고 싶어요', icon:Split, steps:[
    '나눌 곳에서 멈추고 ‘여기서 나누기’를 눌러요.',
    '빼고 싶은 조각을 골라 ‘빼기’를 눌러요.',
    '위에서 ‘되돌리기’를 누르면 그 장면이 돌아와요.',
  ]},
  order:{name:'순서와 길이', wish:'사진을 맨 앞으로 옮기고 싶어요', icon:Film, steps:[
    '장면 줄에서 옮길 사진을 골라요.',
    '‘앞으로’를 누르거나 사진을 끌어 맨 앞에 놓아요.',
    '‘자르기’에서 사진이 보일 시간을 바꿔요.',
  ]},
  transition:{name:'화면 전환', wish:'장면을 부드럽게 잇고 싶어요', icon:ArrowLeftRight, steps:[
    '두 장면 사이의 ‘전환’을 눌러요.',
    '‘천천히 바꾸기’를 골라요.',
    '미리 본 뒤 ‘적용’을 누르면 같은 길이로 부드럽게 이어져요.',
  ]},
  captions:{name:'자막 넣기', wish:'영상에 글을 쓰고 싶어요', icon:Captions, steps:[
    '장면 줄에서 글을 넣을 장면을 골라요.',
    '‘자막’을 눌러 자막 도구를 열어요.',
    '자막 내용을 쓰고 미리보기에서 글을 확인해요.',
  ]},
  overlap:{name:'겹친 자막', wish:'두 자막이 모두 보이게 하고 싶어요', icon:Captions, steps:[
    '동시에 나오는 두 자막의 위치가 같으면 글이 겹쳐요.',
    '겹침 안내에서 ‘빈 곳으로 옮기기’를 눌러요.',
    '자막 위치를 직접 골라도 돼요. 두 문장이 모두 보이는지 확인해요.',
  ]},
  script:{name:'대본 자막', wish:'대본을 여러 자막으로 나누고 싶어요', icon:BookOpen, steps:[
    '‘자막’에서 ‘대본으로 만들기’를 눌러요.',
    '문장마다 줄을 바꿔서 써요.',
    '만들어진 자막을 하나씩 골라 확인해요.',
  ]},
  sound:{name:'소리와 녹음', wish:'내 목소리를 넣고 싶어요', icon:Mic, steps:[
    '‘소리’를 눌러 녹음 도구를 열어요.',
    '‘내 목소리 녹음’을 누른 뒤 말을 마치면 멈춰요.',
    '촬영 소리를 낮춰 목소리가 잘 들리는지 들어 봐요.',
  ]},
  news:{name:'뉴스 꾸미기', wish:'우리 학교 소식을 전하고 싶어요', icon:Newspaper, steps:[
    '처음 화면에서 ‘뉴스 만들기’를 눌러요.',
    '쓸 배경을 골라요.',
    '소식에 어울리는 제목을 쓰고 뉴스 화면을 확인해요.',
  ]},
  camera:{name:'뉴스 촬영', wish:'앵커가 되어 보고 싶어요', icon:Radio, steps:[
    '뉴스에서 ‘스튜디오에서 찍기’를 찾아요.',
    '찍을 수 없을 때는 ‘내 영상 넣기’로 미리 찍은 영상을 골라요.',
    '얼굴을 가리지 않도록 책상 위치를 맞춰요.',
  ]},
  resume:{name:'작업 저장', wish:'다음 수업에 이어서 만들고 싶어요', icon:Save, steps:[
    '편집기 위쪽에서 작품 별칭을 눌러요.',
    '다음 시간에 알아볼 수 있는 별칭을 쓰고 ‘적용’을 눌러요.',
    '‘오늘은 여기까지’를 눌러요.',
    '‘적용하고 저장’을 누르고 저장 완료를 확인해요.',
    '저장이 끝나면 처음 화면에서 ‘이어서 만들기’를 눌러요.',
  ]},
  cleanup:{name:'저장 실패와 정리', wish:'저장 공간이 부족해요', icon:Trash2, steps:[
    '저장할 공간이 부족하면 선생님과 함께 필요 없는 사본만 골라요.',
    '지울 작품의 별칭을 확인해요. 내 사본이 아니면 ‘취소’를 눌러요.',
    '공간을 확보하면 저장에 실패한 작품에서 ‘다시 시도’를 눌러요.',
  ]},
  backup:{name:'편집용 백업', wish:'다른 기기에서도 고치고 싶어요', icon:Files, steps:[
    '‘오늘은 여기까지’를 누르고 작업을 저장해요.',
    '‘편집용 백업’으로 원본과 편집 내용을 한 파일에 담아요.',
    '다른 기기에서 백업을 불러오면 새 작품이 열려요.',
  ]},
  check:{name:'발표 전 점검', wish:'사진 허락과 출처를 확인하고 싶어요', icon:Newspaper, steps:[
    '‘영상 저장’에서 출처가 빠진 장면의 ‘고치기’를 눌러요.',
    '허락받은 자료로 바꾸고 ‘로고·장소·출처·날짜’를 열어요.',
    '사진을 어디서 구했고 언제 찍었는지 적어요.',
  ]},
  save:{name:'영상 저장', wish:'발표할 영상 파일을 만들고 싶어요', icon:Video, steps:[
    '위에서 ‘영상 저장’을 눌러요.',
    '이름을 정하고 허락받은 자료인지 확인해요.',
    '‘영상 만들기’를 누르고 끝나면 파일을 열어 확인해요.',
  ]},
}
