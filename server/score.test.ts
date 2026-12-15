import { ladderPath } from '../shared/arcade.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { Game } from './game.js';
import { createQuestion } from './questions/index.js';
for (const timeout of [true, false]) {
    test(
        '점수전 첫 정답 이후 제출 및 중복 방지 ' +
            (timeout ? '시간 종료' : '완주 순위'),
        () => {
            const g = new Game('TEST');
            setup(g, 2);
            g.phase = 'question';
            g.current = createQuestion('typing');
            g.end = g.current.q.endsAt;
            g.entrants = [...g.players];
            const data = {
                questionId: g.current.q.id,
                answer: g.current.answer,
            };
            const [a, b] = g.players;
            try {
                g.submit(a, data, (r) => assert((r as { ok: boolean }).ok));
                assert.equal(g.phase, 'question');
                assert(!g.view(a).you.canAnswer);
                assert(g.view(b).you.canAnswer);
                assert(!g.view(b).reveal);
                g.submit(a, data, (r) => assert(!(r as { ok: boolean }).ok));
                if (timeout) {
                    g.close();
                } else {
                    g.submit(b, data, (r) => assert((r as { ok: boolean }).ok));
                }
                assert.equal(g.phase, 'result');
                assert.deepEqual(
                    g.standings.map((s) => s.total),
                    [100, timeout ? 0 : 90],
                );
                clearTimeout(g.timer);
                g.scoreRounds = 1;
                g.round = 1;
                g.next();
                assert.equal(g.view(a).leaders.length, 1);
            } finally {
                clearTimeout(g.timer);
            }
        },
    );
}

function setup(g: Game, count: number) {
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
}
for (const [count, size, limit] of [
    [2, 21, 45],
    [3, 22, 40],
    [3, 22, 5],
]) {
    test('점수전 ' + count + '인 ' + limit + '판 유형 순환과 종료', () => {
        const g = new Game('MODE');
        setup(g, count);
        g.scoreRounds = limit;
        g.reverseRoll = () => false;
        const drawn = new Set();
        let last;
        for (let i = 0; i < limit; i++) {
            g.next();
            clearTimeout(g.timer);
            assert.equal(g.roundCount, limit);
            assert.equal(g.round, i + 1);
            if (i % size === 0) {
                drawn.clear();
            }
            assert(g.upcoming);
            assert.notEqual(g.upcoming, 'ladder');
            assert.notEqual(g.upcoming, last);
            assert(!drawn.has(g.upcoming));
            if (count === 2) {
                assert.notEqual(g.upcoming, 'minority');
            }
            drawn.add(g.upcoming);
            last = g.upcoming;
        }
        g.next();
        clearTimeout(g.timer);
        assert.equal(g.phase, 'gameover');
    });
}

