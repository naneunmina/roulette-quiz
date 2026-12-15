import { uniqueFence } from './questions/fence.js';
import { isKordleWord } from '../shared/hangul.js';
import { kordleWords, phrases } from './questions/bank.js';
import { ladderPath, isArcade } from '../shared/arcade.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { Server } from 'socket.io';
import { io } from 'socket.io-client';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { setTimeout as sleep } from 'node:timers/promises';
import { Game, games, connect, resolveChoices } from './game.js';
import { marks, split, createQuestion, grade } from './questions/index.js';

test('겹모음, 중복 자모, 타이핑 공백과 반응 신호', () => {
    assert.deepEqual(split('사과'), ['ㅅ', 'ㅏ', 'ㄱ', 'ㅗ', 'ㅏ']);
    assert.deepEqual(marks('사과', split('사사')), [
        'correct',
        'correct',
        'absent',
        'present',
    ]);
    const { q } = createQuestion('reaction');
    assert.equal(grade(q, {}, {}), false);
    q.signaled = true;
    assert.equal(grade(q, {}, {}), true);
    assert.equal(
        grade(
            createQuestion('typing').q,
            { text: '가 나' },
            { text: ' 가  나  ' },
        ),
        true,
    );
});

test(
    '6인 대전의 호스트 권한, 재접속, 선착순, 결과와 재시작',
    { timeout: 60000 },
    async (t) => {
        const http = createServer();
        const server = new Server(http);
        connect(server);
        http.listen(0, '127.0.0.1');
        await once(http, 'listening');
        const address = http.address();
        assert(address && typeof address !== 'string');
        const roomCode = 'TEST';
        const g = new Game(roomCode, () => 0);
        g.introMs = 1500;
        g.reverseRoll = () => false;
        const allowed = g.allowedQuestions.bind(g);
        g.allowedQuestions = () =>
            allowed().filter(
                (t) =>
                    !['arrows', 'safe', 'circuit', 'mirrors', 'wires'].includes(
                        t,
                    ),
            );
        games.set(roomCode, g);
        const open = () =>
            io('http://127.0.0.1:' + address.port, {
                transports: ['websocket'],
                reconnection: false,
            });
        const a = open(),
            b = open(),
            c = open();
        t.after(() => {
            a.close();
            b.close();
            c.close();
            g.destroy();
            void server.close();
        });
        const host = await a.emitWithAck('room:join', {
            roomCode,
            nickname: '하나',
        });
        const other = await b.emitWithAck('room:join', {
            roomCode,
            nickname: '둘',
        });
        assert(!JSON.stringify(other.state).includes(host.token));
        assert.equal(
            (await b.emitWithAck('game:start', {})).error.code,
            'NOT_HOST',
        );
        const back = await c.emitWithAck('room:join', {
            roomCode,
            token: other.token,
        });
        assert.equal(
            (await c.emitWithAck('room:profile', { mask: 4 })).ok,
            true,
        );
        assert.equal(
            (await c.emitWithAck('room:profile', { ready: true })).ok,
            true,
        );

        assert(g.players[1].info.ready);
        assert.equal(
            (await a.emitWithAck('room:profile', { mask: 4 })).error.code,
            'MASK_TAKEN',
        );
        assert.equal(back.playerId, other.playerId);
        assert.equal(g.players.length, 2);
        assert.equal(g.players[1].info.seat, 3);
        const guests = Array.from({ length: 4 }, open);
        t.after(() => {
            for (const client of guests) {
                client.close();
            }
        });
        for (const [i, client] of guests.entries()) {
            await client.emitWithAck('room:join', {
                roomCode,
                nickname: '손님' + i,
            });
        }
        assert.equal(
            g.players.find((x) => x.info.id === other.playerId)?.info.seat,
            3,
        );

        assert.equal(new Set(g.players.map((p) => p.info.mask)).size, 6);
        assert.equal(new Set(g.players.map((p) => p.info.seat)).size, 6);
        assert.equal((await a.emitWithAck('game:start', {})).ok, true);
        const seen = new Set();
        for (let i = 0; i < 5; i++) {
            while (g.phase !== 'question') {
                await sleep(50);
            }
            const current = g.current!;
            const { q, answer } = current;
            assert.equal(g.view(g.players[1]).reveal, null);
            seen.add(q.type);
            async function decide() {
                if (g.phase === 'question') {
                    assert(g.solved.has(g.players[0]));
                    g.finishAnswers();
                }
                assert.equal(g.phase, 'verdict');
                assert.equal(g.living.length, 6 - i);
                const targetId = g.living.find(
                    (x) => x.info.id !== host.playerId,
                )!.info.id;
                const pick = { targetId, round: g.round };
                assert.equal(
                    (await c.emitWithAck('verdict:preview', pick)).ok,
                    false,
                );
                assert.equal(
                    (await a.emitWithAck('verdict:preview', pick)).ok,
                    true,
                );
                assert.equal(
                    g.view(g.players[1]).selectionSeat,
                    g.living.find((x) => x.info.id === targetId)!.info.seat,
                );
                assert.equal(g.phase, 'verdict');
                assert.equal(
                    (await c.emitWithAck('verdict:confirm', pick)).ok,
                    false,
                );
                assert.equal(
                    (
                        await a.emitWithAck('verdict:confirm', {
                            ...pick,
                            round: 0,
                        })
                    ).ok,
                    false,
                );
                assert.equal(
                    (await a.emitWithAck('verdict:confirm', pick)).ok,
                    true,
                );
                assert.equal(
                    (await a.emitWithAck('verdict:confirm', pick)).ok,
                    false,
                );
                assert.equal(g.living.length, 5 - i);
            }
            if (isArcade(q.payload)) {
                const board = q.payload;
                const move = async (answer: object) => {
                    const reply = await a.emitWithAck('answer:submit', {
                        questionId: q.id,
                        answer,
                    });
                    assert(reply.ok);
                };
                if (board.kind === 'ladder') {
                    board.prize = ladderPath(0, board.rungs).at(-1)!;
                    g.finishArcade();
                }
                if (board.kind === 'blocks') {
                    await move({
                        count: board.heights.reduce((a, b) => a + b, 0),
                    });
                }
                if (board.kind === 'pairs') {
                    await sleep(Math.max(0, q.startedAt + 2050 - Date.now()));
                    for (let symbol = 0; symbol < 8; symbol++) {
                        for (const [flip, id] of g.cards.entries()) {
                            if (id === symbol) {
                                await move({ flip });
                            }
                        }
                    }
                }
                if (board.kind === 'race') {
                    for (let tap = 1; tap <= board.goal; tap++) {
                        await move({ tap, side: tap % 2 ? 'left' : 'right' });
                    }
                }
                if (board.kind === 'apples') {
                    board.fruit[0] = 4;
                    board.fruit[1] = 6;
                    await move({ rect: [0, 1] });
                    assert.equal(g.phase, 'question');
                    g.finishArcade();
                }
                await decide();
                continue;
            }
            if ('range' in q.payload) {
                g.choices.set(g.players[0], q.type === 'timing' ? 10000 : 1);
                if (q.type === 'minority') {
                    g.choices.set(g.players[1], 2);
                    g.choices.set(g.players[2], 2);
                }
                g.finishChoices();
                await decide();
                continue;
            }
            if ('faces' in q.payload) {
                await sleep(Math.max(0, q.payload.until - Date.now() + 30));
            }
            if (q.type === 'stopwatch') {
                for (const stop of [1, 2]) {
                    assert.equal(
                        (
                            await a.emitWithAck('answer:submit', {
                                questionId: q.id,
                                answer: { stop },
                            })
                        ).result,
                        'recorded',
                    );
                }
                g.finishWatch();
                await decide();
                continue;
            }
            if ('hideAt' in q.payload) {
                await sleep(Math.max(0, q.payload.hideAt - Date.now() + 30));
            }
            if (q.type === 'reaction') {
                const early = await guests[3].emitWithAck('answer:submit', {
                    questionId: q.id,
                    answer: {},
                });
                assert.equal(early.result, 'wrong');
                assert.equal(
                    (
                        await guests[3].emitWithAck('answer:submit', {
                            questionId: q.id,
                            answer: {},
                        })
                    ).error.code,
                    'LOCKED',
                );
                while (!q.signaled) {
                    await sleep(50);
                }
            }
            const data = { questionId: q.id, answer };
            assert.equal(
                (await a.emitWithAck('answer:submit', data)).result,
                'correct',
            );
            assert.equal(
                (await c.emitWithAck('answer:submit', data)).result,
                'correct',
            );
            await decide();
        }
        assert.equal(seen.size, 5);
        while (g.phase !== 'gameover') {
            await sleep(50);
        }
        const result = g.view(g.players[0]);
        assert.equal(result.winnerId, host.playerId);
        assert.equal(g.living.length, 1);
        assert(!('scores' in result));
        assert.equal((await a.emitWithAck('game:restart', {})).ok, true);
        for (const client of guests) {
            await client.emitWithAck('room:leave', {});
        }
        await a.emitWithAck('room:leave', {});
        assert.equal(g.players[0].info.isHost, true);
        await c.emitWithAck('room:leave', {});
        assert(!games.has(roomCode));
    },
);

