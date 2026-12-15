import React, { useEffect, useState } from 'react';
import type { MathPayload, MathAnswer } from '../../../shared/protocol.js';

export function Contract({
    cards,
    target,
    send,
    blocked,
}: MathPayload & {
    send: (answer: MathAnswer) => Promise<void>;
    blocked: boolean;
}) {
    const [chosen, select] = useState<number[]>([]);
    const total = chosen.reduce((a, b) => a + b, 0);
    const gap = target - total;
    function toggle(n: number) {
        if (blocked) {
            return;
        }
        select((old) =>
            old.includes(n)
                ? old.filter((v) => v !== n)
                : old.length < 3
                  ? [...old, n]
                  : [old[1], old[2], n],
        );
    }
    function confirm() {
        if (!blocked && chosen.length === 3 && gap === 0) {
            void send({ chosen });
        }
    }
    useEffect(() => {
        function press(e: KeyboardEvent) {
            if (
                e.repeat ||
                e.isComposing ||
                e.ctrlKey ||
                e.metaKey ||
                e.altKey ||
                blocked
            ) {
                return;
            }
            if (/^[1-9]$/.test(e.key)) {
                toggle(cards[Number(e.key) - 1]);
            } else if (e.key === 'Backspace') {
                e.preventDefault();
                select(chosen.slice(0, -1));
            } else if (
                e.key === 'Enter' &&
                !(e.target instanceof HTMLButtonElement)
            ) {
                e.preventDefault();
                confirm();
            }
        }
        window.addEventListener('keydown', press);
        return () => window.removeEventListener('keydown', press);
    });
    return (
        <>
            <div className='contract'>
                <div className='hand'>
                    {cards.map((n, i) => (
                        <button
                            type='button'
                            key={n}
                            aria-label={n + ' 카드'}
                            aria-pressed={chosen.includes(n)}
                            onClick={(e) => {
                                toggle(n);
                                e.currentTarget.blur();
                            }}
                        >
                            <small>{i + 1}</small>
                            {n}
                            <span>◆</span>
                        </button>
                    ))}
                </div>
                <div className='contract-total'>
                    <small>목표 합</small>
                    <b>{target}</b>
                    <div>
                        {[0, 1, 2].map((i) => chosen[i] ?? '＿').join(' + ')}
                    </div>
                    <p aria-live='polite'>
                        {chosen.length === 3 && !gap
                            ? '계약 성립'
                            : '현재 합 ' +
                              total +
                              ' · ' +
                              Math.abs(gap) +
                              (gap < 0 ? ' 초과' : ' 부족')}
                    </p>
                    <button
                        className='primary'
                        disabled={chosen.length !== 3 || gap !== 0}
                        onClick={confirm}
                    >
                        계약 확정 ↵
                    </button>
                </div>
            </div>
            <p>
                클릭 또는 숫자키 1~9 · 다시 선택하면 취소 · 네 번째 카드는 첫
                장과 교체
            </p>
        </>
    );
}
