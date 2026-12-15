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
const kordleWords = (
    '창문 장갑 풍선 공장 방석 장식 강물 산책 공원 연필 책상 달빛 설탕 별빛 공책 한글 손목 심장 정답 전등 필통 신발 사진첩 안경 찻잔 장난 천장 학교 ' +
    '바나나 토마토 기차표 데이터 비디오 라디오 고구마 도토리 너구리 다리미 개나리 소나기 사다리 보자기 주사위 지우개 무지개 피아노 오디오 카메라 바가지 어머니 아버지 코끼리 이야기 가로수 메아리 바구니 두루미 보라색 고사리'
)
    .split(' ')
    .filter(isKordleWord);
const seconds: Record<QuestionType, number> = {
    typing: 20,
    math: 25,
    ink: 12,
    memory: 20,
    oddone: 15,
    kordle: 150,
    reaction: 10,
    minority: 12,
    timing: 8,
    shuffle: 14,
    shadow: 14,
    stopwatch: 15,
};
export function createQuestion(type: QuestionType) {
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
        case 'minority':
        case 'timing':
            q.payload = {
                range: type === 'minority' ? 2 : 8,
            };
            break;
        case 'shadow':
        case 'shuffle': {
            const shadow = type === 'shadow';
            const faces = shadow
                ? shuffle(12)
                      .slice(0, 8)
                      .map((i) => '◆★♣♠◉▲✚☾✦●☀☂'[i])
                : ['◆', '·', '·', '·'];
            const swaps: number[][] = [];
            let index = shadow ? randomInt(8) : 0;
            if (!shadow) {
                for (let i = 0; i < 5; i++) {
                    const pair = shuffle(4).slice(0, 2);
                    swaps.push(pair);
                    if (pair.includes(index)) {
                        index = pair.find((x) => x !== index)!;
                    }
                }
            }
            q.payload = {
                faces,
                swaps,
                until: startedAt + (shadow ? 4300 : 5200),
            };
            answer = { index };
            break;
        }
        case 'stopwatch':
            answer = { best: null };
            break;
        case 'typing': {
            const text = pick([
                '간장 공장 공장장은 강 공장장이고 된장 공장 공장장은 공 공장장이다',
                '내가 그린 기린 그림은 잘 그린 기린 그림이다',
                '저기 저 뜀틀이 내가 뛸 뜀틀인가 내가 안 뛸 뜀틀인가',
                '경찰청 철창살은 외철창살이냐 쌍철창살이냐',
                '저기 있는 저 말뚝이 말 맬 말뚝이냐 말 안 맬 말뚝이냐',
                '한양 양장점 옆에 한영 양장점 한영 양장점 옆에 한양 양장점',
            ]);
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
            const sequence = shuffle(9).slice(0, 5);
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
            const word = pick(kordleWords);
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
        'hideAt' in payload &&
        Date.now() >= payload.hideAt
    ) {
        const seq = a.sequence;
        if (
            Array.isArray(seq) &&
            seq.length === key.sequence.length &&
            new Set(seq).size === seq.length &&
            seq.every((n) => Number.isInteger(n) && n >= 0 && n < 9)
        ) {
            return key.sequence.every((n, i) => n === seq[i]);
        }
    }
    if (q.type === 'reaction') {
        return !!q.signaled;
    }
}