test('생존전의 비공개 저주와 최후 생존자', { timeout: 22000 }, async (t) => {
    const http = createServer();
    const server = new Server(http);
    connect(server);
    http.listen(0, '127.0.0.1');
    await once(http, 'listening');
    const address = http.address();
    assert(address && typeof address !== 'string');
    const roomCode = 'SURV';
    const g = new Game(roomCode, () => 0);
    g.introMs = 1500;
    g.reverseRoll = () => false;
    games.set(roomCode, g);
    const clients = [0, 1, 2, 3, 4].map(() =>
        io('http://127.0.0.1:' + address.port, {
            transports: ['websocket'],
            reconnection: false,
        }),
    );
    t.after(() => {
        clients.forEach((x) => x.close());
        g.destroy();
        void server.close();
    });
    const byId = new Map<string, (typeof clients)[number]>();
    for (const [i, x] of clients.entries()) {
        const joined = await x.emitWithAck('room:join', {
            roomCode,
            nickname: '참가자' + i,
        });
        byId.set(joined.playerId, x);
    }
    assert.equal((await clients[0].emitWithAck('survival:start', {})).ok, true);
    const host = g.players[0];
    g.close(host);
    assert.equal(
        (
            await clients[0].emitWithAck('verdict:confirm', {
                targetId: g.players[1].info.id,
                round: g.round,
            })
        ).ok,
        true,
    );
    const ghost = g.players.find((x) => x.info.status === 'soul')!;
    assert(ghost && ghost !== host);
    g.close(ghost);
    assert.equal(g.view(host).canCurse, false);
    assert.equal(g.view(ghost).canCurse, true);
    assert.deepEqual(g.view(host).lastOutcome, { kind: 'soul' });
    const choice = { targetId: host.info.id };
    assert.equal(
        (await clients[0].emitWithAck('curse:cast', choice)).error.code,
        'NOT_CURSER',
    );
    assert.equal(
        (await byId.get(ghost.info.id)!.emitWithAck('curse:cast', choice)).ok,
        true,
    );
    assert.equal(g.view(ghost).you.curseActive, true);
    assert.equal(g.view(host).you.curseActive, false);
    const second = g.players[2];
    second.info.status = 'soul';
    g.close(second);
    assert.equal(
        (await byId.get(second.info.id)!.emitWithAck('curse:cast', choice)).ok,
        true,
    );
    assert.equal(g.curses.size, 2);
    clearTimeout(g.timer);
    g.remaining = ['typing'];
    g.next();
    await sleep(2100);
    assert.equal(g.view(ghost).you.canAnswer, true);
    const practice = await byId
        .get(ghost.info.id)!
        .emitWithAck('answer:submit', {
            questionId: g.current!.q.id,
            answer: g.current!.answer,
        });
    assert.equal(practice.result, 'correct');
    assert(g.view(ghost).you.practiceSolved);
    assert.equal(g.phase, 'question');
    assert.equal(g.curses.size, 2);
    g.close(host);
    assert.equal(
        (
            await clients[0].emitWithAck('verdict:confirm', {
                targetId: ghost.info.id,
                round: g.round,
            })
        ).ok,
        false,
    );
    assert.equal(
        (
            await clients[0].emitWithAck('verdict:confirm', {
                targetId: host.info.id,
                round: g.round,
            })
        ).ok,
        true,
    );
    assert(g.curseTriggered);
    assert.equal(g.phase, 'announcement');
    const notice = g.view(ghost).announcement;
    assert(notice);
    assert.equal(g.living.length, 3);
    assert.equal(g.eliminated, null);
    await sleep(3100);
    assert.equal(g.eliminated, notice.nickname);
    assert.equal(g.curses.size, 0);
    assert.equal(g.living.length, 2);
    clearTimeout(g.timer);
    g.remaining = ['typing'];
    g.next();
    assert(g.duel);
    await sleep(2100);
    assert(g.view(ghost).you.canAnswer);
    const response = await byId
        .get(ghost.info.id)!
        .emitWithAck('answer:submit', {
            questionId: g.current!.q.id,
            answer: g.current!.answer,
        });
    assert.equal(response.result, 'correct');
    assert(g.view(ghost).you.practiceSolved);
    assert(!g.view(ghost).you.canAnswer);
    assert.equal(g.phase, 'question');
    assert(g.living.every((p) => g.view(p).you.canAnswer));
    assert.equal(g.curses.size, 0);
    const finalist = g.living[0];
    g.close(finalist);
    g.confirm(
        finalist,
        { round: g.round, targetId: g.living[1].info.id },
        (r) => assert.deepEqual(r, { ok: true }),
    );
    clearTimeout(g.timer);
    g.next();
    assert.equal(g.view(host).winnerId, g.living[0].info.id);
    assert.equal((await clients[0].emitWithAck('game:restart', {})).ok, true);
    assert.equal(g.living.length, 5);
});

