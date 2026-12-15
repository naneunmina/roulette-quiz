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
    // One continuous route covers all cells. Reversing a prefix whose
    // successor touches the head keeps that invariant while varying the route.
    const route = [
        2, 3, 4, 5, 11, 10, 9, 8, 7, 1, 0, 6, 12, 13, 19, 18, 24, 30, 31, 32,
        33, 34, 35, 29, 28, 27, 21, 22, 23, 17, 16, 15, 14, 20, 26, 25,
    ];
    function splitRoute(lengths: number[]) {
        let start = 0;
        return lengths.map((n) => route.slice(start, (start += n)));
    }
    const lengths = [6, 7, 8, 6, 9];
    const fallback = splitRoute(lengths);
    for (let step = 0; step < 300; step++) {
        if (randomInt(2)) {
            route.reverse();
        }
        const adjacent = neighbor(route[0], randomInt(4), 6);
        const pivot = route.indexOf(adjacent);
        if (pivot < 2) {
            continue;
        }
        route.splice(0, pivot, ...route.slice(0, pivot).reverse());
        if (step < 40) {
            continue;
        }
        const paths = splitRoute(mix(lengths));
        if (
            paths.every((path) => {
                const first = path[0],
                    last = path.at(-1)!;
                const distance =
                    Math.abs((first % 6) - (last % 6)) +
                    Math.abs(Math.floor(first / 6) - Math.floor(last / 6));
                const directions = new Set(
                    path.slice(1).map((v, i) => v - path[i]),
                );
                return distance >= 2 && directions.size >= 3;
            })
        ) {
            return wires(mix(paths));
        }
    }
    return wires(mix(fallback));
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
