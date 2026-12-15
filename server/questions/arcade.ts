import { randomInt } from 'node:crypto';
import {
    rectangle,
    type ArcadeBoard,
    type ArcadeView,
} from '../../shared/arcade.js';

export function arcadeBoard(
    kind: ArcadeBoard['kind'],
    lanes: string[],
): ArcadeBoard {
    switch (kind) {
        case 'race':
            return { kind, goal: 40 };
        case 'pairs':
            return { kind, size: 12 };
        case 'ladder': {
            const names =
                lanes.length >= 2 ? lanes : [...lanes, '손님 A', '손님 B'];
            return {
                kind,
                lanes: names,
                rungs: Array.from({ length: 12 }, () =>
                    randomInt(names.length - 1),
                ),
                prize: randomInt(names.length),
            };
        }
        case 'blocks': {
            const heights = Array.from({ length: 25 }, () => 0);
            const stacks = randomInt(9, 16);
            for (let i = 0; i < stacks; i++) {
                heights[randomInt(25)] = randomInt(1, 6);
            }
            heights[12] = randomInt(2, 6);
            return { kind, heights };
        }
        case 'apples': {
            const fruit = Array.from({ length: 40 }, () => randomInt(1, 10));
            // Seed disjoint pairs so every board has a route to the target.
            for (let y = 0; y < 5; y++) {
                const x = randomInt(3);
                for (const col of [x, x + 4]) {
                    const i = y * 8 + col;
                    fruit[i + 1] = 10 - fruit[i];
                }
            }
            return { kind, fruit, goal: 16 };
        }
    }
}
export function deck() {
    const cards = Array.from({ length: 12 }, (_, i) => i % 6);
    for (let i = cards.length - 1; i > 0; i--) {
        const j = randomInt(i + 1);
        [cards[i], cards[j]] = [cards[j], cards[i]];
    }
    return cards;
}
export class ArcadeProgress {
    score = 0;
    reached = 0;
    removed: number[] = [];
    open: [number, number][] = [];
    until = 0;
    view(): ArcadeView {
        return {
            score: this.score,
            removed: this.removed,
            open: this.open,
            until: this.until,
        };
    }
    play(board: ArcadeBoard, input: unknown, cards: number[], now: number) {
        if (
            !input ||
            typeof input !== 'object' ||
            Array.isArray(input) ||
            Object.keys(input).length !== 1
        ) {
            return 'invalid';
        }
        switch (board.kind) {
            case 'race': {
                if (!('tap' in input) || input.tap !== this.score + 1) {
                    return 'invalid';
                }
                this.score++;
                this.reached = now;
                return this.score >= board.goal ? 'won' : 'progress';
            }
            case 'apples': {
                if (
                    !('rect' in input) ||
                    !Array.isArray(input.rect) ||
                    input.rect.length !== 2 ||
                    input.rect.some(
                        (v) => !Number.isInteger(v) || v < 0 || v >= 40,
                    )
                ) {
                    return 'invalid';
                }
                const ids = rectangle(input.rect[0], input.rect[1]).filter(
                    (i) => !this.removed.includes(i),
                );
                if (ids.reduce((acc, i) => acc + board.fruit[i], 0) !== 10) {
                    return 'invalid';
                }
                this.removed.push(...ids);
                this.score = this.removed.length;
                this.reached = now;
                return this.score >= board.goal ? 'won' : 'progress';
            }
            case 'pairs': {
                if (
                    !('flip' in input) ||
                    typeof input.flip !== 'number' ||
                    !Number.isInteger(input.flip) ||
                    input.flip < 0 ||
                    input.flip >= board.size ||
                    now < this.until
                ) {
                    return 'invalid';
                }
                if (this.open.length === 2) {
                    this.open = [];
                }
                const i = input.flip;
                if (
                    this.removed.includes(i) ||
                    this.open.some(([pos]) => pos === i)
                ) {
                    return 'invalid';
                }
                this.open.push([i, cards[i]]);
                if (this.open.length === 2) {
                    if (this.open[0][1] === cards[i]) {
                        this.removed.push(this.open[0][0], i);
                        this.open = [];
                        this.score++;
                        this.reached = now;
                    } else {
                        this.until = now + 750;
                    }
                }
                return this.score === board.size / 2 ? 'won' : 'progress';
            }
            case 'blocks': {
                if (
                    !('count' in input) ||
                    typeof input.count !== 'number' ||
                    !Number.isInteger(input.count) ||
                    input.count < 1 ||
                    input.count > 125
                ) {
                    return 'invalid';
                }
                return input.count === board.heights.reduce((a, b) => a + b, 0)
                    ? 'won'
                    : 'wrong';
            }
            default:
                return 'invalid';
        }
    }
}