test('입력 형식 오류와 오답을 분리하고 새로운 문제의 판정을 검증한다', () => {
    const { q } = createQuestion('kordle');
    assert.equal(q.endsAt - q.startedAt, 150000);
    assert.deepEqual(q.payload, { jamoCount: 6, maxAttempts: 6 });
    for (const word of ['바다', '사과', '나ㄱ', '광장', '가나다라']) {
        assert.equal(grade(q, { word: '창문' }, { word }), undefined);
    }
    assert.equal(grade(q, { word: '창문' }, { word: '바나나' }), false);
    assert.equal(grade(q, { word: '바나나' }, { word: '창문' }), false);
    assert.equal(grade(q, { word: '바나나' }, { word: '바나나' }), true);
    assert.equal(grade(q, { word: '창문' }, { word: '창문' }), true);
    assert.equal(grade(q, { text: '문장' }, { text: '   ' }), undefined);
    assert.equal(
        grade(q, { text: '문장' }, { text: '문장'.normalize('NFD') }),
        true,
    );
    for (const type of ['oddone', 'ink', 'math', 'typing', 'memory'] as const) {
        const { q, answer } = createQuestion(type);
        if ('hideAt' in q.payload) {
            assert.deepEqual(
                [...q.payload.preview].sort(),
                [0, 1, 2, 3, 4, 5, 6, 7, 8],
            );
            assert.equal(grade(q, answer, answer), undefined);
            q.payload.hideAt = Date.now() - 1;
            assert.equal(
                grade(q, answer, { sequence: [0, 1, 2, 3, 4] }),
                undefined,
            );
            assert.equal(
                grade(q, answer, { sequence: [0, 1, 2, 3, 4, 5, 6, 7, 7] }),
                undefined,
            );
        }
        if ('cells' in q.payload) {
            assert.equal(
                grade(q, answer, { index: q.payload.cells.length }),
                undefined,
            );
        }
        if ('options' in q.payload) {
            assert.equal(grade(q, answer, { index: 4 }), undefined);
        }
        assert.equal(grade(q, answer, answer), true);
        assert.equal(grade(q, answer, { ...answer, extra: true }), undefined);
    }
});

