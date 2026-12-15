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
            return { kind, size: 16 };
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
            // Keep a clear diagonal sightline for every column in at least one rotation.
            for (let i = 0; i < 25; i++) {
                if (!heights[i]) {
                    continue;
                }
                const rays = [
                    [-1, -1],
                    [-1, 1],
                    [1, -1],
                    [1, 1],
                ].map(([dx, dy]) => {
                    const ray: number[] = [];
                    for (
                        let x = (i % 5) + dx, y = Math.floor(i / 5) + dy;
                        x >= 0 && x < 5 && y >= 0 && y < 5;
                        x += dx, y += dy
                    ) {
                        if (heights[y * 5 + x]) {
                            ray.push(y * 5 + x);
                        }
                    }
                    return ray;
                });
                if (rays.every((ray) => ray.length)) {
                    for (const j of rays.find((ray) => !ray.includes(12))!) {
                        heights[j] = 0;
                    }
                }
            }
            return { kind, heights };
        }
        case 'apples': {
            // Tile the board with shuffled horizontal, vertical and square groups.
            const fruit = Array<number>(60).fill(0);
            function fill(ids: number[]) {
                let remaining = 10;
                const cuts = new Set<number>();
                while (cuts.size < ids.length - 1) {
                    cuts.add(randomInt(1, 10));
                }
                const bounds = [...cuts].sort((a, b) => b - a).concat(0);
                ids.forEach((id, i) => {
                    fruit[id] = remaining - bounds[i];
                    remaining = bounds[i];
                });
            }
            for (let y = 0; y < 6; y += 2) {
                let x = 0;
                while (x < 10) {
                    const i = y * 10 + x;
                    const mode = randomInt(4);
                    if (mode === 3 && 10 - x >= 5) {
                        fill([i, i + 1, i + 2]);
                        fill([i + 10, i + 11, i + 12]);
                        x += 3;
                    } else if (mode === 0 || x === 9) {
                        fill([i, i + 10]);
                        x++;
                    } else {
                        if (mode === 1) {
                            fill([i, i + 1, i + 10, i + 11]);
                        } else {
                            fill([i, i + 1]);
                            fill([i + 10, i + 11]);
                        }
                        x += 2;
                    }
                }
            }
            return { kind, fruit };
        }
    }
}
export function deck() {
    const cards = Array.from({ length: 16 }, (_, i) => i % 8);
    for (let i = cards.length - 1; i > 0; i--) {
        const j = randomInt(i + 1);
        [cards[i], cards[j]] = [cards[j], cards[i]];
    }
    return cards;
}
export function hasHarvest(fruit: number[], removed: number[]) {
    const cells = fruit.slice();
    for (const i of removed) {
        cells[i] = 0;
    }
    for (let top = 0; top < 6; top++) {
        const sums = Array(10).fill(0);
        for (let bottom = top; bottom < 6; bottom++) {
            let left = 0,
                total = 0;
            for (let x = 0; x < 10; x++) {
                sums[x] += cells[bottom * 10 + x];
                total += sums[x];
                while (total > 10) {
                    total -= sums[left++];
                }
                if (total === 10) {
                    return true;
                }
            }
        }
    }
    return false;
}
// Match a subset summing to ten to a rectangle with exactly that many occupied cells.
export function reshuffleApples(fruit: number[], removed: number[]) {
    const empty = new Set(removed);
    const slots = fruit.map((_, i) => i).filter((i) => !empty.has(i));
    const values = slots.map((i) => fruit[i]);
    for (let i = values.length - 1; i > 0; i--) {
        const j = randomInt(i + 1);
        [values[i], values[j]] = [values[j], values[i]];
    }
    const sums = Array.from({ length: 11 }, () => new Map<number, number[]>());
    sums[0].set(0, []);
    for (const n of values) {
        for (let total = 10; total >= n; total--) {
            for (const [size, group] of sums[total - n]) {
                sums[total].set(size + 1, [...group, n]);
            }
        }
    }
    if (!sums[10].size) {
        return;
    }
    const choices: number[][] = [];
    for (let a = 0; a < 60; a++) {
        for (let b = a; b < 60; b++) {
            if (b % 10 < a % 10) {
                continue;
            }
            const ids = rectangle(a, b).filter((i) => !empty.has(i));
            if (sums[10].has(ids.length)) {
                choices.push(ids);
            }
        }
    }
    if (!choices.length) {
        return;
    }
    const target = choices[randomInt(choices.length)];
    const group = sums[10].get(target.length)!;
    const next = fruit.slice();
    target.forEach((id, i) => {
        next[id] = group[i];
        values.splice(values.indexOf(group[i]), 1);
    });
    for (const id of slots) {
        if (!target.includes(id)) {
            next[id] = values.pop()!;
        }
    }
    return next;
}
export class ArcadeProgress {
    personalBoard?: Extract<ArcadeBoard, { kind: 'apples' }>;
    shuffleUntil = 0;

    orchard = 0;

    score = 0;
    reached = 0;
    removed: number[] = [];
    open: [number, number][] = [];
    until = 0;
    view(): ArcadeView {
        return {
            shuffleUntil: this.shuffleUntil,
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
            Object.keys(input).length !== (board.kind === 'race' ? 2 : 1)
        ) {
            return 'invalid';
        }
        switch (board.kind) {
            case 'race': {
                if (
                    !('tap' in input) ||
                    input.tap !== this.score + 1 ||
                    !('side' in input) ||
                    input.side !== (this.score % 2 ? 'right' : 'left') ||
                    this.score >= board.goal
                ) {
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
                        (v) =>
                            !Number.isInteger(v) ||
                            v < 0 ||
                            v >= board.fruit.length,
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
                this.score += ids.length;
                this.reached = now;
                return 'progress';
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
