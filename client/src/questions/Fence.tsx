import React, { useState } from 'react';
import { edges, counts, singleLoop } from '../../../shared/fence.js';

export function FenceBoard({
    clues,
    marks,
    toggle,
}: {
    clues: (number | null)[];
    marks: number[];
    toggle?: (id: number, exclude: boolean) => void;
}) {
    const active = new Set(marks.flatMap((v, i) => (v === 1 ? [i] : [])));
    const totals = counts(active);
    return (
        <div className='fence-board' aria-label='울타리 5×5'>
            {clues.map((n, i) =>
                n === null ? null : (
                    <span
                        key={i}
                        className={
                            totals[i] === n
                                ? 'met'
                                : totals[i] > n
                                  ? 'over'
                                  : ''
                        }
                        style={{
                            left: (i % 5) * 20 + 10 + '%',
                            top: Math.floor(i / 5) * 20 + 10 + '%',
                        }}
                    >
                        {n}
                    </span>
                ),
            )}
            {edges.map(({ id, start, horizontal }) => {
                const position = {
                    left: (start % 6) * 20 + (horizontal ? 10 : 0) + '%',
                    top:
                        Math.floor(start / 6) * 20 +
                        (horizontal ? 0 : 10) +
                        '%',
                };
                const cls =
                    'fence-edge ' +
                    (horizontal ? 'across' : 'down') +
                    (marks[id] === 1 ? ' drawn' : '');
                return toggle ? (
                    <button
                        type='button'
                        key={id}
                        className={cls}
                        style={position}
                        aria-pressed={marks[id] === 1}
                        aria-label={
                            Math.floor(start / 6) +
                            1 +
                            '행 ' +
                            ((start % 6) + 1) +
                            '열 ' +
                            (horizontal ? '가로' : '세로') +
                            (marks[id] === -1 ? ' 제외' : '')
                        }
                        onClick={(e) => toggle(id, e.shiftKey)}
                        onContextMenu={(e) => {
                            e.preventDefault();
                            if (!e.currentTarget.matches(':disabled')) {
                                toggle(id, true);
                            }
                        }}
                    >
                        {marks[id] === -1 ? '×' : ''}
                    </button>
                ) : (
                    <i key={id} className={cls} style={position} />
                );
            })}
            {Array.from({ length: 36 }, (_, i) => (
                <b
                    key={i}
                    style={{
                        left: (i % 6) * 20 + '%',
                        top: Math.floor(i / 6) * 20 + '%',
                    }}
                />
            ))}
        </div>
    );
}
export function Fence({
    clues,
    send,
}: {
    clues: (number | null)[];
    send: (lines: number[]) => void;
}) {
    const [steps, setSteps] = useState<number[][]>([Array(60).fill(0)]);
    const marks = steps[steps.length - 1];
    const lines = new Set(marks.flatMap((m, i) => (m === 1 ? [i] : [])));
    const totals = counts(lines);
    const visible = clues.filter((n) => n !== null).length;
    const matched = totals.filter((v, i) => v === clues[i]).length;
    const over = totals.some((v, i) => v > (clues[i] ?? 4));
    const loop = singleLoop(lines);
    function toggle(id: number, exclude: boolean) {
        const copy = marks.slice();
        copy[id] = exclude
            ? copy[id] === -1
                ? 0
                : -1
            : copy[id] === 0
              ? 1
              : copy[id] === 1
                ? -1
                : 0;
        setSteps([...steps.slice(-99), copy]);
    }
    return (
        <div className='fence-game'>
            <FenceBoard clues={clues} marks={marks} toggle={toggle} />
            <div className='fence-tools'>
                <b>숫자만큼 칸의 변에 선을 그으세요.</b>
                <p>
                    빈칸에는 선 개수 제한이 없어요. 점 사이를 누르면 선을 긋거나
                    지울 수 있어요. 선은 갈라지거나 교차할 수 없어요.
                </p>
                <p>왼쪽 클릭 · 선 → × → 지우기</p>
                <strong role='status'>
                    {matched} / {visible}칸 일치 ·{' '}
                    {over ? '선 개수 초과' : loop ? '고리 완성' : '고리 미완성'}
                </strong>
                <div>
                    <button
                        disabled={steps.length === 1}
                        onClick={() => setSteps(steps.slice(0, -1))}
                    >
                        되돌리기
                    </button>
                    <button
                        disabled={!marks.some(Boolean)}
                        onClick={() => setSteps([...steps, Array(60).fill(0)])}
                    >
                        초기화
                    </button>
                </div>
                <button
                    className='primary'
                    disabled={!loop || matched !== visible}
                    onClick={() => send([...lines])}
                >
                    울타리 제출
                </button>
            </div>
        </div>
    );
}
