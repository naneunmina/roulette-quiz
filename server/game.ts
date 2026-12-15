import {
    reversed,
    reverseRounds,
    dial,
    safeHit,
    safeTotal,
    type SafeHit,
    correctLayout,
    type ReverseRound,
} from '../shared/trials.js';
import { ReverseGame } from './questions/reverse.js';
import {
    ArcadeProgress,
    deck,
    arcadeBoard,
    hasHarvest,
    reshuffleApples,
} from './questions/arcade.js';
import { ladderPath, isArcade } from '../shared/arcade.js';
import { product } from '../shared/stopwatch.js';
import {
    chatLimit,
    questionNames,
    masks,
    kordleHintDelay,
} from '../shared/protocol.js';
import { randomUUID, randomInt } from 'node:crypto';
import type { Server, Socket } from 'socket.io';
import type {
    PlayerPublic,
    Match,
    KordleFeedback,
    QuestionType,
    ErrorCode,
} from '../shared/protocol.js';
import {
    type QuestionHistory,
    createQuestion,
    grade,
    marks,
    split,
} from './questions/index.js';

type Player = {
    info: PlayerPublic;
    token: string;
    socket?: Socket;
    expiry?: NodeJS.Timeout;
    lastChatAt?: number;
    locked: number;
    history: KordleFeedback[];
};
type Reply = (data: unknown) => void;
const fail = (ack: Reply, code: ErrorCode, message: string) =>
    ack({ ok: false, error: { code, message } });
const types = (Object.keys(questionNames) as QuestionType[]).filter(
    (t) => !reversed(t),
);
export function resolveChoices(values: number[], minority: boolean) {
    const count = (n: number) => values.filter((v) => v === n).length;
    if (minority) {
        const a = count(1),
            b = count(2);
        return !a || !b || a === b ? undefined : a < b ? 1 : 2;
    }
    return values.filter((ms) => ms >= 10000).sort((a, b) => a - b)[0];
}
export const games = new Map<string, Game>();
export class Game {
    players: Player[] = [];
    scoreMode = false;
    reverse?: ReverseGame;
    reversePool: ReverseRound[] = [];
    stages = new Map<Player, number>();
    readonly reverseChance = 10;
    reverseRoll() {
        return randomInt(100) < this.reverseChance;
    }
    introMs = 2000;
    safeHits = new Map<Player, SafeHit[]>();
    inputLag = new Map<Player, number>();
    measureLag(p: Player) {
        const sent = Date.now(),
            id = this.current?.q.id;
        p.socket?.timeout(1000).emit('safe:ping', (err: Error | null) => {
            if (
                !err &&
                this.current?.q.id === id &&
                this.phase === 'question'
            ) {
                this.inputLag.set(p, Math.min(350, Date.now() - sent));
            }
        });
    }
    safeDone() {
        return (
            this.phase === 'question' &&
            this.current?.q.type === 'safe' &&
            this.players.every((p) => !this.eligible(p) || this.solved.has(p))
        );
    }
    finishSafe() {
        if (!this.current || this.phase !== 'question') {
            return;
        }
        const ranked = this.players
            .filter((p) => this.eligible(p))
            .map((p) => ({ p, ...safeTotal(this.safeHits.get(p) ?? []) }))
            .filter((r) => r.points > 0)
            .sort((a, b) => b.points - a.points || a.error - b.error);
        const best = ranked[0];
        const tied =
            best &&
            ranked[1]?.points === best.points &&
            ranked[1].error === best.error;
        this.current.answer = {
            text: best
                ? (tied ? '공동 1위 · ' : '최고 기록 · ') +
                  best.points +
                  '점 · 오차 ' +
                  best.error +
                  '°'
                : '득점 없음',
        };
        this.close(tied ? undefined : best?.p);
    }

    reverseTick() {
        const game = this.reverse;
        if (!game || this.phase !== 'question' || !this.current) {
            return;
        }
        clearTimeout(this.timer);
        const now = Date.now();
        if (game.loser < 0 && now < game.deadline) {
            const bot = game.active >= this.entrants.length;
            const due = bot
                ? game.until - 2900
                : game.type === 'bomb'
                  ? game.deadline
                  : game.until;
            if (now < due) {
                this.timer = setTimeout(
                    () => this.reverseTick(),
                    Math.min(due, game.deadline) - now,
                );
                this.sync();
                return;
            }
            game.auto(now);
            this.reverseTick();
            return;
        }
        const loser = game.finish();
        this.finishReverse(loser, game.names[loser]);
    }
    private finishReverse(loser: number, name: string) {
        this.current!.answer = { text: name + ' 패배' };
        if (this.scoreMode) {
            this.close(this.entrants[loser]);
            return;
        }
        this.outcome = { kind: 'scored' };
        if (this.survival) {
            this.announceLoss(
                this.entrants[loser],
                questionNames[this.current!.q.type] + ' 패배',
            );
        } else {
            this.result();
        }
    }

    totals = new Map<Player, number>();
    points = new Map<Player, number>();
    solved = new Set<Player>();
    solveTimes = new Map<Player, number>();
    finishAnswers() {
        if (this.phase !== 'question' || !this.current) {
            return;
        }
        const q = this.current.q;
        if (q.type === 'race' || q.type === 'pairs') {
            this.finishArcade();
            return;
        }
        this.close(
            this.survival ? this.solved.values().next().value : undefined,
        );
    }
    scoreRounds = 10;
    get roundCount() {
        return this.scoreMode
            ? this.scoreRounds
            : this.round + this.remaining.length;
    }
    get standings() {
        return this.players
            .map((p) => ({
                id: p.info.id,
                total: this.totals.get(p) ?? 0,
                points: this.points.get(p) ?? 0,
            }))
            .sort((a, b) => b.total - a.total);
    }
    scoreRound(reverseLoser?: Player) {
        const q = this.current!.q;
        if (reversed(q.type)) {
            for (const p of this.entrants) {
                const points = p === reverseLoser ? 0 : 100;
                this.points.set(p, points);
                this.totals.set(p, (this.totals.get(p) ?? 0) + points);
            }
            return;
        }
        const board = q.payload;
        const choice = resolveChoices(
            [...this.choices.values()],
            q.type === 'minority',
        );
        const solved = [...this.solved];
        const ranked = this.players
            .flatMap((p) => {
                let value = 1,
                    time = 0;
                if (q.type === 'safe') {
                    const total = safeTotal(this.safeHits.get(p) ?? []);
                    if (!total.points) {
                        return [];
                    }
                    value = total.points;
                    time = total.error;
                } else if (q.type === 'stopwatch') {
                    const result = product(this.watch.get(p)?.times ?? []);
                    if (result === null) {
                        return [];
                    }
                    value = result;
                } else if (q.type === 'timing') {
                    const ms = this.choices.get(p);
                    if (ms === undefined || ms < 10000) {
                        return [];
                    }
                    value = -ms;
                } else if ('range' in board) {
                    if (
                        choice === undefined ||
                        this.choices.get(p) !== choice
                    ) {
                        return [];
                    }
                } else if (isArcade(board) && board.kind !== 'blocks') {
                    const record = this.arcade.get(p);
                    if (!record?.score) {
                        return [];
                    }
                    value = record.score;
                    time = this.solved.has(p)
                        ? solved.indexOf(p)
                        : record.reached;
                } else {
                    if (!this.solved.has(p)) {
                        return [];
                    }
                    time = solved.indexOf(p);
                }
                return [{ p, value, time }];
            })
            .sort((a, b) => b.value - a.value || a.time - b.time);
        for (const p of this.players) {
            const entry = ranked.find((r) => r.p === p);
            const rank = entry
                ? ranked.findIndex(
                      (r) => r.value === entry.value && r.time === entry.time,
                  ) + 1
                : 0;
            const points = rank ? 110 - 10 * rank : 0;
            this.points.set(p, points);
            this.totals.set(p, (this.totals.get(p) ?? 0) + points);
        }
    }
    answersDone() {
        return (
            (this.scoreMode || this.survival) &&
            this.phase === 'question' &&
            (this.solved.size > 0 || this.current?.q.type === 'kordle') &&
            this.players.every(
                (p) =>
                    !this.eligible(p) ||
                    this.solved.has(p) ||
                    p.history.length >= 6,
            )
        );
    }

