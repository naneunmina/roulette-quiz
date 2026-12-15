export type ArcadeBoard =
    | { kind: 'race'; goal: number }
    | {
          kind: 'ladder';
          lanes: string[];
          taken?: number[];
          rungs: number[];
          prize: number;
      }
    | { kind: 'apples'; fruit: number[] }
    | { kind: 'pairs'; size: number }
    | { kind: 'blocks'; heights: number[] };
export type ArcadeInput =
    | { tap: number; side: 'left' | 'right' }
    | { rect: [number, number] }
    | { lane: number }
    | { flip: number }
    | { count: number };
export type ArcadeView = {
    shuffleUntil?: number;
    preview?: number[];
    score: number;
    removed: number[];
    open: [number, number][];
    until: number;
};
export function rectangle(a: number, b: number) {
    const left = Math.min(a % 10, b % 10),
        right = Math.max(a % 10, b % 10);
    const indices: number[] = [];
    for (
        let y = Math.floor(Math.min(a, b) / 10);
        y <= Math.floor(Math.max(a, b) / 10);
        y++
    ) {
        for (let x = left; x <= right; x++) {
            indices.push(y * 10 + x);
        }
    }
    return indices;
}
export function ladderPath(start: number, rungs: number[]) {
    const path = [start];
    for (const rung of rungs) {
        const x = path[path.length - 1];
        path.push(x === rung ? x + 1 : x === rung + 1 ? x - 1 : x);
    }
    return path;
}
export function isArcade(board: object): board is ArcadeBoard {
    return 'kind' in board;
}
