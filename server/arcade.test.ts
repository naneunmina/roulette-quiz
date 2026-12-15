import test from 'node:test';
import assert from 'node:assert/strict';
import {
    reshuffleApples,
    hasHarvest,
    arcadeBoard,
    ArcadeProgress,
    deck,
} from './questions/arcade.js';
import { rectangle, ladderPath } from '../shared/arcade.js';

test('사다리에는 하나의 패배 경로만 있다', () => {
    for (let size = 2; size <= 6; size++) {
        const board = arcadeBoard(
            'ladder',
            Array.from({ length: size }, (_, i) => String(i)),
        );
        assert(board.kind === 'ladder');
        const ends = board.lanes.map((_, i) =>
            ladderPath(i, board.rungs).at(-1),
        );
        assert.equal(new Set(ends).size, size);
        assert.equal(ends.filter((i) => i === board.prize).length, 1);
    }
});
test('질주는 누락, 중복, 순서 오류를 거절하고 40회에 완주한다', () => {
    const s = new ArcadeProgress(),
        b = arcadeBoard('race', []);
    assert.equal(s.play(b, { tap: 2 }, [], 1), 'invalid');
    for (let tap = 1; tap <= 40; tap++) {
        assert.equal(
            s.play(b, { tap, side: tap % 2 ? 'left' : 'right' }, [], tap),
            tap === 40 ? 'won' : 'progress',
        );
        assert.equal(
            s.play(b, { tap, side: tap % 2 ? 'left' : 'right' }, [], tap),
            'invalid',
        );
    }
});
test('사과는 합이 10인 직사각형에서 남은 사과만 수확한다', () => {
    const state = new ArcadeProgress();
    assert.deepEqual(rectangle(11, 0), [0, 1, 10, 11]);
    const fruit = Array(60).fill(5);
    const board = { kind: 'apples' as const, fruit };
    assert.equal(state.play(board, { rect: [0, 11] }, [], 0), 'invalid');
    assert.equal(state.play(board, { rect: [1, 0] }, [], 1), 'progress');
    assert.equal(state.play(board, { rect: [0, 1] }, [], 2), 'invalid');
    assert.equal(state.play(board, { rect: [11, 0] }, [], 3), 'progress');
    assert.equal(state.score, 4);
});
test('카드는 개인별로만 공개하고 오답 뒤 잠시 입력을 제한한다', () => {
    const b = arcadeBoard('pairs', []),
        s = new ArcadeProgress(),
        cards = deck();
    assert.equal(new Set(cards).size, 8);
    const flip = (flip: number, now: number) => s.play(b, { flip }, cards, now);
    assert.equal(flip(0, 0), 'progress');
    assert.equal(flip(0, 10), 'invalid');
    assert.equal(
        flip(
            cards.findIndex((c) => c !== cards[0]),
            50,
        ),
        'progress',
    );
    assert.equal(flip(0, 300), 'invalid');
    for (let i = 0; i < 8; i++) {
        assert.equal(flip(cards.indexOf(i), 1000 + i * 100), 'progress');
        assert.equal(
            flip(cards.lastIndexOf(i), 1050 + i * 100),
            i === 7 ? 'won' : 'progress',
        );
    }
    assert.equal(s.score, 8);
    assert.deepEqual(new ArcadeProgress().view().removed, []);
});
test('블록은 5×5 이내에 3층 이하로 쌓이고 전체 개수만 정답이다', () => {
    for (let i = 0; i < 100; i++) {
        const b = arcadeBoard('blocks', []),
            s = new ArcadeProgress();
        assert(b.kind === 'blocks');
        assert.equal(b.heights.length, 25);
        assert(b.heights.filter(Boolean).length <= 9);
        assert(b.heights.every((h) => h >= 0 && h <= 3));
        assert.equal(s.play(b, { count: 126 }, [], 1), 'invalid');
        assert.equal(s.play(b, { count: 1 }, [], 2), 'wrong');
        assert.equal(
            s.play(b, { count: b.heights.reduce((a, n) => a + n, 0) }, [], 3),
            'won',
        );
    }
});
test('막힌 사과는 빈칸과 숫자 구성을 유지하면서 합 10을 만든다', () => {
    const fruit = Array(60).fill(9);
    fruit[0] = 2;
    fruit[29] = 3;
    fruit[59] = 5;
    const removed = [1, 3, 5, 7, 11, 23];
    const before = fruit.slice();
    assert(!hasHarvest(fruit, removed));
    const next = reshuffleApples(fruit, removed);
    assert(next && hasHarvest(next, removed));
    assert.deepEqual(fruit, before);
    for (const i of removed) {
        assert.equal(next[i], fruit[i]);
    }
    assert.deepEqual(next.sort(), before.sort());
    assert.equal(reshuffleApples(Array(60).fill(9), []), undefined);
});

test('사과 새 판은 1~9로 채우고 수확 가능한 영역을 보장하되 합계는 고정하지 않는다', () => {
    let untiled = false;
    for (let i = 0; i < 100; i++) {
        const board = arcadeBoard('apples', []);
        assert(board.kind === 'apples');
        const { fruit } = board;
        assert.equal(fruit.length, 60);
        assert(fruit.every((n) => Number.isInteger(n) && n >= 1 && n <= 9));
        assert(hasHarvest(fruit, []));
        if (fruit.reduce((sum, n) => sum + n, 0) % 10 !== 0) {
            untiled = true;
        }
    }
    assert(untiled);
});