test('꼬들 연속 추측에는 잠금이 없고 중복·형식 오류는 기회를 쓰지 않는다', () => {
    const game = new Game('KORD');
    try {
        game.phase = 'question';
        game.survival = true;
        game.current = createQuestion('kordle');
        game.current.answer = { word: '창문' };
        game.current.q.payload = { jamoCount: 6, maxAttempts: 6 };
        game.end = game.current.q.endsAt;
        const player: Game['players'][number] = {
            token: 'test',
            locked: 0,
            history: [],
            info: {
                id: 'p',
                seat: 0,
                nickname: '나',
                connected: true,
                status: 'alive',
                isHost: true,
            },
        };
        game.players.push(player);
        game.hintIndex = 2;
        assert.equal(game.view(player).you.kordle?.hint, undefined);
        game.current.q.startedAt -= 75001;
        assert.deepEqual(game.view(player).you.kordle?.hint, {
            index: 2,
            letter: 'ㅇ',
        });
        assert.equal(game.view(player).reveal, null);
        function guess(word: string) {
            let response: unknown;
            game.submit(
                player,
                { questionId: game.current!.q.id, answer: { word } },
                (reply) => {
                    response = reply;
                },
            );
            return response;
        }
        assert.deepEqual(guess('창작'), {
            ok: true,
            result: 'wrong',
            lockedUntil: null,
            feedback: {
                guess: '창작',
                jamo: ['ㅊ', 'ㅏ', 'ㅇ', 'ㅈ', 'ㅏ', 'ㄱ'],
                marks: [
                    'correct',
                    'correct',
                    'correct',
                    'absent',
                    'absent',
                    'absent',
                ],
                attemptsLeft: 5,
            },
        });
        guess('창작');
        guess('바다');
        assert.equal(player.history.length, 1);
        for (const word of ['바나나', '장갑', '토마토', '연필', '고구마']) {
            assert.equal(game.view(player).you.canAnswer, true);
            guess(word);
            assert.equal(game.view(player).you.lockedUntil, null);
        }
        assert.equal(player.history.length, 6);
        assert.equal(game.view(player).you.canAnswer, false);
        assert.equal(game.phase, 'result');
        assert.match(JSON.stringify(guess('창문')), /QUESTION_CLOSED/);
    } finally {
        game.destroy();
    }
});