    arcade = new Map<Player, ArcadeProgress>();
    cards: number[] = [];
    orchards: Extract<
        import('../shared/arcade.js').ArcadeBoard,
        { kind: 'apples' }
    >[] = [];
    lotteryDrawn = false;
    lanePicks = new Set<number>();
    practiceLane = 0;

    entrants: Player[] = [];
    finishArcade() {
        if (!this.current) {
            return;
        }
        const q = this.current.q;
        const board = q.payload;
        if (!('kind' in board)) {
            return;
        }
        if (board.kind === 'ladder') {
            const lane = board.lanes.findIndex(
                (_, i) => ladderPath(i, board.rungs).at(-1) === board.prize,
            );
            this.finishReverse(lane, board.lanes[lane]);
            return;
        }
        const top = [...this.arcade]
            .filter(([p, s]) => this.entrants.includes(p) && s.score > 0)
            .sort(
                (a, b) =>
                    b[1].score - a[1].score || a[1].reached - b[1].reached,
            )[0];
        if (top) {
            this.current.answer = {
                text:
                    board.kind === 'race'
                        ? top[1].score === board.goal
                            ? '완주 ' +
                              ((top[1].reached - q.startedAt) / 1000).toFixed(
                                  3,
                              ) +
                              '초'
                            : '미완주 · ' + top[1].score + '걸음'
                        : top[1].score + (q.type === 'pairs' ? '쌍' : '개'),
            };
        }
        this.close(top?.[0]);
    }
    watch = new Map<Player, { times: number[]; since: number }>();
    finishOrder: Player[] = [];
    finishWatch() {
        let best: number | null = null;
        let winner: Player | undefined;
        for (const p of this.finishOrder) {
            const score = product(this.watch.get(p)?.times ?? []);
            if (score !== null && (best === null || score > best)) {
                best = score;
                winner = p;
            }
        }
        if (this.current) {
            this.current.answer = { best };
        }
        this.close(winner);
    }
    practiceSolved = new Set<Player>();
    hintIndex = 0;

    choices = new Map<Player, number>();
    finishChoices() {
        const q = this.current?.q;
        if (!q || !('range' in q.payload)) {
            return;
        }
        const competing = [...this.choices].filter(([player]) =>
            this.eligible(player),
        );
        const values = competing.map(([, value]) => value);
        if (q.type === 'timing') {
            const best = resolveChoices(values, false);
            this.current!.answer = {
                text:
                    best === undefined
                        ? '유효 기록 없음'
                        : '최고 기록 ' + (best / 1000).toFixed(3) + '초',
            };
            this.close(competing.find(([, ms]) => ms === best)?.[0]);
            return;
        }
        if (!this.survival && !this.scoreMode && values.length) {
            for (let i = 0; i < 3; i++) {
                values.push(randomInt(1, q.payload.range + 1));
            }
        }
        const result = resolveChoices(values, q.type === 'minority');
        this.current!.answer = {
            text: values.length
                ? values.sort((a, b) => a - b).join(' · ') +
                  (result === undefined
                      ? ' (승자 없음)'
                      : ' · 승리한 값 ' + result)
                : '제출 없음',
        };
        this.close(competing.find(([, n]) => n === result)?.[0]);
    }
    allChosen() {
        return (
            this.phase === 'question' &&
            this.current &&
            'range' in this.current.q.payload &&
            this.players.every((p) => !this.eligible(p) || this.choices.has(p))
        );
    }
    duel = false;
    eligible(p: Player) {
        return !this.curses.has(p) && (!this.duel || p.info.status === 'alive');
    }
    allStopped() {
        return (
            this.phase === 'question' &&
            this.current?.q.type === 'stopwatch' &&
            this.players.every(
                (p) =>
                    !this.eligible(p) || this.watch.get(p)?.times.length === 2,
            )
        );
    }

