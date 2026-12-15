export const reverseNames = {
    bomb: '폭탄 돌리기',
    croc: '악어게임',
};
export type Reverse = keyof typeof reverseNames;
export const reverseTypes = Object.keys(reverseNames) as Reverse[];
export const reverseRounds = [...reverseTypes, 'ladder'] as const;
export type ReverseRound = (typeof reverseRounds)[number];
export function reversed(t: unknown): t is ReverseRound {
    return t === 'ladder' || reverseTypes.includes(t as Reverse);
}
export type Trial =
    | { trial: 'arrows'; keys: number[] }
    | { trial: 'safe'; targets: number[] }
    | { trial: 'circuit'; tiles: number[] }
    | {
          trial: 'mirrors';
          start: number;
          exit: number;
          walls: number[];
          limit: number;
      }
    | { trial: 'wires'; ends: number[][] }
    | { trial: Reverse; turn?: Turn };
export type Turn = {
    names: string[];
    self: number;
    active: number;
    serial: number;
    until: number;
    previous: number;
    keys: number[];
    used: number[];
    size: number;
};
export type TrialInput =
    | { step: number; index: number; elapsed?: number }
    | { layout: number[] }
    | { paths: number[][] }
    | { pick: number; serial: number };
export const arrows = ['↑', '→', '↓', '←'];
export function neighbor(i: number, d: number, n: number) {
    const j = i + [-n, 1, n, -1][d];
    return j >= 0 && j < n * n && Math.abs((i % n) - (j % n)) <= 1 ? j : -1;
}
export function rotate(mask: number) {
    return ((mask << 1) & 15) | (mask >> 3);
}
export function power(tiles: number[]) {
    const active = new Set([12]);
    let closed = true;
    for (const i of active) {
        for (let d = 0; d < 4; d++) {
            if (!(tiles[i] & (1 << d))) {
                continue;
            }
            const j = neighbor(i, d, 5);
            if (j < 0 || !(tiles[j] & (1 << ((d + 2) % 4)))) {
                closed = false;
            } else {
                active.add(j);
            }
        }
    }
    return { active, complete: closed && active.size === 25 };
}
export function trace(
    board: Extract<Trial, { trial: 'mirrors' }>,
    layout: number[],
) {
    let i = board.start,
        d = 1;
    const path: number[] = [],
        seen = new Set<number>();
    while (i >= 0 && !seen.has(i * 4 + d)) {
        seen.add(i * 4 + d);
        path.push(i);
        if (board.walls.includes(i)) {
            break;
        }
        if (layout[i]) {
            d = d ^ (layout[i] === 1 ? 1 : 3);
        }
        if (i === board.exit) {
            return { path, complete: true };
        }
        i = neighbor(i, d, 6);
    }
    return { path, complete: false };
}
export function dial(stage: number, elapsed: number) {
    const degrees = elapsed * (0.135 + stage * 0.028);
    return (stage % 2 ? 360 - (degrees % 360) : degrees) % 360;
}
export function correctLayout(board: Trial, input: TrialInput) {
    if (board.trial === 'wires') {
        if (
            !('paths' in input) ||
            !Array.isArray(input.paths) ||
            input.paths.length !== board.ends.length
        ) {
            return false;
        }
        const seen = new Set<number>();
        const connected = board.ends.every(([a, b], k) => {
            const p = input.paths[k];
            return (
                Array.isArray(p) &&
                p.length <= 36 &&
                p[0] === a &&
                p.at(-1) === b &&
                p.every((x, i) => {
                    if (
                        !Number.isInteger(x) ||
                        x < 0 ||
                        x >= 36 ||
                        seen.has(x) ||
                        (i &&
                            ![0, 1, 2, 3].some(
                                (d) => neighbor(p[i - 1], d, 6) === x,
                            ))
                    ) {
                        return false;
                    }
                    seen.add(x);
                    return true;
                })
            );
        });
        return connected && seen.size === 36;
    }
    if (
        !('layout' in input) ||
        !Array.isArray(input.layout) ||
        !input.layout.every(Number.isInteger)
    ) {
        return false;
    }
    const a = input.layout;
    if (board.trial === 'mirrors') {
        return (
            a.length === 36 &&
            a.every(
                (v, i) =>
                    v === 0 ||
                    ((v === 1 || v === 2) &&
                        !board.walls.includes(i) &&
                        i !== board.start &&
                        i !== board.exit),
            ) &&
            a.filter(Boolean).length <= board.limit &&
            trace(board, a).complete
        );
    }
    if (board.trial === 'circuit') {
        return (
            a.length === 25 &&
            a[12] === board.tiles[12] &&
            board.tiles.every((t, i) =>
                [
                    t,
                    rotate(t),
                    rotate(rotate(t)),
                    rotate(rotate(rotate(t))),
                ].includes(a[i]),
            ) &&
            power(a).complete
        );
    }
    return false;
}

export function safeHit(stage: number, angle: number, target: number) {
    const error =
        Math.round(Math.abs(((angle - target + 540) % 360) - 180) * 100) / 100;
    const points =
        error <= 3 ? 100 : error <= 8 ? 80 : error <= 32 - stage * 3 ? 50 : 0;
    const grade =
        points === 100
            ? 'PERFECT'
            : points === 80
              ? 'GREAT'
              : points === 50
                ? 'GOOD'
                : 'MISS';
    return { error, points, grade };
}
export type SafeHit = ReturnType<typeof safeHit>;
export function safeTotal(hits: SafeHit[]) {
    return {
        points: hits.reduce((n, h) => n + h.points, 0),
        error:
            Math.round(
                (hits.reduce((n, h) => n + h.error, 0) +
                    (5 - hits.length) * 180) *
                    100,
            ) / 100,
    };
}
