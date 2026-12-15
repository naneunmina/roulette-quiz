# 룰렛 퀴즈 API 명세

- 버전: v0.1 (MVP)
- 작성일: 2026-12-15
- 기준 문서: `기획서.md`
- 이 문서의 타입은 `shared/protocol.ts`에 그대로 옮겨 서버·클라이언트가 같이 쓴다.

---

## 0. 원칙

1. **서버가 유일한 판정자.** 클라이언트는 입력만 보내고, 결과는 서버가 알려준다.
2. **비밀 정보는 절대 클라이언트로 보내지 않는다.**
   - 실탄 위치
   - 문제 정답 (문제가 끝난 뒤 `reveal`로만 공개)
   - 저주 대상, 저주를 건 영혼
   - 승리한 영혼이 누구인지 (본인 제외)
   - 다른 플레이어의 `token`
3. **상태는 스냅샷 하나로.** 서버는 바뀔 때마다 `state:update`로 전체 화면 상태를 보낸다. 나머지 이벤트는 연출용 알림이다. 클라이언트는 `state:update`만 믿고 화면을 그린다.
4. **시간은 서버 시각(epoch ms).** 모든 `...At` 값은 서버 시각이다. 클라이언트는 `serverNow`로 시계 차이를 보정한다.
5. **클라이언트→서버 이벤트는 모두 ack 콜백을 받는다.**

---

## 1. REST API

같은 서버, 같은 주소에서 제공. 화면 파일(`client/dist`)도 같은 서버가 내보낸다.

### 1.1 `POST /api/rooms` — 방 만들기
요청 본문 없음.

응답 `201`
```json
{ "roomCode": "QKMZ" }
```
- 방 코드: 대문자 4자리, 헷갈리는 글자(I, O, L, 0, 1) 제외.
- 만든 사람은 이어서 `room:join`으로 들어간다. 첫 참가자가 호스트.
- 아무도 참가하지 않은 방은 5분 뒤 삭제.

### 1.2 `GET /api/rooms/:code` — 방 확인 (참가 전 코드 검증용)
응답 `200`
```json
{ "exists": true, "phase": "lobby", "playerCount": 3, "maxPlayers": 6 }
```
응답 `404`
```json
{ "exists": false }
```

### 1.3 `GET /healthz`
응답 `200` `ok`. Render 상태 확인과 서버 깨우기용.

---

## 2. Socket.IO 연결

```ts
import { io } from 'socket.io-client';
const socket = io(); // 같은 주소
```

### 2.1 ack 공통 형식
```ts
type Ack<T = {}> =
  | ({ ok: true } & T)
  | { ok: false; error: { code: ErrorCode; message: string } };
```

---

## 3. 공통 타입

```ts
type Phase =
  | 'lobby' | 'intro' | 'question' | 'aiming'
  | 'cursing' | 'shot' | 'result' | 'gameover';

type QuestionType = 'typing' | 'kordle' | 'math' | 'reaction' | 'oddone';

type PlayerStatus = 'alive' | 'soul';

interface PlayerPublic {
  id: string;          // 공개 ID (예: "p_7f3a")
  nickname: string;    // 1~10자
  seat: number;        // 0~5, 원탁 자리 순서 (시계 방향)
  status: PlayerStatus;
  connected: boolean;
  isHost: boolean;
}

interface GunPublic {
  chambersTotal: 6;
  chambersLeft: number;   // 재장전 후 6, 쏠 때마다 1 감소
}

interface QuestionPublic {
  id: string;
  type: QuestionType;
  payload: QuestionPayload;  // 5장 참고
  startedAt: number;
  endsAt: number;            // startedAt + 60000
  signaled?: boolean;        // reaction 전용. 신호가 이미 나갔는지
}

interface YouView {
  playerId: string;
  status: PlayerStatus;
  lockedUntil: number | null;     // 오답 잠금 해제 시각
  canAnswer: boolean;             // 지금 답을 낼 수 있는지 (잠금·시도 소진·연습 정답 반영)
  curseActive?: boolean;          // 영혼 전용. 내가 건 저주가 아직 살아있는지
  kordle?: KordleProgress;        // kordle 문제일 때만
  // 저주받았는지는 본인에게도 보내지 않는다
}

interface RoomView {
  roomCode: string;
  phase: Phase;
  phaseEndsAt: number | null;
  serverNow: number;
  round: number;                  // 1부터. 로비에서는 0
  players: PlayerPublic[];
  gun: GunPublic;
  question: QuestionPublic | null;
  shooterId: string | null;       // aiming, shot 단계의 사수
  aimTargetId: string | null;     // 사수가 현재 조준 중인 대상
  lastOutcome: RoundOutcome | null;
  winnerId: string | null;        // gameover
  you: YouView;
}

type RoundOutcome =
  | { kind: 'living'; winnerId: string }
  | { kind: 'soul' }              // 어떤 영혼인지 비공개
  | { kind: 'timeout' };
```