    survival = false;
    skipped = false;
    curser?: Player;
    curses = new Map<Player, Player>();
    selectionSeat: number | null = null;
    fallenSeat: number | null = null;
    chancesLeft = 6;
    spared: string | null = null;
    eliminated: string | null = null;
    announcement?: Match['announcement'];
    curseTriggered = false;
    upcoming: QuestionType | null = null;
    get living() {
        return this.players.filter((x) => x.info.status === 'alive');
    }
    clearPlayer(p: Player) {
        this.curses.delete(p);
        for (const [source, target] of this.curses) {
            if (target === p) {
                this.curses.delete(source);
            }
        }
    }
    phase: Match['phase'] = 'lobby';
    current?: ReturnType<typeof createQuestion>;
    outcome: Match['lastOutcome'] = null;
    private history: QuestionHistory = new Map();
    remaining: QuestionType[] = [];
    round = 0;
    end: number | null = null;
    timer?: NodeJS.Timeout;
    signal?: NodeJS.Timeout;
    constructor(
        public code: string,
        private readonly draw: (limit: number) => number = randomInt,
    ) {
        this.timer = setTimeout(() => this.destroy(), 300000).unref();
    }
    destroy() {
        clearTimeout(this.timer);
        clearTimeout(this.signal);
        games.delete(this.code);
    }
    view(p: Player): Match {
        const active = this.phase === 'question';
        const q = this.current?.q;
        const now = Date.now();
        let question = active && q ? q : null;
        const answer = this.current?.answer;
        if (
            question?.payload &&
            'kind' in question.payload &&
            question.payload.kind === 'apples'
        ) {
            const board =
                this.arcade.get(p)?.personalBoard ??
                this.orchards[this.arcade.get(p)?.orchard ?? 0];
            if (board) {
                question = { ...question, payload: board };
            }
        }
        if (
            question &&
            answer &&
            q?.type === 'memory' &&
            'sequence' in answer &&
            Array.isArray(answer.sequence) &&
            p.locked > now
        ) {
            question = {
                ...question,
                payload: {
                    preview: [...answer.sequence],
                    hideAt: p.locked - 1500,
                },
            };
        }
        if (
            question &&
            'kind' in question.payload &&
            question.payload.kind === 'ladder' &&
            now < question.startedAt + 4000
        ) {
            question = {
                ...question,
                payload: {
                    ...question.payload,
                    rungs: [],
                    prize: -1,
                    taken: [...this.lanePicks],
                },
            };
        }
        if (question && this.reverse) {
            question = {
                ...question,
                payload: {
                    trial: this.reverse.type,
                    turn: this.reverse.view(this.entrants.indexOf(p)),
                },
            };
        }
        const standings = this.scoreMode ? this.standings : [];
        const leaders =
            this.scoreMode && this.phase === 'gameover'
                ? standings
                      .filter((s) => s.total === standings[0]?.total)
                      .map((s) => s.id)
                : this.survival && this.phase === 'gameover'
                  ? this.living.map((x) => x.info.id)
                  : [];
        return {
            phase: this.phase,
            survival: this.survival,
            scoreMode: this.scoreMode,
            standings,
            roundCount: this.roundCount,
            duel: this.duel,
            watchResults:
                this.phase === 'result' && q?.type === 'stopwatch'
                    ? this.finishOrder
                          .filter(
                              (player) =>
                                  this.watch.get(player)?.times.length === 2,
                          )
                          .map((player) => {
                              const times = this.watch.get(player)!.times;
                              return {
                                  name:
                                      player.info.status === 'soul' &&
                                      player.info.seat !== this.fallenSeat
                                          ? '영혼'
                                          : player.info.nickname,
                                  digits: times.map((n) => n % 10),
                                  score: product(times)!,
                              };
                          })
                          .sort((a, b) => b.score - a.score)
                    : [],
            canCurse: this.phase === 'cursing' && this.curser === p,
            selectionSeat:
                this.phase === 'verdict' &&
                this.living.some((x) => x.info.seat === this.selectionSeat)
                    ? this.selectionSeat
                    : null,
            fallenSeat: this.fallenSeat,
            chancesLeft: this.chancesLeft,
            spared: this.spared,
            eliminated: this.eliminated,
            announcement:
                this.phase === 'announcement' || this.phase === 'result'
                    ? this.announcement
                    : undefined,
            curseTriggered: this.curseTriggered,
            upcoming: this.phase === 'intro' ? this.upcoming : null,
            roomCode: this.code,
            phaseEndsAt: this.end,
            serverNow: now,
            round: this.round,
            players: this.players.map((x) => x.info),
            gun: { chambersTotal: 6, chambersLeft: 6 },
            question,
            skipped: this.skipped,
            shooterId: null,
            aimTargetId: null,
            lastOutcome: this.outcome,
            winnerId: leaders.length === 1 ? leaders[0] : null,
            leaders,
            reveal: active ? null : (this.current?.answer ?? null),
            you: {
                safeHits:
                    q?.type === 'safe'
                        ? (this.safeHits.get(p) ?? [])
                        : undefined,
                raceTime:
                    q?.type === 'race' &&
                    'kind' in q.payload &&
                    q.payload.kind === 'race' &&
                    this.arcade.get(p)?.score === q.payload.goal
                        ? this.arcade.get(p)!.reached - q.startedAt
                        : undefined,
                stage: this.stages.get(p) ?? 0,
                arcade:
                    active && q?.type === 'pairs' && now < q.startedAt + 2000
                        ? {
                              ...new ArcadeProgress().view(),
                              preview: this.cards,
                          }
                        : this.arcade.get(p)?.view(),
                lane:
                    this.scoreMode || this.survival
                        ? this.entrants.indexOf(p)
                        : this.practiceLane,
                solveTime: this.solveTimes.get(p),
                completion:
                    active &&
                    this.survival &&
                    q &&
                    !reversed(q.type) &&
                    q.type !== 'apples' &&
                    q.type !== 'timing'
                        ? this.players
                              .filter((x) => this.eligible(x))
                              .map((x) => ({
                                  id: x.info.id,
                                  done:
                                      this.solved.has(x) ||
                                      this.choices.has(x) ||
                                      this.finishOrder.includes(x),
                                  exhausted: x.history.length >= 6,
                              }))
                        : undefined,
                rivals:
                    active && q && (q.type === 'apples' || this.scoreMode)
                        ? this.entrants
                              .filter(
                                  (x) => x !== p && this.players.includes(x),
                              )
                              .map((x) => ({
                                  name: x.info.nickname,
                                  score: this.arcade.get(x)?.score ?? 0,
                                  done:
                                      this.solved.has(x) ||
                                      this.choices.has(x) ||
                                      this.finishOrder.includes(x),
                                  attempts: x.history.length,
                              }))
                        : undefined,
                watch:
                    q?.type === 'stopwatch'
                        ? (this.watch.get(p) ?? {
                              times: [],
                              since: q.startedAt,
                          })
                        : undefined,
                solved: this.solved.has(p),
                practiceSolved: this.practiceSolved.has(p),
                choice: this.choices.get(p),
                playerId: p.info.id,
                status: p.info.status,
                curseActive: this.curses.has(p),
                lockedUntil: p.locked > now ? p.locked : null,
                canAnswer:
                    active &&
                    !this.solved.has(p) &&
                    !this.practiceSolved.has(p) &&
                    !this.choices.has(p) &&
                    this.watch.get(p)?.times.length !== 2 &&
                    now < (this.end ?? 0) &&
                    p.locked <= now &&
                    p.history.length < 6,
                kordle:
                    q?.type === 'kordle'
                        ? {
                              hint:
                                  active &&
                                  answer &&
                                  'word' in answer &&
                                  now >= q.startedAt + kordleHintDelay
                                      ? {
                                            index: this.hintIndex,
                                            letter: split(answer.word)[
                                                this.hintIndex
                                            ],
                                        }
                                      : undefined,
                              attempts: p.history,
                              attemptsLeft: 6 - p.history.length,
                          }
                        : undefined,
            },
        };
    }
    sync() {
        for (const p of this.players) {
            p.socket?.emit('state:update', this.view(p));
        }
    }
    broadcast(event: string, data: unknown) {
        for (const p of this.players) {
            p.socket?.emit(event, data);
        }
    }
    remove(p: Player) {
        clearTimeout(p.expiry);
        this.clearPlayer(p);
        this.safeHits.delete(p);
        this.inputLag.delete(p);
        this.solved.delete(p);
        this.solveTimes.delete(p);
        this.points.delete(p);
        this.totals.delete(p);
        this.practiceSolved.delete(p);
        this.choices.delete(p);
        this.arcade.delete(p);
        this.watch.delete(p);
        this.players = this.players.filter((x) => x !== p);
        if (!this.players.length) {
            this.destroy();
            return;
        }
        if (p.info.isHost) {
            (
                this.players.find((x) => x.socket) ?? this.players[0]
            ).info.isHost = true;
        }
        if (
            this.phase !== 'lobby' &&
            this.phase !== 'gameover' &&
            (this.survival
                ? this.living.length <= 1
                : this.players.length === 1)
        ) {
            this.finish();
            return;
        }
        if (
            this.phase === 'verdict' &&
            this.outcome?.kind === 'living' &&
            this.outcome.winnerId === p.info.id
        ) {
            this.result();
            return;
        }
        const pending =
            this.phase === 'intro'
                ? this.upcoming
                : this.phase === 'question'
                  ? this.current?.q.type
                  : null;
        if (
            this.survival &&
            pending &&
            !reversed(pending) &&
            !this.allowedQuestions().includes(pending)
        ) {
            clearTimeout(this.timer);
            clearTimeout(this.signal);
            this.next();
            return;
        }
        if (
            reversed(pending) &&
            (this.entrants.includes(p) ||
                this.players.length < 3 ||
                this.living.length < 3)
        ) {
            clearTimeout(this.timer);
            this.next();
            return;
        }
        if (this.allChosen()) {
            this.finishChoices();
            return;
        }
        if (this.safeDone()) {
            this.finishSafe();
            return;
        }
        if (this.answersDone()) {
            this.finishAnswers();
            return;
        }
        if (this.phase === 'cursing' && this.curser === p) {
            this.result();
            return;
        }
        if (this.allStopped()) {
            this.finishWatch();
            return;
        }
        this.sync();
    }
    finish() {
        clearTimeout(this.timer);
        clearTimeout(this.signal);
        this.end = null;
        this.phase = 'gameover';
        this.sync();
        this.broadcast('game:over', {
            winnerId: this.view(this.players[0]).winnerId,
        });
    }
    allowedQuestions() {
        const duel = this.living.length === 2;
        const voters = this.players.filter(
            (p) => p.info.connected && this.eligible(p),
        ).length;
        return types.filter((type) => {
            if (type === 'minority') {
                return !duel && voters >= 3;
            }
            return !duel || (type !== 'kordle' && type !== 'fence');
        });
    }
    next() {
        this.reverse = undefined;
        this.safeHits.clear();
        this.inputLag.clear();
        this.stages.clear();
        this.duel = this.survival && this.living.length === 2;
        if (this.duel) {
            this.curses.clear();
        }
        this.skipped = false;
        this.fallenSeat = null;
        this.spared = null;
        this.eliminated = null;
        this.announcement = undefined;
        this.curseTriggered = false;
        this.curser = undefined;
        if (this.survival) {
            if (this.living.length <= 1) {
                this.finish();
                return;
            }
            const allowed: QuestionType[] = this.allowedQuestions();
            this.remaining = this.remaining.filter((t) => allowed.includes(t));
            if (!this.remaining.length) {
                this.remaining = allowed;
            }
        } else if (this.scoreMode) {
            if (this.round >= this.scoreRounds) {
                this.finish();
                return;
            }
            const eligibleType = (type: QuestionType) =>
                this.players.length >= 3 || type !== 'minority';
            this.remaining = this.remaining.filter(eligibleType);
            if (!this.remaining.length) {
                this.remaining = types.filter(eligibleType);
            }
        }
        this.solved.clear();
        this.solveTimes.clear();
        this.points.clear();
        if (!this.remaining.length) {
            this.finish();
            return;
        }
        const special =
            this.round > 0 &&
            !reversed(this.upcoming) &&
            !this.duel &&
            (this.survival || this.scoreMode) &&
            this.living.filter((p) => p.info.connected).length >= 3 &&
            this.reverseRoll();
        let available = this.remaining.filter((t) => t !== this.upcoming);
        if (!this.survival && !this.scoreMode && available.length > 1) {
            const normal = available.filter((t) => !reversed(t));
            const reverse = available.filter(reversed);
            if (normal.length) {
                available =
                    this.round > 0 &&
                    !reversed(this.upcoming) &&
                    reverse.length &&
                    this.reverseRoll()
                        ? reverse
                        : normal;
            }
        }
        // Give the lottery one quarter of a normal draw weight while alternatives remain.
        if (
            available.length > 1 &&
            available.includes('ladder') &&
            randomInt(4) !== 0
        ) {
            available = available.filter((t) => t !== 'ladder');
        }
        if (special) {
            if (!this.reversePool.length) {
                this.reversePool = reverseRounds.filter(
                    (t) => t !== 'ladder' || !this.lotteryDrawn,
                );
            }
            this.upcoming = this.reversePool.splice(
                randomInt(this.reversePool.length),
                1,
            )[0];
        } else {
            this.upcoming = available.length
                ? available[randomInt(available.length)]
                : this.remaining[0];
            this.remaining.splice(this.remaining.indexOf(this.upcoming), 1);
        }
        for (const p of this.players) {
            p.info.ready = false;
        }
        if (this.upcoming === 'ladder') {
            this.lotteryDrawn = true;
        }
        this.orchards = [];
        this.round++;
        this.phase = 'intro';
        this.outcome = null;
        this.arcade.clear();
        this.lanePicks.clear();
        this.practiceLane = 0;
        this.cards = [];
        this.entrants = [];
        this.practiceSolved.clear();
        this.choices.clear();
        this.watch.clear();
        this.finishOrder = [];
        this.current = undefined;
        for (const p of this.players) {
            p.locked = 0;
            p.history = [];
        }
        const intro = this.introMs;
        this.end = Date.now() + intro;
        this.sync();
        this.timer = setTimeout(() => {
            const type = this.upcoming!;
            this.entrants = this.players.filter(
                (p) =>
                    this.eligible(p) &&
                    (!reversed(type) ||
                        (p.info.status === 'alive' && p.info.connected)),
            );
            if (
                reversed(type) &&
                (this.survival || this.scoreMode) &&
                this.entrants.length < 3
            ) {
                this.next();
                return;
            }
            this.cards = type === 'pairs' ? deck() : [];
            this.current = createQuestion(
                type,
                this.history,
                type === 'ladder' && !this.survival && !this.scoreMode
                    ? ['나', '손님 A', '손님 B']
                    : this.entrants.map((p) =>
                          p.info.status === 'soul' ? '영혼' : p.info.nickname,
                      ),
            );
            const { q } = this.current;
            this.phase = 'question';
            this.end = q.endsAt;
            if (type === 'safe' || type === 'timing') {
                for (const player of this.players) {
                    this.measureLag(player);
                }
            }
            if (reversed(type) && type !== 'ladder') {
                const names = this.entrants.map((p) => p.info.nickname);
                if (names.length === 1) {
                    names.push('손님 A', '손님 B');
                }
                this.reverse = new ReverseGame(type, names, q.startedAt);
                this.reverseTick();
                return;
            }
            if (type === 'pairs' || type === 'ladder') {
                this.signal = setTimeout(
                    () => this.sync(),
                    Math.max(
                        0,
                        q.startedAt +
                            (type === 'pairs' ? 2000 : 4000) -
                            Date.now(),
                    ),
                );
            }
            if (type === 'kordle' && 'jamoCount' in q.payload) {
                this.hintIndex = randomInt(q.payload.jamoCount);
                this.signal = setTimeout(
                    () => this.sync(),
                    Math.max(0, q.startedAt + kordleHintDelay - Date.now()),
                );
            }
            this.sync();
            if (
                type === 'shadow' &&
                'faces' in q.payload &&
                'index' in this.current.answer
            ) {
                const prompt = q.payload;
                const after = [...prompt.faces];
                after[this.current.answer.index] = [...'◆★♣♠◉▲✚☾✦●☀☂'].filter(
                    (f) => !after.includes(f),
                )[randomInt(4)];
                this.signal = setTimeout(
                    () => {
                        prompt.faces = after.map(() => '');
                        this.sync();
                        this.signal = setTimeout(
                            () => {
                                prompt.faces = after;
                                this.sync();
                            },
                            Math.max(0, prompt.until - Date.now()),
                        );
                    },
                    Math.max(0, prompt.until - 1300 - Date.now()),
                );
            }
            if ('preview' in q.payload) {
                const prompt = q.payload;
                this.signal = setTimeout(
                    () => {
                        prompt.preview = [];
                        this.sync();
                    },
                    Math.max(0, prompt.hideAt - Date.now()),
                );
            }
            if (type === 'reaction') {
                this.signal = setTimeout(
                    () => {
                        q.signaled = true;
                        this.broadcast('question:signal', {
                            questionId: q.id,
                            at: Date.now(),
                        });
                        this.sync();
                    },
                    randomInt(2000, 6001),
                );
            }
            this.timer = setTimeout(
                () => {
                    if ('kind' in q.payload && q.type !== 'blocks') {
                        this.finishArcade();
                    } else if ('range' in q.payload) {
                        this.finishChoices();
                    } else if (type === 'safe') {
                        this.finishSafe();
                    } else if (type === 'stopwatch') {
                        this.finishWatch();
                    } else {
                        this.finishAnswers();
                    }
                },
                Math.max(0, q.endsAt - Date.now()),
            );
        }, intro);
    }
    close(p?: Player) {
        if (this.scoreMode && this.phase !== 'question') {
            return;
        }
        clearTimeout(this.timer);
        clearTimeout(this.signal);
        if (this.scoreMode) {
            if (this.phase !== 'question' || !this.current) {
                return;
            }
            this.scoreRound(p);
            this.outcome = { kind: 'scored' };
            this.broadcast('question:closed', {
                questionId: this.current.q.id,
                outcome: this.outcome,
                reveal: this.current.answer,
            });
            this.result();
            return;
        }
        const soul = p?.info.status === 'soul';
        this.outcome = !p
            ? { kind: 'timeout' }
            : soul
              ? { kind: 'soul' }
              : { kind: 'living', winnerId: p.info.id };
        this.broadcast('question:closed', {
            questionId: this.current?.q.id,
            outcome: this.outcome,
            reveal: this.current?.answer,
        });
        if (soul && p) {
            this.curser = p;
            this.phase = 'cursing';
            this.end = Date.now() + 10000;
            p.socket?.emit('curse:prompt', { endsAt: this.end });
            this.sync();
            this.timer = setTimeout(() => this.result(), 10000);
            return;
        }

        if (this.survival && p) {
            this.selectionSeat = null;
            this.phase = 'verdict';
            this.end = Date.now() + 10000;
            this.sync();
            this.timer = setTimeout(() => this.result(), 10000);
            return;
        }
        this.result();
    }
    confirm(
        p: Player,
        data: { round: number; targetId: string } | undefined,
        ack: Reply,
        preview = false,
    ) {
        if (
            this.phase !== 'verdict' ||
            this.outcome?.kind !== 'living' ||
            this.outcome.winnerId !== p.info.id ||
            data?.round !== this.round ||
            Date.now() >= (this.end ?? 0)
        ) {
            return fail(
                ack,
                'INVALID_PHASE',
                '현재 판정을 확정할 수 없습니다.',
            );
        }
        const living = this.living;
        const chosen = living.find((x) => x.info.id === data.targetId);
        if (!chosen) {
            return fail(ack, 'INVALID_TARGET', '현재 생존자를 선택하세요.');
        }
        if (preview) {
            if (this.selectionSeat !== chosen.info.seat) {
                this.selectionSeat = chosen.info.seat;
                this.sync();
            }
            return ack({ ok: true });
        }
        this.curseTriggered = [...this.curses.values()].includes(p);
        this.clearPlayer(p);
        const fallen = this.curseTriggered
            ? living[randomInt(living.length)]
            : chosen;
        if (this.curseTriggered) {
            this.announceLoss(fallen, '저주 발동 · 무작위 선정');
        } else {
            this.resolveLoss(fallen);
        }
        ack({ ok: true });
    }
    private announceLoss(player: Player, reason: string) {
        clearTimeout(this.timer);
        clearTimeout(this.signal);
        this.phase = 'announcement';
        this.announcement = {
            playerId: player.info.id,
            nickname: player.info.nickname,
            reason,
        };
        this.end = Date.now() + 3000;
        this.sync();
        this.timer = setTimeout(() => {
            if (this.players.includes(player)) {
                this.resolveLoss(player);
            } else {
                this.next();
            }
        }, 3000);
    }
    resolveLoss(fallen: Player) {
        if (this.draw(this.chancesLeft) !== 0) {
            this.chancesLeft--;
            this.spared = fallen.info.nickname;
            this.result();
            return;
        }
        this.spared = null;
        this.chancesLeft = 6;
        fallen.info.status = 'soul';
        this.clearPlayer(fallen);
        this.fallenSeat = fallen.info.seat;
        this.eliminated = fallen.info.nickname;
        this.result();
    }
    result() {
        clearTimeout(this.timer);
        this.curser = undefined;
        this.phase = 'result';
        const duration = this.scoreMode
            ? 6000
            : this.current?.q.type === 'fence'
              ? 6000
              : this.current?.q.type === 'stopwatch'
                ? 4500
                : this.announcement
                  ? 4000
                  : 3000;
        this.end = Date.now() + duration;
        this.sync();
        this.timer = setTimeout(() => this.next(), duration);
    }
    submit(p: Player, data: any, ack: Reply) {
        const now = Date.now();
        if (
            this.phase !== 'question' ||
            !this.current ||
            data?.questionId !== this.current.q.id ||
            now >= this.current.q.endsAt
        ) {
            return fail(ack, 'QUESTION_CLOSED', '종료된 문제입니다.');
        }
        if (this.solved.has(p) || this.practiceSolved.has(p)) {
            return fail(ack, 'INVALID_PHASE', '이미 정답을 맞혔습니다.');
        }
        if (p.history.length >= 6) {
            return fail(ack, 'ATTEMPTS_EXHAUSTED', '기회를 모두 썼어요.');
        }
        if (now < p.locked) {
            return fail(ack, 'LOCKED', '잠시 기다려 주세요.');
        }
        const { q, answer } = this.current;
        if (q.type === 'pairs' && now < q.startedAt + 2000) {
            return fail(ack, 'LOCKED', '카드를 기억하세요.');
        }
        if ('kind' in q.payload && q.payload.kind === 'ladder') {
            const lane = data.answer?.lane,
                old = this.entrants.indexOf(p);
            if (
                now >= q.startedAt + 4000 ||
                old < 0 ||
                (!(this.scoreMode || this.survival) &&
                    this.lanePicks.size > 0) ||
                !Number.isInteger(lane) ||
                lane < 0 ||
                lane >= q.payload.lanes.length ||
                this.lanePicks.has(old) ||
                this.lanePicks.has(lane)
            ) {
                return fail(
                    ack,
                    'INVALID_ANSWER',
                    '선택 가능한 출발점을 확인하세요.',
                );
            }
            const names = q.payload.lanes;
            [names[old], names[lane]] = [names[lane], names[old]];
            if (this.scoreMode || this.survival) {
                [this.entrants[old], this.entrants[lane]] = [
                    this.entrants[lane],
                    p,
                ];
            } else {
                this.practiceLane = lane;
            }
            this.lanePicks.add(lane);
            this.sync();
            return ack({ ok: true, result: 'recorded' });
        }
        if ('range' in q.payload) {
            if (
                this.choices.has(p) ||
                !data.answer ||
                Object.keys(data.answer).length !== 1
            ) {
                return fail(ack, 'INVALID_ANSWER', '한 번만 제출할 수 있어요.');
            }
            let value: number;
            if (q.type === 'timing') {
                const ms = data.answer.elapsed;
                if (!Number.isInteger(ms) || ms < 0) {
                    return fail(ack, 'INVALID_ANSWER', '시간을 확인하세요.');
                }
                const received = now - q.startedAt;
                value = Math.max(
                    0,
                    Math.min(
                        received,
                        Math.max(
                            ms,
                            received - (this.inputLag.get(p) ?? 0) - 45,
                        ),
                    ),
                );
            } else {
                const index = data.answer.index;
                if (
                    !Number.isInteger(index) ||
                    index < 0 ||
                    index >= q.payload.range
                ) {
                    return fail(
                        ack,
                        'INVALID_ANSWER',
                        '선택할 수 없는 값입니다.',
                    );
                }
                value = index + 1;
            }
            this.choices.set(p, value);
            ack({ ok: true, result: 'recorded' });
            if (this.allChosen()) {
                this.finishChoices();
            } else if (q.type === 'timing') {
                p.socket?.emit('state:update', this.view(p));
            } else {
                this.sync();
            }
            return;
        }
        if (q.type === 'stopwatch') {
            const record = this.watch.get(p) ?? {
                times: [],
                since: q.startedAt,
            };
            if (
                record.times.length === 2 ||
                data.answer?.stop !== record.times.length + 1 ||
                Object.keys(data.answer).length !== 1
            ) {
                return fail(
                    ack,
                    'INVALID_ANSWER',
                    '이미 처리된 기록이거나 잘못된 순서입니다.',
                );
            }
            record.times.push(
                Math.max(0, Math.floor((now - record.since) / 10)),
            );
            record.since = now;
            this.watch.set(p, record);
            if (record.times.length === 2 && this.eligible(p)) {
                this.finishOrder.push(p);
            }
            ack({ ok: true, result: 'recorded' });
            if (this.allStopped()) {
                this.finishWatch();
            } else {
                this.sync();
            }
            return;
        }

        if (
            q.type === 'kordle' &&
            p.history.some((row) => row.guess === data.answer?.word)
        ) {
            return fail(ack, 'INVALID_ANSWER', '이미 시도한 단어입니다.');
        }
        let correct: boolean | undefined;
        if ('trial' in q.payload) {
            const board = q.payload;
            const a = data.answer;
            if (!a || typeof a !== 'object' || Array.isArray(a)) {
                return fail(ack, 'INVALID_ANSWER', '입력을 확인하세요.');
            }
            if (this.reverse) {
                if (
                    (this.reverse.type !== 'bomb' &&
                        now >= this.reverse.until) ||
                    !this.reverse.move(
                        this.entrants.indexOf(p),
                        a.pick,
                        a.serial,
                        now,
                    )
                ) {
                    return fail(
                        ack,
                        'INVALID_ANSWER',
                        '차례와 선택을 확인하세요.',
                    );
                }
                this.reverseTick();
                return ack({ ok: true, result: 'recorded' });
            }
            if (board.trial === 'arrows' || board.trial === 'safe') {
                const stage = this.stages.get(p) ?? 0;
                if (
                    !Number.isInteger(a.step) ||
                    a.index !== stage ||
                    a.step < 0 ||
                    a.step > 3
                ) {
                    return fail(
                        ack,
                        'INVALID_ANSWER',
                        '현재 단계를 확인하세요.',
                    );
                }
                if (board.trial === 'safe') {
                    const elapsed = now - q.startedAt;
                    const allowance = Math.min(
                        400,
                        (this.inputLag.get(p) ?? 0) + 45,
                    );
                    const instant = Number.isFinite(a.elapsed)
                        ? Math.min(
                              elapsed,
                              Math.max(0, elapsed - allowance, a.elapsed),
                          )
                        : elapsed;
                    const hits = this.safeHits.get(p) ?? [];
                    hits.push(
                        safeHit(
                            stage,
                            dial(stage, instant),
                            board.targets[stage],
                        ),
                    );
                    this.safeHits.set(p, hits);
                    this.stages.set(p, hits.length);
                    if (hits.length === 5) {
                        this.solved.add(p);
                    }
                    if (this.safeDone()) {
                        this.finishSafe();
                    } else {
                        this.sync();
                    }
                    return ack({ ok: true, result: 'recorded' });
                }
                const next =
                    board.keys[stage] === a.step
                        ? stage + 1
                        : Math.max(0, stage - 2);
                this.stages.set(p, next);
                correct = next === 25;
                if (!correct) {
                    p.socket?.emit('state:update', this.view(p));
                    return ack({ ok: true, result: 'recorded' });
                }
            } else {
                correct = correctLayout(board, a);
                if (!correct) {
                    return fail(ack, 'INVALID_ANSWER', '연결을 확인하세요.');
                }
            }
        } else if (isArcade(q.payload)) {
            const state = this.arcade.get(p) ?? new ArcadeProgress();
            const board =
                q.payload.kind === 'apples'
                    ? (state.personalBoard ??
                      (this.orchards[state.orchard] ??= q.payload))
                    : q.payload;
            const result = state.play(board, data.answer, this.cards, now);
            if (
                result === 'progress' &&
                board.kind === 'apples' &&
                !hasHarvest(board.fruit, state.removed)
            ) {
                const fruit = reshuffleApples(board.fruit, state.removed);
                if (fruit) {
                    state.personalBoard = { kind: 'apples', fruit };
                    state.shuffleUntil = now + 1600;
                } else {
                    state.personalBoard = undefined;
                    state.shuffleUntil = 0;
                    state.orchard++;
                    state.removed = [];
                    if (!this.orchards[state.orchard]) {
                        const fresh = arcadeBoard('apples', []);
                        if (fresh.kind === 'apples') {
                            this.orchards.push(fresh);
                        }
                    }
                }
            }
            if (result === 'invalid') {
                return fail(ack, 'INVALID_ANSWER', '유효하지 않은 입력입니다.');
            }
            this.arcade.set(p, state);
            if (result === 'progress') {
                if (
                    (q.type === 'race' && state.score % 3 === 0) ||
                    q.type === 'apples' ||
                    (q.type === 'pairs' && !state.open.length)
                ) {
                    this.sync();
                } else {
                    p.socket?.emit('state:update', this.view(p));
                }
                return ack({ ok: true, result: 'recorded' });
            }
            correct = result === 'won';
            if (
                !this.scoreMode &&
                !this.survival &&
                correct &&
                this.entrants.includes(p) &&
                q.type !== 'blocks'
            ) {
                this.finishArcade();
                return ack({ ok: true, result: 'correct' });
            }
        } else {
            correct = grade(q, answer, data.answer);
        }
        if (correct === undefined) {
            return fail(ack, 'INVALID_ANSWER', '답의 형식을 확인하세요.');
        }
        if (correct) {
            if (!this.eligible(p)) {
                this.practiceSolved.add(p);
                this.sync();
                return ack({ ok: true, result: 'correct' });
            }
            if (this.scoreMode || this.survival) {
                this.solved.add(p);
                this.solveTimes.set(p, now - q.startedAt);
                if (this.answersDone()) {
                    this.finishAnswers();
                } else {
                    if (
                        this.survival &&
                        q.type === 'kordle' &&
                        this.solved.size === 1 &&
                        q.endsAt > now + 30000
                    ) {
                        q.endsAt = now + 30000;
                        this.end = q.endsAt;
                        clearTimeout(this.timer);
                        this.timer = setTimeout(
                            () => this.finishAnswers(),
                            30000,
                        );
                    }
                    this.sync();
                }
                return ack({ ok: true, result: 'correct' });
            }
            this.close(p);
            return ack({ ok: true, result: 'correct' });
        }
        if ('word' in answer) {
            const guess = data.answer.word,
                jamo = split(guess);
            const feedback = {
                guess,
                jamo,
                marks: marks(answer.word, jamo),
                attemptsLeft: 5 - p.history.length,
            };
            p.history.push(feedback);
            ack({ ok: true, result: 'wrong', lockedUntil: null, feedback });
            if (
                this.answersDone() ||
                (!this.survival && !this.scoreMode && p.history.length >= 6)
            ) {
                this.finishAnswers();
            } else {
                this.sync();
            }
            return;
        }
        const delay = q.type === 'shuffle' || q.type === 'shadow' ? 2000 : 5000;
        p.locked = now + delay;
        ack({ ok: true, result: 'wrong', lockedUntil: p.locked });
        this.sync();
        setTimeout(() => {
            if (this.phase === 'question' && this.current?.q === q) {
                this.sync();
            }
        }, delay + 1).unref();
    }
}
export function connect(io: Server) {
    io.on('connection', (socket) => {
        let game: Game | undefined, member: Player | undefined;
        function handle(
            event: string,
            run: (g: Game, p: Player, data: any, ack: Reply) => void,
        ) {
            socket.on(event, (data, ack) => {
                if (typeof ack !== 'function') {
                    return;
                }
                if (!game || !member || member.socket !== socket) {
                    return fail(ack, 'NOT_IN_ROOM', '먼저 방에 참가하세요.');
                }
                run(game, member, data, ack);
            });
        }
        handle('chat:send', (g, p, data, ack) => {
            const raw = data?.text;
            if (
                typeof raw !== 'string' ||
                raw.length > chatLimit ||
                !raw.trim()
            ) {
                return fail(
                    ack,
                    'INVALID_CHAT',
                    '메시지는 1~' + chatLimit + '자로 입력하세요.',
                );
            }
            const now = Date.now();
            if (now - (p.lastChatAt ?? 0) < 500) {
                return fail(ack, 'CHAT_RATE_LIMIT', '잠시 후 다시 보내세요.');
            }
            p.lastChatAt = now;
            g.broadcast('chat:message', {
                id: randomUUID(),
                roomCode: g.code,
                playerId: p.info.id,
                nickname: p.info.nickname,
                text: raw.trim(),
            });
            ack({ ok: true });
        });
        socket.on('room:join', (data, ack) => {
            if (typeof ack !== 'function') {
                return;
            }
            const g = games.get(data?.roomCode);
            if (!g) {
                return fail(
                    ack,
                    'ROOM_NOT_FOUND',
                    '존재하지 않거나 만료된 방입니다.',
                );
            }
            if (member && game !== g) {
                return fail(ack, 'INVALID_PHASE', '현재 방에서 먼저 나가세요.');
            }
            let p = member ?? g.players.find((x) => x.token === data.token);
            if (!p) {
                if (g.phase !== 'lobby') {
                    return fail(
                        ack,
                        'GAME_IN_PROGRESS',
                        '이미 시작한 방입니다.',
                    );
                }
                if (g.players.length >= 6) {
                    return fail(ack, 'ROOM_FULL', '방이 가득 찼어요.');
                }
                const nickname =
                    typeof data.nickname === 'string'
                        ? data.nickname.trim()
                        : '';
                if (!nickname || [...nickname].length > 10) {
                    return fail(
                        ack,
                        'INVALID_NICKNAME',
                        '닉네임은 1~10자로 입력하세요.',
                    );
                }
                // Fill the opposite seat first, without moving existing guests.
                const first = g.players[0]?.info.seat ?? 0;
                const seat = [0, 3, 1, 4, 2, 5]
                    .map((n) => (n + first) % 6)
                    .find((n) => !g.players.some((x) => x.info.seat === n))!;
                p = {
                    token: randomUUID(),
                    info: {
                        mask: [seat, ...masks.keys()].find(
                            (n) =>
                                !g.players.some(
                                    (other) =>
                                        (other.info.mask ?? other.info.seat) ===
                                        n,
                                ),
                        ),
                        nickname,
                        id: randomUUID(),
                        status: 'alive',
                        connected: true,
                        isHost: !g.players.length,
                        seat,
                    },
                    locked: 0,
                    history: [],
                };
                clearTimeout(g.timer);
                g.players.push(p);
                g.players.sort((a, b) => a.info.seat - b.info.seat);
            }
            clearTimeout(p.expiry);
            const previous = p.socket;
            game = g;
            member = p;
            p.socket = socket;
            p.info.connected = true;
            if (previous && previous !== socket) {
                previous.emit('session:replaced', {});
                previous.disconnect(true);
            }
            ack({
                ok: true,
                playerId: p.info.id,
                token: p.token,
                state: g.view(p),
            });
            g.sync();
        });
        socket.on('disconnect', () => {
            const g = game,
                p = member;
            if (!g || !p || p.socket !== socket) {
                return;
            }
            p.socket = undefined;
            p.info.connected = false;
            g.sync();
            p.expiry = setTimeout(() => g.remove(p), 60000).unref();
        });
        handle('room:mode', (g, p, data, ack) => {
            if (!p.info.isHost) {
                return fail(ack, 'NOT_HOST', '방장만 변경할 수 있습니다.');
            }
            if (
                g.phase !== 'lobby' ||
                !['score', 'survival'].includes(data?.mode)
            ) {
                return fail(
                    ack,
                    'INVALID_PHASE',
                    '대기실에서 모드를 선택하세요.',
                );
            }
            if (data.rounds !== undefined) {
                if (
                    data.mode !== 'score' ||
                    !Number.isInteger(data.rounds) ||
                    data.rounds < 1 ||
                    data.rounds > 50
                ) {
                    return fail(ack, 'INVALID_ANSWER', '1~50판 중 선택하세요.');
                }
                g.scoreRounds = data.rounds;
            }
            g.scoreMode = data.mode === 'score';
            g.sync();
            ack({ ok: true });
        });
        handle('room:profile', (g, p, data, ack) => {
            if (g.phase !== 'lobby') {
                return fail(
                    ack,
                    'INVALID_PHASE',
                    '대기실에서만 변경할 수 있어요.',
                );
            }
            if (
                Number.isInteger(data?.mask) &&
                data.mask >= 0 &&
                data.mask < masks.length
            ) {
                if (
                    g.players.some(
                        (x) =>
                            x !== p &&
                            (x.info.mask ?? x.info.seat) === data.mask,
                    )
                ) {
                    return fail(
                        ack,
                        'MASK_TAKEN',
                        '다른 참가자가 먼저 고른 가면입니다.',
                    );
                }
                p.info.mask = data.mask;
            } else if (typeof data?.ready === 'boolean') {
                p.info.ready = data.ready;
            } else {
                return fail(ack, 'INVALID_ANSWER', '설정을 확인하세요.');
            }
            g.sync();
            ack({ ok: true });
        });
        handle('room:leave', (g, p, _, ack) => {
            member = undefined;
            game = undefined;
            g.remove(p);
            ack({ ok: true });
        });
        handle('verdict:preview', (g, p, data, ack) =>
            g.confirm(p, data, ack, true),
        );
        handle('verdict:confirm', (g, p, data, ack) => g.confirm(p, data, ack));
        handle('curse:cast', (g, p, data, ack) => {
            if (
                g.phase !== 'cursing' ||
                g.curser !== p ||
                Date.now() >= (g.end ?? 0)
            ) {
                return fail(ack, 'NOT_CURSER', '저주를 선택할 수 없어요.');
            }
            const target = g.living.find((x) => x.info.id === data?.targetId);
            if (!target) {
                return fail(ack, 'INVALID_TARGET', '생존자를 선택하세요.');
            }
            g.curses.set(p, target);
            g.result();
            ack({ ok: true });
        });
        handle('practice:skip', (g, p, d, ack) => {
            if (
                g.survival ||
                g.scoreMode ||
                !p.info.isHost ||
                g.phase !== 'question' ||
                d?.questionId !== g.current?.q.id
            ) {
                return fail(
                    ack,
                    'INVALID_PHASE',
                    '연습 문제에서만 가능합니다.',
                );
            }
            g.skipped = true;
            g.close();
            ack({ ok: true });
        });
        for (const event of [
            'survival:start',
            'game:start',
            'practice:start',
            'game:restart',
        ]) {
            handle(event, (g, p, data, ack) => {
                if (!p.info.isHost) {
                    return fail(ack, 'NOT_HOST', '방장만 가능합니다.');
                }
                const restart = event === 'game:restart';
                if (g.phase !== (restart ? 'gameover' : 'lobby')) {
                    return fail(
                        ack,
                        'INVALID_PHASE',
                        '현재 단계에서는 불가능합니다.',
                    );
                }
                if (restart) {
                    for (const x of g.players) {
                        if (!x.socket) {
                            clearTimeout(x.expiry);
                        }
                    }
                    g.players = g.players.filter((x) => x.socket);
                    for (const x of g.players) {
                        x.info.ready = false;
                        x.info.status = 'alive';
                        x.history = [];
                        x.locked = 0;
                    }
                    g.totals.clear();
                    g.points.clear();
                    g.solved.clear();
                    g.solveTimes.clear();
                    g.practiceSolved.clear();
                    g.entrants = [];
                    g.arcade.clear();
                    g.cards = [];
                    g.choices.clear();
                    g.duel = false;
                    g.survival = false;
                    g.curses.clear();
                    g.curser = undefined;
                    g.fallenSeat = null;
                    g.chancesLeft = 6;
                    g.spared = null;
                    g.eliminated = null;
                    g.announcement = undefined;
                    g.curseTriggered = false;
                    g.upcoming = null;
                    g.skipped = false;
                    g.phase = 'lobby';
                    g.watch.clear();
                    g.finishOrder = [];
                    g.current = undefined;
                    g.round = 0;
                    g.outcome = null;
                    g.sync();
                } else {
                    if (
                        (event === 'practice:start'
                            ? g.players.length !== 1
                            : g.players.length < 2) ||
                        g.players.some((x) => !x.socket)
                    ) {
                        return fail(
                            ack,
                            'NOT_ENOUGH_PLAYERS',
                            '참가 인원과 연결을 확인하세요.',
                        );
                    }
                    g.scoreMode = event === 'game:start' && g.scoreMode;
                    g.survival = event !== 'practice:start' && !g.scoreMode;
                    g.lotteryDrawn = false;
                    g.reversePool = [];
                    g.reverse = undefined;
                    g.remaining =
                        event === 'practice:start'
                            ? [...types, ...reverseRounds]
                            : [...types];
                    if (
                        event === 'practice:start' &&
                        (types.includes(data?.first) || reversed(data?.first))
                    ) {
                        g.remaining = [data.first];
                    }
                    g.next();
                }
                ack({ ok: true });
            });
        }
        handle('answer:submit', (g, p, d, ack) => g.submit(p, d, ack));
    });
}
