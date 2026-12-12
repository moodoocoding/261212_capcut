# 우리반 영상실

초등 5~6학년이 로그인 없이 학교 사진과 영상을 편집하고 다음 수업에 이어서 만드는 웹앱입니다. 첫 사용 때는 인터넷에 연결해서 화면에 **오프라인 준비 완료**가 표시될 때까지 기다립니다.

**앱 0.2.1 · 교실 시험 준비본**
개발 컴퓨터에서 검증했습니다. 학교의 갤럭시 탭 S6 Lite, 교실 PC, 학생 대상 시험은 [검수 과제 #8](https://github.com/moodoocoding/261212_capcut/issues/8)에 남아 있습니다.

![예시 작품을 연 실제 타임라인 편집 화면](docs/screens/timeline.jpg)

## 수업 전 기기 점검

[태블릿에서 기기 점검 열기](https://261212capcut.vercel.app/#device-check) · [QR 코드가 있는 한 장 안내문](docs/device-check.pdf) · [측정 방법과 한계](docs/device-check.md)

첫 화면 아래의 **기기 점검**에서 720p 영상 두 개와 효과음을 8초간 재생합니다. **마이크로 점검**을 눌러야 녹음 권한을 요청합니다. 이어폰을 빼고, 블루투스를 끄고, 조용한 곳에서 신호음을 확인하세요. **결과 받기**는 수치와 안내 문구만 텍스트로 내려받습니다. 점검에 학생 자료가 필요하지 않습니다.

## 학생이 처음 써 볼 때

1. **자유 편집**에서 사진이나 영상을 고르거나 첫 화면의 예시 작품을 엽니다. 시간 눈금을 누르거나 끌어 빨간 재생 막대를 옮깁니다. 장면 그림 사이에서 전환을 정합니다.
2. **영상 겹치기**로 영상이나 사진을 올리고 **소리 넣기**로 음악을 추가합니다. 보라색과 초록색 막대를 끌어 시작을 옮기고, 눌러서 길이와 음량 등을 바꿉니다. 한 줄에 20개까지 차례로 놓을 수 있습니다.
3. **자막**에 한 문장을 쓰거나 대본 한 줄을 자막 하나로 바꿉니다. **소리 → 내 목소리 녹음**에서 3·2·1이 끝나면 선택한 장면을 보며 말합니다. 다시 듣고 ‘이 녹음 사용’을 누릅니다.
4. **따라 하기**를 누르면 실제 화면 사진을 확대하고 별도 예시 작품으로 연습할 수 있습니다. 20개 주제, 67단계의 가로·세로 사진 134장을 제공합니다.
5. **뉴스 만들기**에서 스튜디오를 골라 책상, 자료 화면, 제목과 역할을 바꿉니다. 합성 촬영은 시험 기능입니다. 학교 기기에서 검증하기 전에는 준비한 영상을 넣어 보세요.

[겹친 화면 편집](docs/screens/layer.jpg) · [녹음 준비](docs/screens/countdown.jpg) · [녹음 중](docs/screens/voice.jpg) · [첫 화면](docs/screens/home.jpg) · [뉴스 편집](docs/screens/news.jpg) · [화면 안내](docs/screens/guide.jpg) · [직접 연습](docs/screens/practice.jpg)

## 수업을 마칠 때

| 목적 | 방법 |
| --- | --- |
| 같은 기기에서 계속 고치기 | ‘오늘은 여기까지’에서 작업 저장 시각과 별칭을 확인합니다. 다음 수업에 같은 기기·주소·브라우저에서 ‘이어서 만들기’를 엽니다. |
| 기기를 바꾸거나 브라우저 기록을 지울 때 | ‘편집용 백업’으로 .vroom 파일을 만듭니다. 다른 기기에서 새 작품으로 열리는지 확인한 뒤 원래 작품을 정리합니다. |
| 학급에 발표하기 | ‘영상 저장’으로 720p 파일을 만듭니다. MP4를 우선하고 기기에 따라 WebM을 제공합니다. 받은 파일을 교실 PC에서 재생해 확인합니다. |

**공용 기기 주의**  학생 영상과 작업은 기기 안에서 처리합니다. 같은 브라우저를 쓰는 다른 학생도 작품을 열 수 있고 브라우저 데이터를 지우면 작업도 사라질 수 있습니다. 백업에는 원본 사본이 들어 있으며 암호화되지 않습니다. 선생님이 인수한 뒤 기기에 남은 작업과 내려받은 파일을 확인하세요. 공개 저장소와 이슈에 학생 자료나 작성한 관찰표를 올리지 마세요.

## 선생님을 위한 문서

- [제품 요구사항 원문](PRD.md) · [PRD v0.7 PDF](docs/PRD-v0.7.pdf) · [편집용 Word](docs/PRD-v0.7.docx)
- [시험용 작품 3개와 검수표 ZIP](docs/classroom-kit.zip) · [시험 방법과 신호음 시각](docs/classroom.md)
- [교실 검수표 Excel](docs/검수표-v0.6.xlsx)에는 기기 검수 31개, 학생 관찰 과제 6개, 개발 환경과 학교 시험의 차이, 모델별 파일 시험 9회가 있습니다.
- [초판 개발 명세](docs/spec.md) · [영상 처리 시험 기록](docs/engine-verification.md) · [구현과 검증 현황](https://github.com/moodoocoding/261212_capcut/issues/1)
- PRD 2절의 교과 활동은 공개 수업 자료를 바탕으로 정리했습니다. 학교 채택 교과서의 판본과 쪽수는 대조가 필요합니다.

## 개발과 검증

Node.js 22.12 이상과 npm을 권장합니다. TypeScript, React, Vite로 구성했습니다. 연결된 GitHub main을 통해 Vercel에서 자동 빌드하며 결과 디렉터리는 dist입니다.

```sh
npm ci
npm run dev
```

브라우저 시험에는 Chromium이 필요합니다. 기본 위치는 /usr/bin/chromium입니다. 다른 위치에서는 CHROMIUM, CHROMIUM_BIN, CHROMIUM_PATH를 같은 실행 파일로 지정합니다.

```sh
npm test
npm run build
node scripts/storage.mjs
node scripts/shell.mjs
node scripts/timeline.mjs
node scripts/voice.mjs
node scripts/timing.mjs
node scripts/device.mjs
npm run preview -- --host 127.0.0.1 --port 4173 --strictPort
```

미리보기 서버가 실행 중일 때 다른 터미널에서 다음 두 시험을 차례로 실행합니다. 촬영 시험은 Chromium의 가상 장치를 사용합니다.

```sh
node scripts/check-guide.mjs http://127.0.0.1:4173/
node scripts/news-smoke.mjs http://127.0.0.1:4173/
```

시험용 작품은 빌드 후 `node scripts/classroom.mjs --export`로 만들 수 있습니다. 예시 자료와 합성 신호음만 사용합니다. .scratch/classroom에 .vroom 파일 3개와 각 작품을 실제 앱에서 열어 만든 영상이 저장됩니다.

화면 변경 후에는 빌드한 다음 `node scripts/guide.mjs`로 예시 작품의 사진을 다시 찍고 `npm run build`로 오프라인 자료도 갱신합니다. 개발용 시안과 수업용 안내 사진은 구분합니다.

[사용한 자료와 라이선스](public/NOTICE.txt) · [기기 내 저장 결정](docs/adr/0001-local.md) · [타임라인 설계](docs/adr/0003-timeline.md)