---

## 4. 이벤트

### 4.1 클라이언트 → 서버

| 이벤트 | 보낼 수 있는 단계 | 보내는 사람 |
|---|---|---|
| `room:join` | 언제나 | 누구나 |
| `room:leave` | 언제나 | 참가자 |
| `game:start` | lobby | 호스트 |
| `game:restart` | gameover | 호스트 |
| `answer:submit` | question | 답을 낼 수 있는 참가자 |
| `aim:move` | aiming | 사수 |
| `aim:fire` | aiming | 사수 |
| `curse:cast` | cursing | 승리한 영혼 |

#### `room:join`
새 참가와 재접속을 같이 처리한다.

요청
```ts
{ roomCode: string; nickname: string; token?: string }
```
```json
{ "roomCode": "QKMZ", "nickname": "민아", "token": "t_9c1e...(저장된 값)" }
```
ack
```ts
Ack<{ playerId: string; token: string; state: RoomView }>
```
```json
{ "ok": true, "playerId": "p_7f3a", "token": "t_9c1e4b2d8a", "state": { "...": "RoomView" } }
```
처리
- `token`이 이 방의 플레이어와 일치 → 그 자리로 복귀 (`nickname` 무시).
- `token`이 없거나 불일치 → 새 참가. `phase`가 `lobby`가 아니면 `GAME_IN_PROGRESS`.
- 클라이언트는 받은 `token`을 `localStorage["rr:token:" + roomCode]`에 저장.

#### `room:leave`
요청 `{}` / ack `Ack`
- 대기실: 즉시 퇴장. 호스트가 나가면 다음 자리 사람이 호스트.
- 게임 중: 즉시 사망(영혼) 처리 후 퇴장. 자리는 영혼으로 남는다.

#### `game:start`
요청 `{}` / ack `Ack`
- 인원 2~6명, 모두 `connected`여야 시작. 아니면 `NOT_ENOUGH_PLAYERS`.

#### `game:restart`
요청 `{}` / ack `Ack`
- 연결된 플레이어만 남기고 `lobby`로. 전원 `alive`, 총 재장전, 저주 초기화.

#### `answer:submit`
요청
```ts
{ questionId: string; answer: AnswerPayload }  // 5장 참고
```
ack
```ts
Ack<
  | { result: 'correct' }
  | { result: 'wrong'; lockedUntil: number | null; feedback?: AnswerFeedback }
>
```
```json
{ "ok": true, "result": "wrong", "lockedUntil": 1765759005000 }
```
처리 순서
1. `phase`가 `question`이고 `questionId`가 현재 문제인지 → 아니면 `QUESTION_CLOSED`
2. 답을 낼 수 있는 사람인지 → 저주가 살아있는 영혼은 연습으로 참여하며 순위와 판정 대상 선정에 영향을 주지 않는다.
3. 잠금 중인지 → `LOCKED`
4. 형식 검사 → 형식 오류는 `INVALID_ANSWER` (잠금 없음)
5. 채점
   - 정답: 문제 종료. 산 사람이면 `aiming`, 영혼이면 `cursing`.
   - 오답: `lockedUntil = now + 5000`. kordle은 예외로 `lockedUntil: null`과 `feedback`을 반환하며 바로 다시 입력할 수 있다.
