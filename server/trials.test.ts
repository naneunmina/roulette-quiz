import test from 'node:test';
import assert from 'node:assert/strict';
import {
    safeHit,
    safeTotal,
    correctLayout,
    trace,
    reversed,
    reverseTypes,
} from '../shared/trials.js';
import { makeTrial } from './questions/trials.js';
import { ReverseGame } from './questions/reverse.js';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { Server } from 'socket.io';
import { io } from 'socket.io-client';
import { Game, connect, games } from './game.js';
import { createQuestion } from './questions/index.js';
for (const t of ['mirrors', 'wires', 'circuit'] as const) {
    test(t + ' 생성한 판 150개에 실제 해답이 있고 빈 답은 거부한다', () => {
        for (let i = 0; i < 150; i++) {
            const { board, solution } = makeTrial(t);
            assert(solution && correctLayout(board, solution));
            assert(!correctLayout(board, { layout: Array(36).fill(0) }));
            assert(!correctLayout(board, { paths: [] }));
            if (board.trial === 'mirrors') {
                assert(!trace(board, Array(36).fill(0)).complete);
            }
        }
    });
}
function room(count = 4) {
    const g = new Game('TEST');
    g.players = Array.from({ length: count }, (_, seat) => ({
        token: String(seat),
        history: [],
        locked: 0,
        info: {
            id: String(seat),
            nickname: String(seat),
            seat,
            isHost: seat === 0,
            status: 'alive',
            connected: true,
        },
    }));
    g.scoreMode = true;
    g.scoreRounds = 50;
    g.introMs = 100;
    g.reverseRoll = () => true;
    return g;
}
test('첫 판 일반, 연속 역방향 금지, 별도 순환, 2인 제외', () => {
    for (const n of [2, 3]) {
        const g = room(n);
        const pool = new Set();
        for (let i = 0; i < 12; i++) {
            g.next();
            clearTimeout(g.timer);
            if (i >= 6) {
                assert.notEqual(g.upcoming, 'ladder');
            }
            assert.equal(reversed(g.upcoming), n === 3 && i % 2 === 1);
            if (i < 6 && reversed(g.upcoming)) {
                pool.add(g.upcoming);
            }
        }
        assert.equal(pool.size, n === 3 ? 3 : 0);
    }
});
for (const type of reverseTypes) {
    test(type + ' 개인 정보, 차례, 자동 진행 및 패배자 채점', () => {
        for (let n = 3; n <= 6; n++) {
            const g = room(n);
            g.phase = 'question';
            g.entrants = g.players.slice();
            g.current = createQuestion(type);
            const game = (g.reverse = new ReverseGame(
                type,
                g.players.map((p) => p.info.nickname),
                0,
            ));
            const v = game.view(game.active);
            assert(!('trap' in v || 'deadline' in v || 'hands' in v));
            assert(!game.move((game.active + 1) % n, 0, game.serial, 0));
            for (
                let i = 1;
                i < 90 && game.loser < 0 && i * 1000 < game.deadline;
                i++
            ) {
                game.auto(i * 1000);
            }
            g.reverseTick();
            clearTimeout(g.timer);
            assert.equal(g.phase, 'result');
            assert.equal(g.points.get(g.players[game.loser]), 0);
            assert.equal(g.standings.filter((s) => s.points > 0).length, n - 1);
        }
    });
}
test('방향키 오답 두 칸 후퇴 및 완주 후 상대방 계속 참여', () => {
    const g = room(2);
    g.phase = 'question';
    g.current = createQuestion('arrows');
    const q = g.current.q;
    g.end = q.endsAt;
    assert('trial' in q.payload && q.payload.trial === 'arrows');
    const press = (index: number, step: number) =>
        g.submit(
            g.players[0],
            { questionId: q.id, answer: { index, step } },
            (r) => assert((r as { ok: boolean }).ok),
        );
    const keys = q.payload.keys;
    press(0, keys[0]);
    press(1, keys[1]);
    press(2, (keys[2] + 1) % 4);
    assert.equal(g.view(g.players[0]).you.stage, 0);
    keys.forEach((k, i) => press(i, k));
    assert(g.view(g.players[0]).you.solved);
    assert(g.view(g.players[1]).you.canAnswer);
});