test('질주 완주 순서, 미완주 거리와 미참여자 점수', () => {
    const g = new Game('RACE');
    setup(g, 4);
    g.current = createQuestion('race');
    g.phase = 'question';
    g.entrants = [...g.players];
    g.end = g.current.q.endsAt;
    try {
        for (const i of [1, 0, 2]) {
            for (let tap = 1; tap <= (i === 2 ? 21 : 40); tap++) {
                g.submit(
                    g.players[i],
                    {
                        questionId: g.current.q.id,
                        answer: { tap, side: tap % 2 ? 'left' : 'right' },
                    },
                    (r) => assert((r as { ok: boolean }).ok),
                );
            }
            assert.equal(g.phase, 'question');
        }

        g.finishArcade();
        assert(
            'text' in g.current.answer &&
                /^완주 [0-9]+[.][0-9]{3}초$/.test(g.current.answer.text),
        );
        assert.equal(g.view(g.players[2]).you.raceTime, undefined);
        assert.deepEqual(
            g.players.map((p) => g.points.get(p)),
            [90, 100, 80, 0],
        );
    } finally {
        clearTimeout(g.timer);
    }
});
test('사과는 16개를 넘어도 계속 수확하고 새 판에서 누적한다', () => {
    const g = new Game('APPL');
    setup(g, 2);
    g.current = createQuestion('apples');
    g.phase = 'question';
    g.entrants = [...g.players];
    g.end = g.current.q.endsAt;
    const q = g.current.q;
    assert('kind' in q.payload && q.payload.kind === 'apples');
    q.payload.fruit.fill(5);
    try {
        for (let i = 0; i < 60; i += 2) {
            g.submit(
                g.players[0],
                { questionId: q.id, answer: { rect: [i, i + 1] } },
                (r) => assert((r as { ok: boolean }).ok),
            );
        }
        assert.equal(g.phase, 'question');
        assert.equal(g.arcade.get(g.players[0])?.score, 60);
        assert.equal(g.arcade.get(g.players[0])?.orchard, 1);
        assert.notDeepEqual(
            g.view(g.players[0]).question?.payload,
            g.view(g.players[1]).question?.payload,
        );
        g.finishArcade();
        assert.deepEqual(
            g.standings.map((row) => row.points),
            [100, 0],
        );
    } finally {
        clearTimeout(g.timer);
    }
});
test('사다리 선택 중 패배 경로는 숨기고 출발점 중복을 막는다', () => {
    const g = new Game('LANE');
    setup(g, 3);
    g.current = createQuestion('ladder', undefined, ['0', '1', '2']);
    g.entrants = [...g.players];
    g.phase = 'question';
    g.end = g.current.q.endsAt;
    const q = g.view(g.players[0]).question!;
    assert('kind' in q.payload && q.payload.kind === 'ladder');
    assert.equal(q.payload.prize, -1);
    for (const i of [0, 1]) {
        g.submit(g.players[i], { questionId: q.id, answer: { lane: 2 } }, (r) =>
            assert.equal((r as { ok: boolean }).ok, i === 0),
        );
    }
    assert.equal(g.entrants[2], g.players[0]);
    const board = g.current.q.payload;
    assert('kind' in board && board.kind === 'ladder');
    board.prize = ladderPath(2, board.rungs).at(-1)!;
    g.finishArcade();
    clearTimeout(g.timer);
    assert.deepEqual(
        g.players.map((p) => g.points.get(p)),
        [0, 100, 100],
    );
    assert.deepEqual(g.current.answer, { text: '0 패배' });
});
test('감각의 10초는 조기 정지와 재입력을 제외하고 10초에 가까운 순서로 채점한다', () => {
    const g = new Game('TIME');
    setup(g, 3);
    g.current = createQuestion('timing');
    g.phase = 'question';
    g.entrants = g.players.slice();
    g.end = g.current.q.endsAt;
    const q = g.current.q;
    const submit = (i: number, elapsed: number, ok: boolean) => {
        q.startedAt = Date.now() - elapsed;
        g.submit(g.players[i], { questionId: q.id, answer: { elapsed } }, (r) =>
            assert.equal((r as { ok: boolean }).ok, ok),
        );
    };
    try {
        submit(0, 9999, true);
        submit(0, 10000, false);
        submit(1, 10250, true);
        assert.equal(g.phase, 'question');
        submit(2, 10000, true);
        assert.equal(g.phase, 'result');
        assert.deepEqual(
            g.players.map((p) => g.points.get(p)),
            [0, 90, 100],
        );
    } finally {
        clearTimeout(g.timer);
    }
});
test('서바이벌 사다리는 패배 경로 한 명만 역방향 판정을 받는다', async () => {
    const g = new Game('LOSS', (limit) => limit - 1);
    setup(g, 3);
    g.scoreMode = false;
    g.survival = true;
    g.phase = 'question';
    g.entrants = g.players.slice();
    g.current = createQuestion('ladder', undefined, ['0', '1', '2']);
    const board = g.current.q.payload;
    assert('kind' in board && board.kind === 'ladder');
    board.prize = ladderPath(1, board.rungs).at(-1)!;
    g.finishArcade();
    assert.equal(g.view(g.players[0]).phase, 'announcement');
    assert.equal(g.view(g.players[0]).announcement?.playerId, '1');
    assert.equal(g.spared, null);
    assert.equal(g.chancesLeft, 6);
    await new Promise((resolve) => setTimeout(resolve, 3100));
    clearTimeout(g.timer);
    assert.equal(g.view(g.players[0]).phase, 'result');
    assert.equal(g.spared, '1');
    assert.equal(g.chancesLeft, 5);
});

for (const seconds of [150, 12]) {
    test(
        '서바이벌 꼬들 잔여 ' +
            seconds +
            '초에서 첫 정답 후 최대 30초, 완료자는 좌석 순서로 표시',
        () => {
            const g = new Game('WAIT');
            setup(g, 3);
            g.scoreMode = false;
            g.survival = true;
            g.phase = 'question';
            g.current = createQuestion('kordle');
            const { q, answer } = g.current;
            const before = Date.now();
            const original = (g.end = q.endsAt = before + seconds * 1000);
            const solve = (i: number) =>
                g.submit(g.players[i], { questionId: q.id, answer }, (r) =>
                    assert.deepEqual(r, { ok: true, result: 'correct' }),
                );
            try {
                solve(2);
                assert(
                    g.end >= Math.min(original, before + 30000) &&
                        g.end <= Math.min(original, Date.now() + 30000),
                );
                const deadline = g.end;
                solve(0);
                assert.equal(g.end, deadline);
                const view = g.view(g.players[1]);
                assert(view.you.canAnswer);
                assert.equal(view.reveal, null);
                assert.equal(view.lastOutcome, null);
                assert.deepEqual(
                    view.you.completion?.map((x) => [x.id, x.done]),
                    [
                        ['0', true],
                        ['1', false],
                        ['2', true],
                    ],
                );
                assert.equal(g.view(g.players[2]).you.canAnswer, false);
                if (seconds === 150) {
                    solve(1);
                } else {
                    g.finishAnswers();
                }
                assert.deepEqual(g.outcome, { kind: 'living', winnerId: '2' });
            } finally {
                g.destroy();
            }
        },
    );
}
