# 룰렛 퀴즈

Node.js 20 환경에서 프로젝트 루트에서 실행합니다.

```sh
npm ci
git config --local core.hooksPath .githooks
npm run dev
```

http://localhost:3000 에서 서버 연결, 방 생성과 코드 조회를 확인합니다. PORT로 포트를 변경할 수 있습니다. 방은 메모리에 5분간 유지됩니다. 참가와 재접속, 게임 진행, 3D 장면은 아직 구현 전입니다.

- npm test — 방 API 검사
- npm run check — TypeScript 검사
- npm run build — 타입 검사 및 서버와 클라이언트 빌드
- npm start — 빌드 결과를 한 서버에서 제공
- GET /healthz — 서버 상태 확인

기획서.md와 API명세.md를 기준으로 개발합니다. 새로 클론할 때마다 위 Git 설정을 실행합니다. 훅 실행 권한이 없다면 chmod +x .githooks/pre-commit 을 실행합니다.