test(
    '세 명이 역방향 게임에서 교대로 입력하고 패배자만 0점을 받는다',
    { timeout: 15000 },
    async (t) => {
        const http = createServer(),
            server = new Server(http);
        connect(server);
        http.listen(0, '127.0.0.1');
        await once(http, 'listening');
        const address = http.address();
        assert(address && typeof address !== 'string');
        const g = new Game('TURN');
        games.set(g.code, g);
        const clients = [0, 1, 2].map(() =>
            io('http://127.0.0.1:' + address.port, {
                transports: ['websocket'],
            }),
        );
        t.after(() => {
            clients.forEach((c) => c.close());
            g.destroy();
            void server.close();
        });
        for (const [i, c] of clients.entries()) {
            assert(
                (
                    await c.emitWithAck('room:join', {
                        roomCode: g.code,
                        nickname: '참가자' + i,
                    })
                ).ok,
            );
        }
        g.scoreMode = true;
        g.scoreRounds = 10;
        g.introMs = 100;
        g.reverseRoll = () => true;
        for (const type of reverseTypes) {
            g.round = 1;
            g.upcoming = 'typing';
            g.reversePool = [type];
            g.next();
            while (g.phase !== 'question') {
                await new Promise((resolve) => setTimeout(resolve, 30));
            }
            const game = g.reverse!;
            assert.equal(game.type, type);
            const submit = (i: number, pick: number) =>
                clients
                    .find((c) => c.id === g.entrants[i].socket?.id)!
                    .emitWithAck('answer:submit', {
                        questionId: g.current!.q.id,
                        answer: { pick, serial: game.serial },
                    });
            assert(!(await submit((game.active + 1) % 3, 0)).ok);
            if (type === 'bomb') {
                const first = game.active;
                for (const k of [...game.keys]) {
                    assert((await submit(first, k)).ok);
                }
                assert((await submit(first, (first + 1) % 3)).ok);
                for (const k of [...game.keys]) {
                    assert((await submit(game.active, k)).ok);
                }
                assert(!(await submit(game.active, first)).ok);
                game.deadline = 0;
                g.reverseTick();
            } else if (type === 'croc') {
                assert((await submit(game.active, game.trap)).ok);
            }
            assert.equal(g.phase, 'result');
            assert.equal(g.points.get(g.players[game.loser]), 0);
            assert.equal(g.standings.filter((r) => r.points > 0).length, 2);
            clearTimeout(g.timer);
        }
    },
);
test('역방향은 고정 10%이며 연속 출제하지 않는다', () => {
    const g = room(3);
    assert.equal(g.reverseChance, 10);
    g.reverseRoll = () => true;
    g.round = 7;
    g.upcoming = 'typing';
    g.next();
    clearTimeout(g.timer);
    assert(reversed(g.upcoming));
    g.next();
    clearTimeout(g.timer);
    assert(!reversed(g.upcoming));
});
test('금고 각도 경계와 0도 통과, 실패와 미시도 오차', () => {
    assert.equal(safeHit(0, 358, 1).points, 100);
    assert.equal(safeHit(1, 1, 353).points, 80);
    assert.equal(safeHit(4, 20, 0).points, 50);
    assert.equal(safeHit(4, 20.01, 0).points, 0);
    assert.equal(safeTotal([safeHit(0, 1, 0)]).error, 721);
});
test('금고 다섯 번 모두 판정하고 총점과 오차로 순위를 매긴다', () => {
    const g = room(3);
    g.current = createQuestion('safe');
    g.phase = 'question';
    const q = g.current.q;
    g.end = q.endsAt;
    assert('trial' in q.payload && q.payload.trial === 'safe');
    q.payload.targets.fill(0);
    for (const [index, p] of g.players.entries()) {
        const hits = Array.from({ length: 4 }, () =>
            safeHit(0, index === 0 ? 1 : index === 1 ? 2 : 7, 0),
        );
        g.safeHits.set(p, hits);
        g.stages.set(p, 4);
        q.startedAt = Date.now();
        g.submit(
            p,
            { questionId: q.id, answer: { index: 4, step: 0, elapsed: 0 } },
            (r) => assert((r as { ok: boolean }).ok),
        );
        assert.equal(g.safeHits.get(p)?.length, 5);
        if (index < 2) {
            assert.equal(g.phase, 'question');
        }
    }
    clearTimeout(g.timer);
    assert.equal(g.phase, 'result');
    assert.deepEqual(
        g.players.map((p) => g.points.get(p)),
        [100, 90, 80],
    );
});

test('전선 다섯 쌍을 모두 연결해도 빈칸이 남으면 거부한다', () => {
    const paths = Array.from({ length: 5 }, (_, y) =>
        Array.from({ length: 6 }, (_, x) => 6 * y + x),
    );
    assert(
        !correctLayout(
            { trial: 'wires', ends: paths.map((p) => [p[0], p[5]]) },
            { paths },
        ),
    );
});
test('전선 생성 해답은 36칸을 덮고 각 선은 두 번 이상 꺾인다', () => {
    for (let i = 0; i < 500; i++) {
        const { board, solution } = makeTrial('wires');
        assert(
            solution && 'paths' in solution && correctLayout(board, solution),
        );
        assert.equal(new Set(solution.paths.flat()).size, 36);
        for (const line of solution.paths) {
            assert(line.length >= 6);
            assert(new Set(line.slice(1).map((v, j) => v - line[j])).size >= 3);
        }
    }
});

test('영혼이 접속해 있어도 최후 2인은 폭탄을 포함한 역방향 추첨을 건너뛴다', () => {
    const g = room(3);
    g.scoreMode = false;
    g.survival = true;
    g.players[2].info.status = 'soul';
    g.round = 4;
    g.upcoming = 'typing';
    g.reversePool = ['bomb'];
    g.reverseRoll = () => assert.fail('결전에서는 역방향을 추첨하면 안 된다');
    g.next();
    clearTimeout(g.timer);
    assert(g.duel);
    assert(!reversed(g.upcoming));
});
