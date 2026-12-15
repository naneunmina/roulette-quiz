import { randomInt } from 'node:crypto';
import { cells, counts, singleLoop } from '../../shared/fence.js';

// Grow a region by toggling one cell boundary at a time. Reject holes and pinches.
function growFence() {
    const used = new Set([12]);
    let lines = new Set(cells[12]);
    const target = randomInt(12, 19);
    while (used.size < target) {
        const options = cells.flatMap((cell, i) => {
            if (used.has(i) || !cell.some((id) => lines.has(id))) {
                return [];
            }
            const next = new Set(lines);
            for (const id of cell) {
                if (next.has(id)) {
                    next.delete(id);
                } else {
                    next.add(id);
                }
            }
            return singleLoop(next) ? [{ i, next }] : [];
        });
        if (!options.length) {
            break;
        }
        const { i, next } = options[randomInt(options.length)];
        used.add(i);
        lines = next;
    }
    return { clues: counts(lines), lines: [...lines] };
}
export function checkFence(clues: (number | null)[], input: unknown) {
    if (
        !Array.isArray(input) ||
        input.length > 60 ||
        input.some((id) => !Number.isInteger(id) || id < 0 || id >= 60)
    ) {
        return undefined;
    }
    const lines = new Set<number>(input);
    if (lines.size !== input.length) {
        return undefined;
    }
    return (
        singleLoop(lines) &&
        counts(lines).every(
            (count, i) => clues[i] === null || count === clues[i],
        )
    );
}

// Each 5-bit row describes which cells lie inside the loop. A clue counts
// neighbours on the opposite side, including the exterior of the board.
export function uniqueFence(clues: (number | null)[]) {
    const rows = [0, 0, 0, 0, 0, 0, 0];
    let solutions = 0;
    function visit(row: number) {
        if (row === 6) {
            const outline = new Set<number>();
            for (let i = 0; i < 25; i++) {
                if (rows[1 + Math.floor(i / 5)] & (1 << (i % 5))) {
                    for (const edge of cells[i]) {
                        if (outline.has(edge)) {
                            outline.delete(edge);
                        } else {
                            outline.add(edge);
                        }
                    }
                }
            }
            if (singleLoop(outline)) {
                solutions++;
            }
            return;
        }
        const current = rows[row];
        let next = 0,
            free = 0;
        for (let x = 0; x < 5; x++) {
            const bit = 1 << x;
            const clue = clues[(row - 1) * 5 + x];
            if (clue === null) {
                free |= bit;
                continue;
            }
            const below =
                clue -
                Number(Boolean((current ^ rows[row - 1]) & bit)) -
                Number(Boolean((current ^ (current << 1)) & bit)) -
                Number(Boolean((current ^ (current >> 1)) & bit));
            if (below !== 0 && below !== 1) {
                return;
            }
            if (Boolean(current & bit) !== Boolean(below)) {
                next |= bit;
            }
        }
        if (row === 5) {
            if (!next) {
                visit(6);
            }
            return;
        }
        for (let sub = free; ; sub = (sub - 1) & free) {
            rows[row + 1] = next | sub;
            visit(row + 1);
            if (!sub || solutions > 1) {
                break;
            }
        }
    }
    for (let first = 0; first < 32 && solutions < 2; first++) {
        rows[1] = first;
        visit(1);
    }
    return solutions === 1;
}

export function generateFence() {
    for (let attempt = 0; attempt < 12; attempt++) {
        const { clues, lines } = growFence();
        const visible: (number | null)[] = [...clues];
        const order = cells.map((_, i) => i);
        const target = randomInt(9, 13);
        let hidden = 0;
        while (order.length && hidden < target) {
            const i = order.splice(randomInt(order.length), 1)[0];
            visible[i] = null;
            if (uniqueFence(visible)) {
                hidden++;
            } else {
                visible[i] = clues[i];
            }
        }
        if (hidden >= 8) {
            return { clues: visible, lines };
        }
    }
    // Known single-loop rectangle for the unlikely case that generation runs out of tries.
    const lines = [6, 7, 8, 21, 22, 23, 37, 43, 49, 40, 46, 52];
    const clues = counts(new Set(lines)).map((n, i) =>
        i % 5 === 0 || i % 5 === 4 ? null : n,
    );
    return { clues, lines };
}
