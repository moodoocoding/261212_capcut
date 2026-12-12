# 우리반 영상실

- PRD.md, docs/spec.md와 관련 설계 결정을 먼저 살핀다. 초등 5~6학년이 안내만 보고 다음 수업까지 스스로 편집할 수 있어야 한다.
- TypeScript strict와 React를 사용한다. 기기 밖으로 미디어나 편집 정보를 보내지 않는다. 분석 도구나 원격 글꼴을 추가하지 않는다. 학생의 원본과 개인정보를 저장소, 예시, 이슈에 넣지 않는다.
- npm ci, npm test, npm run build로 확인한다. 작업 저장, 파일 저장, 실패 복구를 실제 브라우저에서 확인한다. 안내 사진은 구현한 화면을 예시 자료로 캡처한다. 실험한 환경과 미확인 범위를 기록한다.

## Agent skills

### Issue tracker

개발 과제는 GitHub Issues에서 관리한다. docs/agents/issue-tracker.md 참고.

### Triage labels

요청 분류는 다섯 기본 라벨을 사용한다. docs/agents/triage-labels.md 참고.

### Domain docs

단일 프로젝트 용어와 설계 결정을 관리한다. docs/agents/domain.md 참고.