- Node는 한 번에 이벤트 하나씩 처리하므로 먼저 처리된 정답이 승자. 두 번째 정답은 `QUESTION_CLOSED`.

#### `aim:move`
요청
```ts
{ targetId: string }   // 살아있는 플레이어. 자기 자신 포함
```
ack `Ack`
- 서버는 `aimTargetId`를 바꾸고 `aim:moved` 전송.
- 조준 시작 시 서버가 사수의 시계 방향 첫 생존자로 `aimTargetId`를 정해 둔다.

#### `aim:fire`
요청
```ts
{ targetId: string }
```
ack `Ack`
- 사수가 저주받았으면 서버가 `targetId`를 무시하고 생존자 전체(사수 포함) 중 무작위로 고른다.
- 15초 안에 안 보내면 서버가 현재 `aimTargetId`로 발사.
- 결과는 `shot:fired`로 전원에게.

#### `curse:cast`
요청
```ts
{ targetId: string }   // 살아있는 플레이어
```
ack `Ack`
- 15초 안에 안 보내면 저주 없음.
- 결과는 시전한 영혼에게만 `state:update`의 `you.curseActive = true`로 반영. 다른 사람에게는 아무것도 보내지 않는다.

### 4.2 서버 → 클라이언트

| 이벤트 | 받는 사람 | 용도 |
|---|---|---|
| `state:update` | 각자 (본인용으로 걸러서) | 화면 상태 전체 |
| `question:signal` | 방 전체 | 반응속도 신호 |
| `question:progress` | 방 전체 | 다른 사람의 오답·꼬들 진행 표시 |
| `question:closed` | 방 전체 | 문제 종료, 정답 공개 |
| `aim:moved` | 방 전체 | 총구 방향 연출 |
| `shot:fired` | 방 전체 | 발사 결과 연출 |
| `curse:prompt` | 승리한 영혼 1명 | 저주 대상 선택 시작 |
| `player:died` | 방 전체 | 사망 연출 |
| `game:over` | 방 전체 | 승자 연출 |
| `session:replaced` | 이전 연결 | 다른 창에서 같은 자리로 접속함 |

#### `state:update`
```ts
RoomView
```
```json
{
  "roomCode": "QKMZ",
  "phase": "question",
  "phaseEndsAt": 1765759060000,
  "serverNow": 1765759012345,
  "round": 3,
  "players": [
    { "id": "p_7f3a", "nickname": "민아", "seat": 0, "status": "alive", "connected": true, "isHost": true },
    { "id": "p_21bc", "nickname": "준", "seat": 1, "status": "soul", "connected": true, "isHost": false },
    { "id": "p_c0d9", "nickname": "하린", "seat": 2, "status": "alive", "connected": false, "isHost": false },
    { "id": "p_88e1", "nickname": "도윤", "seat": 3, "status": "alive", "connected": true, "isHost": false }
  ],
  "gun": { "chambersTotal": 6, "chambersLeft": 4 },
  "question": {
    "id": "q_0003",
    "type": "math",
    "payload": { "expression": "37 + 8 × 6 − 24 ÷ 3" },
    "startedAt": 1765759000000,
    "endsAt": 1765759060000
  },
  "shooterId": null,
  "aimTargetId": null,
  "lastOutcome": null,
  "winnerId": null,
  "you": { "playerId": "p_7f3a", "status": "alive", "lockedUntil": null, "canAnswer": true }
}
```
보내는 때: 참가·퇴장·연결 상태 변화, 단계 전환, 잠금 변화, 사망, 재장전.

#### `question:signal`
```json
{ "questionId": "q_0004", "at": 1765759103500 }
```

#### `question:progress`
```ts
{ questionId: string; playerId: string; kind: 'wrong' }
| { questionId: string; playerId: string; kind: 'kordle'; pattern: KordleMark[]; attempt: number }
```
```json
{ "questionId": "q_0002", "playerId": "p_88e1", "kind": "kordle", "pattern": ["correct","absent","present","absent","absent"], "attempt": 2 }
```
- 꼬들은 색 패턴만 공개하고 글자는 보내지 않는다.