test('세 장의 합은 합이 같은 다른 조합도 인정하고 중복과 없는 카드를 거절한다', () => {
    const { q } = createQuestion('math');
    q.payload = { cards: [1, 2, 3, 4, 5, 6, 7, 8, 9], target: 12 };
    const answer = { chosen: [1, 2, 9] };
    assert.equal(grade(q, answer, { chosen: [3, 4, 5] }), true);
    assert.equal(grade(q, answer, { chosen: [1, 4, 5] }), false);
    for (const chosen of [
        [4, 4, 4],
        [1, 11],
        [0, 5, 7],
        [1, '2', 9],
    ]) {
        assert.equal(grade(q, answer, { chosen }), undefined);
    }
});

test('끝자리 승부는 최고 곱, 동점 선착순, 미완료와 0점을 구분한다', () => {
    for (const [other, expected] of [
        [[119, 139], 1],
        [[129, 137], 0],
        [[120, 130], 0],
        [[129], 0],
    ] as const) {
        const g = new Game('TIME');
        try {
            g.phase = 'question';
            g.current = createQuestion('stopwatch');
            const q = g.current.q;
            assert.equal(q.endsAt - q.startedAt, 15000);
            const players: Game['players'] = Array.from(
                { length: 2 },
                (_, i) => ({
                    info: {
                        id: String(i),
                        nickname: '참가자' + i,
                        isHost: i === 0,
                        connected: true,
                        seat: i,
                        status: 'alive',
                    },
                    locked: 0,
                    history: [],
                    token: String(i),
                }),
            );
            g.players = players;
            g.survival = true;
            g.watch.set(players[0], { times: [127, 239], since: 0 });
            g.watch.set(players[1], { times: [...other], since: 0 });
            g.finishOrder = players;
            g.finishWatch();
            assert.deepEqual(g.outcome, {
                kind: 'living',
                winnerId: String(expected),
            });
            assert.deepEqual(g.view(players[0]).watchResults, []);
            g.result();
            const ranking = g.view(players[0]).watchResults;
            assert.equal(ranking.length, other.length === 2 ? 2 : 1);
            assert.equal(ranking[0].name, '참가자' + expected);
            assert.deepEqual(
                ranking[0].digits,
                expected === 1 ? [9, 9] : [7, 9],
            );
            assert.deepEqual(g.current.answer, {
                best: expected === 1 ? 81 : 63,
            });
        } finally {
            g.destroy();
        }
    }
});

test('자기 자신을 선택할 수 있고, 확정하지 않으면 아무도 탈락하지 않는다', () => {
    const limits: number[] = [];
    const game = new Game('SELF', (limit) => {
        limits.push(limit);
        return limit - 1;
    });
    try {
        game.survival = true;
        game.players = [0, 1, 2].map((seat) => ({
            info: {
                id: String(seat),
                seat,
                nickname: String(seat),
                connected: true,
                isHost: !seat,
                status: 'alive',
            },
            locked: 0,
            token: String(seat),
            history: [],
        }));
        const self = game.players[0];
        game.close(self);
        game.result();
        assert.equal(game.living.length, 3);
        assert.equal(game.chancesLeft, 6);
        for (let left = 5; left >= 1; left--) {
            game.close(self);
            game.confirm(self, { round: 0, targetId: self.info.id }, (r) =>
                assert.deepEqual(r, { ok: true }),
            );
            assert.equal(game.view(self).spared, self.info.nickname);
            assert.equal(game.living.length, 3);
            assert.equal(game.chancesLeft, left);
        }
        game.close(self);
        game.confirm(self, { round: 0, targetId: self.info.id }, (r) =>
            assert.deepEqual(r, { ok: true }),
        );
        assert.deepEqual(limits, [6, 5, 4, 3, 2, 1]);
        assert.equal(game.chancesLeft, 6);
        assert.equal(self.info.status, 'soul');
        assert.equal(game.living.length, 2);
    } finally {
        game.destroy();
    }
});

