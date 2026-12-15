export type ErrorCode =
    | 'ROOM_NOT_FOUND'
    | 'ROOM_FULL'
    | 'GAME_IN_PROGRESS'
    | 'INVALID_NICKNAME'
    | 'NOT_IN_ROOM'
    | 'NOT_HOST'
    | 'NOT_ENOUGH_PLAYERS'
    | 'INVALID_PHASE'
    | 'QUESTION_CLOSED'
    | 'LOCKED'
    | 'ATTEMPTS_EXHAUSTED'
    | 'CURSE_PENDING'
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
    | 'cursing'
    | 'shot'
    | 'result'
    | 'gameover';

export type QuestionType = 'typing' | 'kordle' | 'math' | 'reaction' | 'oddone';

export type PlayerStatus = 'alive' | 'soul';

export interface PlayerPublic {
    id: string; // 공개 ID (예: "p_7f3a")
    nickname: string; // 1~10자
    seat: number; // 0~5, 원탁 자리 순서 (시계 방향)
    status: PlayerStatus;
    connected: boolean;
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
    endsAt: number; // startedAt + 60000
    signaled?: boolean; // reaction 전용. 신호가 이미 나갔는지
}

export interface YouView {
    playerId: string;
    status: PlayerStatus;
    lockedUntil: number | null; // 오답 잠금 해제 시각
    canAnswer: boolean; // 지금 답을 낼 수 있는지 (잠금·시도 소진·저주 대기 반영)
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
    | { kind: 'living'; winnerId: string }
    | { kind: 'soul' } // 어떤 영혼인지 비공개
    | { kind: 'timeout' };

export type QuestionPayload =
    | TypingPayload
    | KordlePayload
    | MathPayload
    | ReactionPayload
    | OddonePayload;
export type AnswerPayload =
    TypingAnswer | KordleAnswer | MathAnswer | ReactionAnswer | OddoneAnswer;
export type AnswerFeedback = KordleFeedback;
export type QuestionReveal =
    | { text: string }
    | { word: string }
    | { value: number }
    | ReactionAnswer
    | { index: number };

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
} // 완성형 한글 2음절
export type KordleMark = 'correct' | 'present' | 'absent';
export interface KordleFeedback {
    guess: string;
    jamo: string[]; // 입력을 분해한 자모
    marks: KordleMark[];
    attemptsLeft: number;
}
export interface KordleProgress {
    attempts: KordleFeedback[];
    attemptsLeft: number;
}

export interface MathPayload {
    expression: string;
} // 표시용. × ÷ − 기호 사용
export interface MathAnswer {
    value: number;
} // 정수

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

export const events = [
    'room:join',
    'room:leave',
    'game:start',
    'game:restart',
    'answer:submit',
    'aim:move',
    'aim:fire',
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