#### `question:closed`
```ts
{ questionId: string; outcome: RoundOutcome; reveal: QuestionReveal }
```
```json
{ "questionId": "q_0003", "outcome": { "kind": "living", "winnerId": "p_88e1" }, "reveal": { "value": 77 } }
```
```json
{ "questionId": "q_0005", "outcome": { "kind": "soul" }, "reveal": { "index": 17 } }
```

#### `aim:moved`
```json
{ "shooterId": "p_88e1", "targetId": "p_7f3a" }
```

#### `shot:fired`
```ts
{
  shooterId: string;
  chosenTargetId: string;   // 사수가 고른 대상
  actualTargetId: string;   // 실제 맞은 대상 (저주면 다를 수 있음)
  cursed: boolean;          // 저주 발동 여부
  live: boolean;            // 실탄 여부
  chambersLeft: number;     // 발사 후 남은 약실 (실탄이면 재장전 후 6)
  reloaded: boolean;
}
```
```json
{ "shooterId": "p_88e1", "chosenTargetId": "p_7f3a", "actualTargetId": "p_88e1", "cursed": true, "live": false, "chambersLeft": 3, "reloaded": false }
```

#### `curse:prompt`
```json
{ "questionId": "q_0005", "candidates": ["p_7f3a", "p_c0d9", "p_88e1"], "endsAt": 1765759320000 }
```

#### `player:died`
```json
{ "playerId": "p_7f3a", "cause": "shot" }
```
`cause`: `"shot"` | `"disconnect"` | `"left"`

#### `game:over`
```json
{ "winnerId": "p_c0d9" }
```

#### `session:replaced`
```json
{}
```
받은 창은 "다른 창에서 접속했습니다"를 표시하고 재접속하지 않는다.

---

## 5. 문제 유형별 데이터

```ts
type QuestionPayload =
  | TypingPayload | KordlePayload | MathPayload | ReactionPayload | OddonePayload;
type AnswerPayload =
  | TypingAnswer | KordleAnswer | MathAnswer | ReactionAnswer | OddoneAnswer;
type AnswerFeedback = KordleFeedback;
type QuestionReveal =
  | { text: string } | { word: string } | { value: number } | {} | { index: number };
```

### 5.1 타자 `typing`
```ts
interface TypingPayload { text: string }
interface TypingAnswer  { text: string }
```
| 구분 | 예시 |
|---|---|
| payload | `{ "text": "오늘 저녁은 원탁에서 다 같이 먹기로 했다" }` |
| answer | `{ "text": "오늘 저녁은 원탁에서 다 같이 먹기로 했다" }` |
| reveal | `{ "text": "오늘 저녁은 원탁에서 다 같이 먹기로 했다" }` |
| 판정 | 앞뒤 공백 제거, 연속 공백을 1칸으로 바꾼 뒤 완전 일치 |
| 형식 오류 | 빈 문자열, 200자 초과 |

### 5.2 꼬들 `kordle`

제한 시간은 150초다. 자모가 6개인 두세 글자 단어를 최대 6회 추측한다.

```ts
interface KordlePayload { jamoCount: number; maxAttempts: 6 }
interface KordleAnswer  { word: string }   // 완성형 한글 2~3음절, 자모 6개
type KordleMark = 'correct' | 'present' | 'absent';
interface KordleFeedback {
  guess: string;
  jamo: string[];          // 입력을 분해한 자모
  marks: KordleMark[];
  attemptsLeft: number;
}
interface KordleProgress { hint?: { index: number; letter: string }; attempts: KordleFeedback[]; attemptsLeft: number }
```
| 구분 | 예시 |
|---|---|
| payload | `{ "jamoCount": 5, "maxAttempts": 6 }` |
| answer | `{ "word": "사과" }` |
| feedback | `{ "guess": "사람", "jamo": ["ㅅ","ㅏ","ㄹ","ㅏ","ㅁ"], "marks": ["correct","correct","absent","present","absent"], "attemptsLeft": 5 }` |
| reveal | `{ "word": "사과" }` |
| 판정 | 자모 배열 완전 일치 |
| 형식 오류 (잠금 없음) | 완성형 한글 두 음절이 아니거나 자모 수가 다르거나 이미 제출한 단어인 경우. 기회 차감 없음 |
| 시도 소진 | `attemptsLeft`가 0이면 `canAnswer: false`, 이후 제출은 `ATTEMPTS_EXHAUSTED` |