test('소수결 무승부와 10초 경계 기록을 판정한다', () => {
    assert.equal(resolveChoices([1, 1, 2], true), 2);
    assert.equal(resolveChoices([1, 2], true), undefined);
    assert.equal(resolveChoices([2, 2], true), undefined);
    assert.equal(resolveChoices([9999, 10001, 10000], false), 10000);
    assert.equal(resolveChoices([], false), undefined);
});
test('카드와 그림자는 공개 전 제출을 받지 않고 공개 후 위치를 검증한다', () => {
    for (const type of ['shadow', 'shuffle'] as const) {
        const { q, answer } = createQuestion(type);
        assert('faces' in q.payload);
        assert.equal(grade(q, answer, answer), undefined);
        q.payload.until = 0;
        assert.equal(grade(q, answer, answer), true);
        assert.equal(
            grade(q, answer, { index: q.payload.faces.length }),
            undefined,
        );
        if (type === 'shuffle') {
            const cards = [...q.payload.faces];
            assert.equal(cards.length, 5);
            assert.equal(q.payload.swaps.length, 8);
            for (const [a, b] of q.payload.swaps) {
                [cards[a], cards[b]] = [cards[b], cards[a]];
            }
            assert.deepEqual(answer, {
                sequence: [cards.indexOf('◆'), cards.indexOf('★')],
            });
            assert.equal(grade(q, answer, { sequence: [0, 0] }), undefined);
            assert.equal(
                grade(q, answer, {
                    sequence: [cards.indexOf('★'), cards.indexOf('◆')],
                }),
                false,
            );
        }
    }
});

test('비공개 선택은 한 번만 허용하고 모두 고르면 즉시 종료한다', () => {
    const game = new Game('PICK');
    try {
        game.survival = true;
        game.phase = 'question';
        game.current = createQuestion('minority');
        game.end = game.current.q.endsAt;
        game.players = [0, 1, 2].map((seat) => ({
            info: {
                id: String(seat),
                nickname: String(seat),
                seat,
                isHost: seat === 0,
                connected: true,
                status: 'alive',
            },
            history: [],
            locked: 0,
            token: String(seat),
        }));
        const pick = (seat: number, index: number) => {
            let reply: unknown;
            game.submit(
                game.players[seat],
                { questionId: game.current!.q.id, answer: { index } },
                (r) => {
                    reply = r;
                },
            );
            return reply;
        };
        assert.match(JSON.stringify(pick(0, 9)), /INVALID_ANSWER/);
        assert.deepEqual(pick(0, 1), { ok: true, result: 'recorded' });
        assert.equal(game.view(game.players[0]).you.choice, 2);
        assert.equal(game.view(game.players[1]).you.choice, undefined);
        assert.equal(game.view(game.players[1]).reveal, null);
        assert.match(JSON.stringify(pick(0, 0)), /INVALID_ANSWER/);
        pick(1, 1);
        pick(2, 0);
        assert.equal(game.phase, 'verdict');
        assert.deepEqual(game.outcome, { kind: 'living', winnerId: '2' });
    } finally {
        game.destroy();
    }
});

test('저주를 유지하는 영혼의 선택과 기록은 승부에서 제외한다', () => {
    const g = new Game('SOUL');
    try {
        g.players = [0, 1, 2, 3].map((seat) => ({
            token: String(seat),
            history: [],
            locked: 0,
            info: {
                id: String(seat),
                seat,
                nickname: String(seat),
                connected: true,
                isHost: seat === 0,
                status: seat === 3 ? 'soul' : 'alive',
            },
        }));
        const [host, a, b, ghost] = g.players;
        g.survival = true;
        g.curses.set(ghost, host);
        function play(seat: number, answer: object) {
            g.submit(
                g.players[seat],
                { questionId: g.current!.q.id, answer },
                (reply) =>
                    assert.deepEqual(reply, { ok: true, result: 'recorded' }),
            );
        }
        g.phase = 'question';
        g.current = createQuestion('minority');
        g.end = g.current.q.endsAt;
        for (const n of [3, 0, 1, 2]) {
            play(n, { index: n === 0 || n === 3 ? 0 : 1 });
        }
        assert.deepEqual(g.outcome, { kind: 'living', winnerId: '0' });
        clearTimeout(g.timer);
        g.phase = 'question';
        g.current = createQuestion('stopwatch');
        g.end = g.current.q.endsAt;
        play(3, { stop: 1 });
        play(3, { stop: 2 });
        assert(!g.finishOrder.includes(ghost));
        for (const player of [host, a, b]) {
            play(player.info.seat, { stop: 1 });
            play(player.info.seat, { stop: 2 });
        }
        assert.equal(g.phase, 'verdict');
        assert.equal(g.finishOrder.length, 3);
    } finally {
        g.destroy();
    }
});

