import { randomInt } from 'node:crypto';
import {
    neighbor,
    power,
    rotate,
    reversed,
    type Trial,
    type TrialInput,
} from '../../shared/trials.js';
export function mix<T>(list: T[]) {
    for (let i = list.length - 1; i > 0; i--) {
        const j = randomInt(i + 1);
        [list[i], list[j]] = [list[j], list[i]];
    }
    return list;
}
export function makeTrial(type: Trial['trial']): {
    board: Trial;
    solution?: TrialInput;
} {
    if (reversed(type)) {
        return { board: { trial: type } };
    }
    if (type === 'arrows') {
        return {
            board: {
                trial: type,
                keys: Array.from({ length: 25 }, () => randomInt(4)),
            },
        };
    }
    if (type === 'safe') {
        return {
            board: {
                trial: type,
                targets: Array.from({ length: 5 }, () => randomInt(360)),
            },
        };
    }
    if (type === 'circuit') {
        const tiles = Array<number>(25).fill(0);
        function visit(i: number) {
            for (const d of mix([0, 1, 2, 3])) {
                const j = neighbor(i, d, 5);
                if (j < 0 || tiles[j]) {
                    continue;
                }
                tiles[i] |= 1 << d;
                tiles[j] |= 1 << ((d + 2) % 4);
                visit(j);
            }
        }
        visit(12);
        const shuffled = tiles.map((t, i) => {
            if (i === 12) {
                return t;
            }
            for (let i = randomInt(4); i > 0; i--) {
                t = rotate(t);
            }
            return t;
        });
        if (power(shuffled).complete) {
            const i = shuffled.findIndex((t, i) => i !== 12 && rotate(t) !== t);
            shuffled[i] = rotate(shuffled[i]);
        }
        return {
            board: { trial: type, tiles: shuffled },
            solution: { layout: tiles },
        };
    }
    if (type === 'mirrors') {
        const [a, b, c] = mix([0, 1, 2, 3, 4, 5]);
        const [x, y] = mix([1, 2, 3, 4])
            .slice(0, 2)
            .sort((u, v) => u - v);
        const layout = Array<number>(36).fill(0);
        layout[a * 6 + x] = layout[b * 6 + x] = a < b ? 2 : 1;
        layout[b * 6 + y] = layout[c * 6 + y] = b < c ? 2 : 1;
        const free = Array.from({ length: 36 }, (_, i) => i).filter((i) => {
            const r = Math.floor(i / 6),
                k = i % 6;
            return !(
                (r === a && k <= x) ||
                (r === b && k >= x && k <= y) ||
                (r === c && k >= y) ||
                (k === x && (r - a) * (r - b) <= 0) ||
                (k === y && (r - b) * (r - c) <= 0)
            );
        });
        const walls = mix(free).slice(0, 8);
        return {
            board: {
                trial: type,
                start: a * 6,
                exit: c * 6 + 5,
                walls,
                limit: 4,
            },
            solution: { layout },
        };
    }
    // Grow disjoint paths together; endpoints alone are sent to players.
    for (let attempt = 0; attempt < 60; attempt++) {
        const taken = new Set(
            mix(Array.from({ length: 36 }, (_, i) => i)).slice(0, 5),
        );
        const paths = [...taken].map((i) => [i]);
        for (let step = 0; step < 7; step++) {
            for (const p of paths) {
                const j = mix([0, 1, 2, 3])
                    .map((d) => neighbor(p.at(-1)!, d, 6))
                    .find((v) => v >= 0 && !taken.has(v));
                if (j !== undefined) {
                    p.push(j);
                    taken.add(j);
                }
            }
        }
        if (paths.every((p) => p.length >= 3) && taken.size >= 28) {
            return wires(paths);
        }
    }
    return wires(
        [0, 1, 2, 3, 4].map((r) => [0, 1, 2, 3, 4, 5].map((c) => 6 * r + c)),
    );
    function wires(paths: number[][]): { board: Trial; solution: TrialInput } {
        return {
            board: {
                trial: 'wires',
                ends: paths.map((p) => [p[0], p.at(-1)!]),
            },
            solution: { paths },
        };
    }
}