자모 분해 규칙: 초성·중성·종성으로 나눈 뒤 겹모음과 겹받침을 기본 자모로 나눈다.
- ㅘ→ㅗㅏ, ㅙ→ㅗㅐ, ㅚ→ㅗㅣ, ㅝ→ㅜㅓ, ㅞ→ㅜㅔ, ㅟ→ㅜㅣ, ㅢ→ㅡㅣ
- ㄳ→ㄱㅅ, ㄵ→ㄴㅈ, ㄶ→ㄴㅎ, ㄺ→ㄹㄱ, ㄻ→ㄹㅁ, ㄼ→ㄹㅂ, ㄽ→ㄹㅅ, ㄾ→ㄹㅌ, ㄿ→ㄹㅍ, ㅀ→ㄹㅎ, ㅄ→ㅂㅅ
- 쌍자음(ㄲ, ㄸ 등)은 나누지 않는다.

`marks` 계산 (워들 규칙):
1. 같은 자리·같은 자모 → `correct`, 정답 쪽 해당 자모 개수 1 차감
2. 나머지 자리 중 남은 개수가 있는 자모 → `present`, 개수 1 차감
3. 그 외 → `absent`

### 5.3 세 장의 계약 `math`

```ts
interface MathPayload { cards: number[]; target: number }
interface MathAnswer { chosen: number[] }
```

- 1~24 중 서로 다른 숫자 9장을 제공한다. 목표는 그중 세 장의 합이다.
- chosen에는 카드의 숫자를 담는다. 중복, 없는 숫자, 세 장이 아닌 경우는 형식 오류다.
- 목표를 만족하는 모든 조합을 정답으로 인정한다. 결과에는 가능한 조합 한 가지가 공개된다.

### 5.4 반응속도 `reaction`
```ts
interface ReactionPayload {}      // 신호는 question:signal로
interface ReactionAnswer  {}      // 클릭했다는 사실만
```
| 구분 | 내용 |
|---|---|
| 흐름 | 문제 시작 → 서버가 2~6초 뒤 `question:signal` 전송, `question.signaled = true` |
| 판정 | 서버 수신 시각 ≥ 신호 시각이면 정답 |
| 신호 전 클릭 | `wrong`, 5초 잠금 |
| reveal | `{}` |

### 5.5 다른 그림 찾기 `oddone`
```ts
interface OddonePayload { rows: number; cols: number; cells: string[] }  // 길이 rows*cols
interface OddoneAnswer  { index: number }                               // 0부터, 행 우선
```
| 구분 | 예시 |
|---|---|
| payload | `{ "rows": 5, "cols": 5, "cells": ["😀","😀","😀","😃","😀", "...(25개)"] }` |
| answer | `{ "index": 3 }` |
| reveal | `{ "index": 3 }` |
| 판정 | 칸 번호 일치 |
| 형식 오류 | 범위 밖 번호 |

---

## 6. 에러 코드

| 코드 | 상황 |
|---|---|
| `ROOM_NOT_FOUND` | 없는 방 코드 |
| `ROOM_FULL` | 6명이 이미 있음 |
| `GAME_IN_PROGRESS` | 게임 중 새 참가 |
| `INVALID_NICKNAME` | 닉네임이 비었거나 10자 초과 |
| `NOT_IN_ROOM` | 방에 참가하지 않은 연결이 이벤트를 보냄 |
| `NOT_HOST` | 호스트 전용 동작 |
| `NOT_ENOUGH_PLAYERS` | 시작 시 2명 미만 또는 연결 끊긴 사람 있음 |
| `INVALID_PHASE` | 지금 단계에서 할 수 없는 동작 |
| `QUESTION_CLOSED` | 이미 끝난 문제, 다른 문제 ID |
| `LOCKED` | 오답 잠금 중 |
| `ATTEMPTS_EXHAUSTED` | 꼬들 시도 소진 |
| `MASK_TAKEN` | 다른 참가자가 사용 중인 가면 선택 |
| `INVALID_ANSWER` | 답 형식 오류 (잠금 없음) |
| `NOT_SHOOTER` | 사수가 아닌 사람의 조준·발사 |
| `NOT_CURSER` | 저주 권한 없는 사람의 저주 |
| `INVALID_TARGET` | 죽었거나 없는 대상 |

