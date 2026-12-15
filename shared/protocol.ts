export const shuffleDuration = 6900;
export type ErrorCode =
    | 'ROOM_NOT_FOUND'
    | 'ROOM_FULL'
    | 'GAME_IN_PROGRESS'
    | 'INVALID_CHAT'
    | 'CHAT_RATE_LIMIT'
    | 'INVALID_NICKNAME'
    | 'NOT_IN_ROOM'
    | 'NOT_HOST'
    | 'NOT_ENOUGH_PLAYERS'
    | 'INVALID_PHASE'
    | 'QUESTION_CLOSED'
    | 'LOCKED'
    | 'ATTEMPTS_EXHAUSTED'
    | 'MASK_TAKEN'
    | 'INVALID_ANSWER'
    | 'NOT_SHOOTER'
    | 'NOT_CURSER'
    | 'INVALID_TARGET';
export type Ack<T = unknown> =
    | ({ ok: true } & T)
    | { ok: false; error: { code: ErrorCode; message: string } };

export type Phase =
    | 'lobby'
    | 'intro'
    | 'question'
    | 'aiming'
    | 'verdict'
    | 'cursing'
    | 'shot'
    | 'announcement'
    | 'result'
    | 'gameover';

export const questionNames = {
    arrows: '방향키 지옥',
    safe: '금고 해제',
    circuit: '회로 복구',
    mirrors: '거울의 방',
    wires: '전선 연결',
    bomb: '폭탄 돌리기',
    croc: '악어게임',
    race: '질주',
    ladder: '불운의 사다리',
    apples: '사과 수확',
    pairs: '카드 짝맞추기',
    blocks: '블록 세기',
    fence: '울타리 치기',
    typing: '잰말놀이 타이핑',
    kordle: '꼬들',
    math: '세 장의 합',
    reaction: '반응속도',
    oddone: '다른 그림',
    memory: '잔상 기억',
    ink: '잉크의 함정',
    stopwatch: '끝자리 승부',
    minority: '소수결',
    timing: '감각의 10초',
    shuffle: '카드 야바위',
    shadow: '그림자 기억',
} as const;
export type QuestionType = keyof typeof questionNames;
export const inks = ['빨강', '파랑', '노랑', '초록'] as const;
export const pigments = ['#ff6868', '#68adff', '#ffdb52', '#61e696'] as const;
export type Sequence = { sequence: number[] };
export interface MemoryPrompt {
    preview: number[];
    hideAt: number;
}
export interface InkPrompt {
    label: string;
    ink: number;
    options: number[];
}

export type PlayerStatus = 'alive' | 'soul';

export const masks = [
    '여우',
    '산토끼',
    '산양',
    '올빼미',
    '사슴',
    '자칼',
    '흑표범',
    '은빛 늑대',
] as const;
export const kordleHintDelay = 75000;
export interface PlayerPublic {
    mask?: number;
    id: string; // 공개 ID (예: "p_7f3a")
    nickname: string; // 1~10자
    seat: number; // 0~5, 원탁 자리 순서 (시계 방향)
    status: PlayerStatus;
    connected: boolean;
    ready?: boolean;
    isHost: boolean;
}

export interface GunPublic {
    chambersTotal: 6;
    chambersLeft: number; // 재장전 후 6, 쏠 때마다 1 감소
}

export interface QuestionPublic {
    id: string;
    type: QuestionType;
    payload: QuestionPayload; // 5장 참고
    startedAt: number;
    endsAt: number;
    signaled?: boolean; // reaction 전용. 신호가 이미 나갔는지
}

export interface YouView {
    safeHits?: import('./trials.js').SafeHit[];
    raceTime?: number;

    stage?: number;
    arcade?: import('./arcade.js').ArcadeView;
    lane?: number;
    rivals?: { name: string; score: number; done: boolean; attempts: number }[];
    solveTime?: number;
    completion?: { id: string; done: boolean; exhausted: boolean }[];
    solved?: boolean;
    practiceSolved?: boolean;
    choice?: number;
    watch?: { times: number[]; since: number };
    playerId: string;
    status: PlayerStatus;
    lockedUntil: number | null; // 오답 잠금 해제 시각
    canAnswer: boolean; // 지금 답을 낼 수 있는지 (잠금·시도 소진·연습 정답 반영)
    curseActive?: boolean; // 영혼 전용. 내가 건 저주가 아직 살아있는지
    kordle?: KordleProgress; // kordle 문제일 때만
    // 저주받았는지는 본인에게도 보내지 않는다
}

