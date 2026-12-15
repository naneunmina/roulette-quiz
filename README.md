# 룰렛 퀴즈

Node.js 20 환경에서 프로젝트 루트에서 실행합니다.

```sh
npm ci
npm run dev
```

http://localhost:3000 에서 서버 연결, 방 생성과 코드 조회를 확인합니다. PORT로 포트를 변경할 수 있습니다. 방은 메모리에 5분간 유지됩니다. 참가와 재접속, 게임 진행, 3D 장면은 아직 구현 전입니다.

- npm test — 방 API 검사
- npm run check — TypeScript 검사
- npm run build — 타입 검사 및 서버와 클라이언트 빌드
- npm start — 빌드 결과를 한 서버에서 제공
- GET /healthz — 서버 상태 확인

기획서.md와 API명세.md를 기준으로 개발합니다. npm ci로 Husky 훅을 설치합니다. 훅 복구는 npm run prepare로 실행합니다.

## 협업

[팀 규칙](docs/CONVENTION.md)에 따라 dev에서 feature/이슈번호 브랜치를 만들고 dev로 PR을 올립니다. main에는 dev에서만 PR을 올립니다. 로컬 훅이 main 커밋과 origin/main 푸시를 차단합니다.

npm run format으로 서식을 정리합니다. PR과 dev 푸시에서 다음 검사를 실행합니다.

```sh
npm run format:check && npm run lint && npm run build && npm test
```

PR 커밋 메시지는 대상 브랜치의 .githooks/commit-msg로 검사합니다. 최초 도입 시 대상 브랜치에 훅이 없으면 경고만 표시합니다.
