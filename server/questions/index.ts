import { seconds, shuffleDuration } from '../../shared/protocol.js';
import { makeTrial } from './trials.js';
import { arcadeBoard } from './arcade.js';
import { kordleWords, phrases } from './bank.js';
import { generateFence, checkFence } from './fence.js';
import { randomInt, randomUUID } from 'node:crypto';
import type {
    QuestionPublic,
    QuestionReveal,
    QuestionType,
    KordleMark,
} from '../../shared/protocol.js';

import {
    normalize,
    split,
    isKordleWord,
    kordleSize,
} from '../../shared/hangul.js';
import { inks } from '../../shared/protocol.js';
export { split };
function shuffle(size: number) {
    const a = Array.from({ length: size }, (_, i) => i);
    for (let i = size - 1; i > 0; i--) {
        const j = randomInt(i + 1);
        [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
}
export function marks(word: string, jamo: string[]) {
    const left = split(word);
    const result: KordleMark[] = jamo.map((x, i) => {
        if (left[i] === x) {
            left[i] = '';
            return 'correct';
        }
        return 'absent';
    });
    jamo.forEach((x, i) => {
        const k = left.indexOf(x);
        if (result[i] !== 'correct' && k >= 0) {
            left[k] = '';
            result[i] = 'present';
        }
    });
    return result;
}
export type QuestionHistory = Map<QuestionType, string[]>;
export function createQuestion(
    type: QuestionType,
    history: QuestionHistory = new Map(),
    lanes: string[] = ['나'],
) {
    const recent = history.get(type) ?? [];
    const remember = (key: string, limit: number) => {
        history.set(
            type,
            [key, ...recent.filter((old) => old !== key)].slice(0, limit),
        );
    };
    for (let attempt = 0; ; attempt++) {
        const item = generateQuestion(
            type,
            (options) => {
                const seen = new Set(recent);
                const pool = options.filter((s) => !seen.has(s));
                const word = pool[randomInt(pool.length)];
                remember(word, options.length - 1);
                return word;
            },
            lanes,
        );
        if (
            [
                'kordle',
                'typing',
                'race',
                'pairs',
                'reaction',
                'stopwatch',
                'timing',
                'minority',
            ].includes(type)
        ) {
            return item;
        }
        const { payload } = item.q;
        const key = JSON.stringify(
            'faces' in payload
                ? [payload.faces, payload.swaps]
                : 'preview' in payload
                  ? payload.preview
                  : payload,
        );
        if (!recent.includes(key) || attempt >= 32) {
            remember(key, 16);
            return item;
        }
    }
}
function generateQuestion(
    type: QuestionType,
    drawText: (choices: string[]) => string,
    lanes: string[],
) {
    const startedAt = Date.now();
    const q: QuestionPublic = {
        id: randomUUID(),
        type,
        startedAt,
        endsAt: startedAt + seconds[type] * 1000,
        payload: {},
    };
    let answer: QuestionReveal = {};
    const pick = (a: string[]) => a[randomInt(a.length)];
    switch (type) {
        case 'arrows':
        case 'safe':
        case 'circuit':
        case 'mirrors':
        case 'wires':
        case 'bomb':
        case 'croc':
            q.payload = makeTrial(type).board;
            break;
        case 'race':
        case 'ladder':
        case 'pairs':
        case 'apples':
        case 'blocks': {
            const board = arcadeBoard(type, lanes);
            q.payload = board;
            answer = {
                text:
                    board.kind === 'blocks'
                        ? board.heights.reduce((a, b) => a + b, 0) + '개'
                        : '완료 기록 없음',
            };
            break;
        }
        case 'fence': {
            const { clues, lines } = generateFence();
            q.payload = { clues };
            answer = { lines };
            break;
        }
        case 'minority':
        case 'timing':
            q.payload = {
                range: type === 'minority' ? 2 : 1,
            };
            break;
        case 'shadow':
        case 'shuffle': {
            const shadow = type === 'shadow';
            const faces = shadow
                ? shuffle(12)
                      .slice(0, 8)
                      .map((i) => '◆★♣♠◉▲✚☾✦●☀☂'[i])
                : shuffle(5).map((i) => ['◆', '★', '·', '·', '·'][i]);
            const swaps: number[][] = [];
            if (shadow) {
                answer = { index: randomInt(8) };
            } else {
                const order = faces.slice();
                for (let step = 0; step < 8; step++) {
                    const last = swaps.at(-1);
                    const target = step % 2 ? '★' : '◆';
                    const i = order.indexOf(target);
                    const j = shuffle(5).find(
                        (k) =>
                            k !== i && !(last?.includes(i) && last.includes(k)),
                    )!;
                    swaps.push([i, j]);
                    [order[i], order[j]] = [order[j], order[i]];
                }
                answer = { sequence: [order.indexOf('◆'), order.indexOf('★')] };
            }
            q.payload = {
                faces,
                swaps,
                until: startedAt + (shadow ? 4300 : shuffleDuration),
            };
            break;
        }
        case 'stopwatch':
            answer = { best: null };
            break;
        case 'typing': {
            const text = drawText(phrases);
            q.payload = { text };
            answer = { text };
            break;
        }
        case 'math': {
            const cards = shuffle(24)
                .slice(0, 9)
                .map((n) => n + 1);
            const chosen = shuffle(9)
                .slice(0, 3)
                .map((i) => cards[i]);
            q.payload = { cards, target: chosen.reduce((a, b) => a + b, 0) };
            answer = { chosen };
            break;
        }
        case 'ink': {
            const [ink, decoy] = shuffle(4),
                options = shuffle(4);
            q.payload = { ink, label: inks[decoy], options };
            answer = { index: options.indexOf(ink) };
            break;
        }
        case 'memory': {
            const sequence = shuffle(9);
            q.payload = { preview: [...sequence], hideAt: startedAt + 3500 };
            answer = { sequence };
            break;
        }
        case 'oddone': {
            const [normal, odd] = pick([
                '◐◑',
                '◒◓',
                '◧◨',
                '◢◣',
                '◤◥',
                '△▽',
                '◇◆',
                '◩◪',
                '◀▶',
                '♜♖',
                '♟♙',
                '♞♘',
                '♠♤',
                '⬖⬗',
            ]).split('');
            const rows = randomInt(5, 7),
                cols = 6,
                index = randomInt(rows * cols);
            q.payload = {
                rows,
                cols,
                cells: Array.from({ length: rows * cols }, (_, i) =>
                    i === index ? odd : normal,
                ),
            };
            answer = { index };
            break;
        }
        case 'kordle': {
            const word = drawText(kordleWords);
            answer = { word };
            q.payload = { jamoCount: kordleSize, maxAttempts: 6 };
            break;
        }
        case 'reaction':
            q.signaled = false;
    }
    return { q, answer };
}
export function grade(
    q: QuestionPublic,
    key: QuestionReveal,
    a: unknown,
): boolean | undefined {
    if (
        !a ||
        typeof a !== 'object' ||
        Array.isArray(a) ||
        Object.keys(a).length !== (q.type === 'reaction' ? 0 : 1)
    ) {
        return;
    }
    const payload = q.payload;
    if ('clues' in payload && 'lines' in a) {
        return checkFence(payload.clues, a.lines);
    }
    if (
        'text' in key &&
        'text' in a &&
        typeof a.text === 'string' &&
        a.text.length <= 200 &&
        normalize(a.text)
    ) {
        return normalize(a.text) === key.text;
    }
    if ('cards' in payload && 'chosen' in a) {
        const numbers = a.chosen;
        if (
            !Array.isArray(numbers) ||
            numbers.length !== 3 ||
            new Set(numbers).size !== 3 ||
            !numbers.every((n) => payload.cards.includes(n))
        ) {
            return;
        }
        return numbers.reduce((sum, n) => sum + n, 0) === payload.target;
    }
    if (
        'index' in key &&
        'index' in a &&
        typeof a.index === 'number' &&
        Number.isInteger(a.index) &&
        a.index >= 0
    ) {
        if ('faces' in payload) {
            if (Date.now() < payload.until || a.index >= payload.faces.length) {
                return;
            }
            return key.index === a.index;
        }
        const size =
            'cells' in payload
                ? payload.cells.length
                : 'options' in payload
                  ? payload.options.length
                  : 0;
        if (a.index < size) {
            return key.index === a.index;
        }
    }
    if (
        'word' in key &&
        'word' in a &&
        typeof a.word === 'string' &&
        isKordleWord(a.word)
    ) {
        return a.word === key.word;
    }
    if (
        'sequence' in key &&
        'sequence' in a &&
        (('hideAt' in payload && Date.now() >= payload.hideAt) ||
            ('faces' in payload &&
                q.type === 'shuffle' &&
                Date.now() >= payload.until))
    ) {
        const seq = a.sequence;
        if (
            Array.isArray(seq) &&
            seq.length === key.sequence.length &&
            new Set(seq).size === seq.length &&
            seq.every(
                (n) =>
                    Number.isInteger(n) &&
                    n >= 0 &&
                    n < (q.type === 'shuffle' ? 5 : 9),
            )
        ) {
            return key.sequence.every((n, i) => n === seq[i]);
        }
    }
    if (q.type === 'reaction') {
        return !!q.signaled;
    }
}