export interface RoomView {
    roomCode: string;
    phase: Phase;
    phaseEndsAt: number | null;
    serverNow: number;
    round: number; // 1부터. 로비에서는 0
    players: PlayerPublic[];
    gun: GunPublic;
    question: QuestionPublic | null;
    shooterId: string | null; // aiming, shot 단계의 사수
    aimTargetId: string | null; // 사수가 현재 조준 중인 대상
    lastOutcome: RoundOutcome | null;
    winnerId: string | null; // gameover
    you: YouView;
}

export type RoundOutcome =
    | { kind: 'scored' }
    | { kind: 'living'; winnerId: string }
    | { kind: 'soul' } // 어떤 영혼인지 비공개
    | { kind: 'timeout' };

export type QuestionPayload =
    | import('./trials.js').Trial
    | import('./arcade.js').ArcadeBoard
    | { clues: (number | null)[] }
    | { range: number }
    | { faces: string[]; until: number; swaps: number[][] }
    | TypingPayload
    | KordlePayload
    | MathPayload
    | ReactionPayload
    | OddonePayload
    | MemoryPrompt
    | InkPrompt;
export type AnswerPayload =
    | { elapsed: number }
    | import('./trials.js').TrialInput
    | import('./arcade.js').ArcadeInput
    | { lines: number[] }
    | { stop: 1 | 2 }
    | TypingAnswer
    | KordleAnswer
    | MathAnswer
    | ReactionAnswer
    | OddoneAnswer
    | Sequence;
export type AnswerFeedback = KordleFeedback;
export type QuestionReveal =
    | { lines: number[] }
    | { best: number | null }
    | { text: string }
    | { word: string }
    | MathAnswer
    | ReactionAnswer
    | { index: number }
    | Sequence;

export interface TypingPayload {
    text: string;
}
export interface TypingAnswer {
    text: string;
}

export interface KordlePayload {
    jamoCount: number;
    maxAttempts: 6;
}
export interface KordleAnswer {
    word: string;
} // 완성형 한글 2~3음절, 자모 6개
export type KordleMark = 'correct' | 'present' | 'absent';
export interface KordleFeedback {
    guess: string;
    jamo: string[]; // 입력을 분해한 자모
    marks: KordleMark[];
    attemptsLeft: number;
}
export interface KordleProgress {
    hint?: { index: number; letter: string };
    attempts: KordleFeedback[];
    attemptsLeft: number;
}

export interface MathPayload {
    cards: number[];
    target: number;
}
export interface MathAnswer {
    chosen: number[];
}

export type ReactionPayload = Record<string, never>; // 신호는 question:signal로
export type ReactionAnswer = Record<string, never>; // 클릭했다는 사실만

export interface OddonePayload {
    rows: number;
    cols: number;
    cells: string[];
} // 길이 rows*cols
export interface OddoneAnswer {
    index: number;
} // 0부터, 행 우선

export const chatLimit = 200;
export type ChatMessage = {
    id: string;
    roomCode: string;
    playerId: string;
    nickname: string;
    text: string;
};
export const events = [
    'chat:send',
    'chat:message',
    'room:join',
    'room:leave',
    'room:profile',
    'room:mode',
    'game:start',
    'game:restart',
    'answer:submit',
    'aim:move',
    'aim:fire',
    'verdict:preview',
    'verdict:confirm',
    'curse:cast',
    'state:update',
    'question:signal',
    'question:progress',
    'question:closed',
    'aim:moved',
    'shot:fired',
    'curse:prompt',
    'player:died',
    'game:over',
    'session:replaced',
] as const;

export interface Match extends RoomView {
    scoreMode: boolean;
    roundCount: number;
    standings: { id: string; total: number; points: number }[];

    skipped: boolean;
    survival: boolean;
    duel: boolean;
    watchResults: { name: string; digits: number[]; score: number }[];

    canCurse: boolean;
    selectionSeat: number | null;
    fallenSeat: number | null;
    chancesLeft: number;
    spared: string | null;
    eliminated: string | null;
    announcement?: { playerId: string; nickname: string; reason: string };
    curseTriggered: boolean;
    upcoming: QuestionType | null;
    leaders: string[];
    reveal: QuestionReveal | null;
}
export type JoinAck = Ack<{ playerId: string; token: string; state: Match }>;

export const seconds: Record<QuestionType, number> = {
    arrows: 20,
    safe: 25,
    circuit: 45,
    mirrors: 60,
    wires: 60,
    bomb: 35,
    croc: 84,
    race: 12,
    ladder: 12,
    apples: 40,
    pairs: 40,
    blocks: 45,
    fence: 120,
    typing: 20,
    math: 25,
    ink: 12,
    memory: 20,
    oddone: 15,
    kordle: 150,
    reaction: 10,
    minority: 12,
    timing: 15,
    shuffle: 24,
    shadow: 14,
    stopwatch: 15,
};
