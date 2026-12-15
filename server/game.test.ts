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
            false,
        );
        assert.equal(
            (await c.emitWithAck('room:profile', { ready: true })).ok,
            true,
        );

        assert(g.players[1].info.ready);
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
            if ('range' in q.payload) {
                g.choices.set(g.players[0], 1);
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
                (await c.emitWithAck('answer:submit', data)).error.code,
                'QUESTION_CLOSED',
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

test('생존전의 비공개 저주와 최후 생존자', { timeout: 15000 }, async (t) => {
    const http = createServer();
    const server = new Server(http);
    connect(server);
    http.listen(0, '127.0.0.1');
    await once(http, 'listening');
    const address = http.address();
    assert(address && typeof address !== 'string');
    const roomCode = 'SURV';
    const g = new Game(roomCode, () => 0);
    games.set(roomCode, g);
    const clients = [0, 1, 2, 3].map(() =>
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
    clearTimeout(g.timer);
    g.next();
    await sleep(2100);
    assert.equal(g.view(ghost).you.canAnswer, false);
    const denied = await byId.get(ghost.info.id)!.emitWithAck('answer:submit', {
        questionId: g.current!.q.id,
        answer: {},
    });
    assert.equal(denied.error.code, 'CURSE_PENDING');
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
    assert.equal(g.curses.size, 0);
    assert.equal(g.living.length, 2);
    clearTimeout(g.timer);
    g.next();
    assert(g.duel);
    await sleep(2100);
    assert.equal(g.view(ghost).you.canAnswer, false);
    assert.equal(
        (
            await byId.get(ghost.info.id)!.emitWithAck('answer:submit', {
                questionId: g.current!.q.id,
                answer: {},
            })
        ).error.code,
        'INVALID_PHASE',
    );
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
    assert.equal(g.living.length, 4);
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
            assert.equal(grade(q, answer, answer), undefined);
            q.payload.hideAt = Date.now() - 1;
            assert.equal(
                grade(q, answer, { sequence: [1, 1, 1, 1, 1] }),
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

test('세 장의 계약은 합이 같은 다른 조합도 인정하고 중복과 없는 카드를 거절한다', () => {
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

test('소수결과 눈치게임는 중복과 무승부를 구분한다', () => {
    assert.equal(resolveChoices([1, 1, 2], true), 2);
    assert.equal(resolveChoices([1, 2], true), undefined);
    assert.equal(resolveChoices([2, 2], true), undefined);
    assert.equal(resolveChoices([1, 1, 5, 3], false), 3);
    assert.equal(resolveChoices([1, 1], false), undefined);
});
test('카드와 그림자는 공개 전 제출을 받지 않고 공개 후 위치를 검증한다', () => {
    for (const type of ['shadow', 'shuffle'] as const) {
        const { q, answer } = createQuestion(type);
        assert('faces' in q.payload && 'index' in answer);
        assert.equal(grade(q, answer, answer), undefined);
        q.payload.until = 0;
        assert.equal(grade(q, answer, answer), true);
        assert.equal(
            grade(q, answer, { index: q.payload.faces.length }),
            undefined,
        );
        if (type === 'shuffle') {
            const cards = [0, 1, 2, 3];
            for (const [a, b] of q.payload.swaps) {
                [cards[a], cards[b]] = [cards[b], cards[a]];
            }
            assert.equal(cards.indexOf(0), answer.index);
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
