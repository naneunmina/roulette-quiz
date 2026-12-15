// 6×6 dots. Horizontal edges 0–29, vertical edges 30–59.
export const edges = Array.from({ length: 60 }, (_, id) => {
    const horizontal = id < 30;
    const start = horizontal ? id + Math.floor(id / 5) : id - 30;
    return { id, horizontal, start, end: start + (horizontal ? 1 : 6) };
});
export const cells = Array.from({ length: 25 }, (_, i) => {
    const left = 30 + i + Math.floor(i / 5);
    return [i, i + 5, left, left + 1];
});
export function counts(lines: Set<number>) {
    return cells.map((cell) => cell.filter((id) => lines.has(id)).length);
}
export function singleLoop(lines: Set<number>) {
    if (lines.size < 4) {
        return false;
    }
    const links = Array.from({ length: 36 }, () => [] as number[]);
    for (const id of lines) {
        const { start, end } = edges[id];
        links[start].push(end);
        links[end].push(start);
    }
    if (links.some((l) => l.length !== 0 && l.length !== 2)) {
        return false;
    }
    const seen = new Set<number>();
    const stack = [links.findIndex((l) => l.length > 0)];
    while (stack.length) {
        const n = stack.pop()!;
        if (!seen.has(n)) {
            seen.add(n);
            stack.push(...links[n]);
        }
    }
    return seen.size === lines.size;
}
