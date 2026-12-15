import React, { useEffect, useState } from 'react';
import { displayTime, product } from '../../../shared/stopwatch.js';
import type { YouView } from '../../../shared/protocol.js';

export function Records({ times }: { times: number[] }) {
    return (
        <div className='stops'>
            {[0, 1].map((i) => (
                <span key={i}>
                    {times[i] === undefined
                        ? '—'
                        : displayTime(times[i]).slice(0, -1)}
                    <b>{times[i] === undefined ? '?' : times[i] % 10}</b>
                </span>
            ))}
            <strong>{product(times) ?? '?'}</strong>
        </div>
    );
}
export function Stopwatch({
    watch,
    offset,
    stop,
    blocked,
}: {
    watch: NonNullable<YouView['watch']>;
    offset: number;
    stop: () => void;
    blocked: boolean;
}) {
    const [clock, tick] = useState(0);
    const done = watch.times.length === 2;
    useEffect(() => {
        if (done) {
            return;
        }
        let id = 0;
        function animate() {
            tick(
                Math.max(
                    0,
                    Math.floor((Date.now() + offset - watch.since) / 10),
                ),
            );
            id = requestAnimationFrame(animate);
        }
        animate();
        return () => cancelAnimationFrame(id);
    }, [watch.since, done, offset]);
    useEffect(() => {
        function press(e: KeyboardEvent) {
            if (
                e.code !== 'Space' ||
                e.isComposing ||
                (e.target instanceof HTMLButtonElement &&
                    !e.target.classList.contains('watch-stop'))
            ) {
                return;
            }
            e.preventDefault();
            if (!e.repeat && !blocked) {
                stop();
            }
        }
        window.addEventListener('keydown', press);
        return () => window.removeEventListener('keydown', press);
    });
    return (
        <div className='watch'>
            <p>
                두 번 멈춰서 끝자리의 곱을 가장 크게 만드세요. 동점은
                선착순입니다.
            </p>
            {done ? (
                <h3>기록 완료 · 다른 참가자를 기다리는 중</h3>
            ) : (
                <div className='clock-face'>
                    {displayTime(clock).slice(0, -1)}
                    <b>{clock % 10}</b>
                </div>
            )}
            <Records times={watch.times} />
            {!done && (
                <button className='primary watch-stop' onClick={stop}>
                    {watch.times.length ? '두 번째' : '첫 번째'} 멈추기 · Space
                </button>
            )}
            <p>첫 기록 직후 다시 시작합니다. 서버 도착 시각으로 확정됩니다.</p>
        </div>
    );
}