test('두 명으로 시작하거나 결전에 진입해도 13종만 반복 출제한다', () => {
    const g = new Game('DUEL');
    try {
        g.players = [0, 1, 2].map((seat) => ({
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
        g.survival = true;
        assert(g.allowedQuestions().includes('timing'));
        assert(g.allowedQuestions().includes('minority'));
        g.players[2].info.connected = false;
        assert(g.allowedQuestions().includes('timing'));
        assert(!g.allowedQuestions().includes('minority'));
        g.players[2].info.connected = true;
        g.remaining = ['minority'];
        g.next();
        assert.equal(g.upcoming, 'minority');
        g.remove(g.players[2]);
        assert(g.duel);
        const expected = [
            'timing',
            'arrows',
            'safe',
            'circuit',
            'mirrors',
            'wires',
            'typing',
            'math',
            'reaction',
            'oddone',
            'memory',
            'ink',
            'stopwatch',
            'shuffle',
            'shadow',
            'race',
            'apples',
            'pairs',
            'blocks',
        ].sort();
        assert.deepEqual(g.allowedQuestions().sort(), expected);
        clearTimeout(g.timer);
        g.remaining = ['minority', 'kordle'];
        for (let n = 0; n < 3; n++) {
            const seen = new Set<string>();
            for (let i = 0; i < expected.length; i++) {
                g.next();
                clearTimeout(g.timer);
                seen.add(g.upcoming!);
            }
            assert.deepEqual([...seen].sort(), expected);
        }
    } finally {
        g.destroy();
    }
});

test('울타리는 힌트를 모두 채운 단일 고리만 인정한다', () => {
    const history = new Map();
    for (let i = 0; i < 100; i++) {
        const { q, answer } = createQuestion('fence', history);
        assert('clues' in q.payload && 'lines' in answer);
        assert.equal(q.payload.clues.length, 25);
        const hidden = q.payload.clues.filter((n) => n === null).length;
        assert(hidden >= 8 && hidden <= 12);
        assert(q.payload.clues.every((n) => n === null || (n >= 0 && n <= 3)));
        assert(uniqueFence(q.payload.clues));
        assert.equal(grade(q, answer, answer), true);
        assert.equal(grade(q, answer, { lines: answer.lines.slice(1) }), false);
        assert.equal(
            grade(q, answer, { lines: [...answer.lines, 60] }),
            undefined,
        );
        assert.equal(
            grade(q, answer, { lines: [...answer.lines, answer.lines[0]] }),
            undefined,
        );
    }
    const { q, answer } = createQuestion('fence');
    const clues = Array(25).fill(0);
    clues[0] = 4;
    clues[1] = clues[5] = 1;
    clues[24] = 4;
    clues[19] = clues[23] = 1;
    q.payload = { clues };
    assert.equal(
        grade(q, answer, { lines: [0, 5, 30, 31, 24, 29, 58, 59] }),
        false,
    );
});
test('같은 방에서 문장과 단어를 모두 쓰기 전에는 다시 출제하지 않는다', () => {
    const history = new Map();
    for (const type of ['typing', 'kordle'] as const) {
        assert(kordleWords.every(isKordleWord));
        const n = type === 'typing' ? phrases.length : kordleWords.length;
        assert(n >= (type === 'typing' ? 30 : 700));
        const answers = Array.from({ length: n * 2 }, () =>
            JSON.stringify(createQuestion(type, history).answer),
        );
        for (let i = 0; i <= n; i++) {
            assert.equal(new Set(answers.slice(i, i + n)).size, n);
        }
    }
});

for (const type of ['shuffle', 'shadow'] as const) {
    test(type + ' 오답자만 2초 동안 잠기고 같은 배치로 재도전한다', () => {
        const game = new Game('CARD');
        try {
            game.survival = true;
            game.phase = 'question';
            game.current = createQuestion(type);
            const { q, answer } = game.current;
            assert(
                'faces' in q.payload &&
                    ('sequence' in answer || 'index' in answer),
            );
            assert.equal(
                q.endsAt - q.startedAt,
                type === 'shuffle' ? 24000 : 14000,
            );
            q.payload.until = 0;
            game.end = q.endsAt;
            game.players = [0, 1, 2].map((seat) => ({
                info: {
                    id: String(seat),
                    nickname: String(seat),
                    seat,
                    isHost: seat === 0,
                    connected: true,
                    status: 'alive',
                },
                history: [],
                locked: 0,
                token: String(seat),
            }));

            const [me, other] = game.players;
            const before = Date.now();
            game.submit(
                me,
                {
                    questionId: q.id,
                    answer:
                        'index' in answer
                            ? { index: (Number(answer.index) + 1) % 8 }
                            : { sequence: [...answer.sequence].reverse() },
                },
                (r) =>
                    assert.deepEqual(r, {
                        ok: true,
                        result: 'wrong',
                        lockedUntil: me.locked,
                    }),
            );
            assert(me.locked >= before + 2000);
            assert(me.locked <= Date.now() + 2000);
            game.submit(me, { questionId: q.id, answer }, (r) =>
                assert.deepEqual(r, {
                    ok: false,
                    error: { code: 'LOCKED', message: '잠시 기다려 주세요.' },
                }),
            );
            assert.equal(game.view(other).you.lockedUntil, null);
            assert.equal(game.end, q.endsAt);
            me.locked = 0;
            game.submit(me, { questionId: q.id, answer }, (r) =>
                assert.deepEqual(r, { ok: true, result: 'correct' }),
            );
            assert.equal(game.phase, 'question');
            assert(game.view(other).you.canAnswer);
            game.finishAnswers();
            assert.equal(game.outcome?.kind, 'living');
        } finally {
            game.destroy();
        }
    });
}

test('방 채팅은 같은 방에만 전송하고 발신자 위조, 잘못된 메시지와 도배를 막는다', async (t) => {
    const http = createServer();
    const server = new Server(http);
    connect(server);
    http.listen(0, '127.0.0.1');
    await once(http, 'listening');
    const address = http.address();
    assert(address && typeof address !== 'string');
    const rooms = ['CHAT1', 'CHAT2'].map((code) => new Game(code));
    for (const room of rooms) {
        games.set(room.code, room);
    }
    const clients = ['하나', '둘', '셋'].map(() =>
        io('http://127.0.0.1:' + address.port, {
            transports: ['websocket'],
            reconnection: false,
        }),
    );
    t.after(() => {
        for (const client of clients) {
            client.close();
        }
        for (const room of rooms) {
            room.destroy();
        }
        void server.close();
    });
    const [a, b, c] = clients;
    assert.equal(
        (await a.emitWithAck('chat:send', { text: '안녕' })).error.code,
        'NOT_IN_ROOM',
    );
    for (const [i, client] of clients.entries()) {
        assert(
            (
                await client.emitWithAck('room:join', {
                    roomCode: i === 2 ? 'CHAT2' : 'CHAT1',
                    nickname: ['하나', '둘', '셋'][i],
                })
            ).ok,
        );
    }
    for (const text of ['  ', '가'.repeat(201), 1]) {
        assert.equal(
            (await a.emitWithAck('chat:send', { text })).error.code,
            'INVALID_CHAT',
        );
    }
    let leaked = false;
    c.on('chat:message', () => {
        leaked = true;
    });
    const received = new Promise<void>((resolve) =>
        b.once('chat:message', (msg) => {
            assert.equal(msg.nickname, '하나');
            assert.equal(msg.text, '안녕');
            assert.equal(msg.playerId, rooms[0].players[0].info.id);
            resolve();
        }),
    );
    const replies = await Promise.all(
        [' 안녕 ', '연속'].map((text) =>
            a.emitWithAck('chat:send', {
                text,
                nickname: '셋',
                roomCode: 'CHAT2',
            }),
        ),
    );
    assert(replies[0].ok);
    assert.equal(replies[1].error.code, 'CHAT_RATE_LIMIT');
    await received;
    await c.emitWithAck('room:profile', { ready: true });
    assert(!leaked);
});