---

## 7. 재접속 흐름

```
[브라우저]                                [서버]
페이지 열림 /QKMZ
localStorage에서 token 읽음
room:join {roomCode, nickname, token} ──▶ token 일치?
                                          ├─ 예: connected=true, 60초 타이머 취소
                                          │      (이미 사망 처리됐으면 영혼으로 복귀)
                                    ◀──── ack {ok, playerId, token, state}
                                          └─ 아니오: 새 참가 처리
...
연결 끊김 (새로고침, 네트워크)            connected=false, state:update 전송
                                          60초 타이머 시작
                                          ├─ 60초 안에 room:join → 복귀
                                          └─ 60초 초과
                                             · lobby: 퇴장
                                             · 게임 중: 사망(cause: disconnect)
Socket.IO 자동 재연결 성공 시
'connect' 이벤트에서 room:join 다시 전송
```

- 같은 `token`으로 두 번째 연결이 오면 첫 연결에 `session:replaced`를 보내고 끊는다.
- 연결이 끊긴 사람이 사수인 경우 조준 15초 초과 처리를 그대로 따른다.
- 연결이 끊긴 사람이 저주 영혼인 경우 저주 선택 15초 초과 처리를 따른다.

---

## 8. 서버 내부 상태 (참고, 클라이언트로 보내지 않음)

```ts
interface Room {
  code: string;
  hostId: string;
  phase: Phase;
  phaseEndsAt: number | null;
  round: number;
  players: Map<string, Player>;          // key: playerId
  gun: { livePos: number; index: number }; // 0~5. index === livePos 이면 실탄
  curses: Map<string, string>;           // key: 영혼 playerId, value: 대상 playerId
  question: {
    id: string; type: QuestionType;
    payload: QuestionPayload; secret: unknown;
    startedAt: number; endsAt: number; signalAt?: number;
    perPlayer: Map<string, { lockedUntil: number | null; state: unknown }>;
  } | null;
  soulWinnerId: string | null;           // cursing 단계의 영혼
  shooterId: string | null;
  aimTargetId: string | null;
  timers: NodeJS.Timeout[];
  prevType: QuestionType | null;         // 연속 출제 방지
}

interface Player {
  id: string; token: string; nickname: string; seat: number;
  status: PlayerStatus; socketId: string | null;
  disconnectTimer: NodeJS.Timeout | null;
}
```

저주 판정: 사수 `id`가 `curses`의 value에 하나라도 있으면 저주 발동.
저주 해소: 대상이 발사하거나 죽으면 value가 그 대상인 항목을 모두 삭제.

---

## 9. 비밀 정보 점검표

`state:update`를 만드는 함수(`toView(room, playerId)`) 하나에서만 상태를 내보낸다. 리뷰 때 아래를 확인한다.

- [ ] `gun.livePos`, `gun.index`가 없다
- [ ] `question.secret`이 없다
- [ ] `curses`, `soulWinnerId`가 없다
- [ ] 다른 플레이어의 `token`, `lockedUntil`, 꼬들 글자가 없다
- [ ] `lastOutcome`이 영혼 승리일 때 영혼 ID가 없다
- [ ] `you`에 저주받았는지 여부가 없다

### 울타리 치기 `fence`

- 공개 데이터 `{ clues: (number | null)[] }`는 5×5 칸을 행 우선으로 나열한 25개 값이다. 빈칸은 `null`로 전달하며 0과 구분한다.
- 제출과 예시 답안은 `{ lines: number[] }`이다. 가로선 0~29는 한 행에 5개, 세로선 30~59는 한 행에 6개씩 위에서 아래로 번호를 붙인다. 제외 표시는 보내지 않는다.
- 서버는 중복과 범위 오류를 거절하고 각 칸의 선 수, 꼭짓점 차수, 연결 여부를 판정한다.
