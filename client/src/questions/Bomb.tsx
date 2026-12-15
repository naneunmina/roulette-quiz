import { useEffect, useRef, useState } from 'react';
import { arrows, type Turn, type TrialInput } from '../../../shared/trials.js';

export function Bomb({
    turn,
    play,
    blocked,
    elapsed,
}: {
    turn: Turn;
    play: (input: TrialInput) => Promise<boolean | undefined>;
    blocked: boolean;
    elapsed: number;
}) {
    const mine = turn.active === turn.self;
    const targets = turn.names
        .map((_, i) => i)
        .filter((i) => i !== turn.previous && i !== turn.active);
    const [target, select] = useState<number | undefined>(
        targets.length === 1 ? targets[0] : undefined,
    );
    const [error, warn] = useState(false);
    const [sending, send] = useState(false);
    // Socket messages arrive in order. Keep the next input ready even before a round trip.
    const pending = useRef({
        serial: turn.serial,
        keys: turn.keys,
        waiting: false,
    });
    const [, refresh] = useState(0);
    const local = pending.current;
    const current = turn.serial >= local.serial ? turn : local;
    const remaining = current.keys;
    function submit(pick: number, serial: number) {
        void play({ pick, serial }).then((ok) => {
            if (!ok) {
                pending.current = { serial: -1, keys: [], waiting: false };
                send(false);
                refresh((n) => n + 1);
            }
        });
    }
    function pass(i: number, serial: number) {
        if (pending.current.waiting) {
            return;
        }
        pending.current.waiting = true;
        send(true);
        submit(i, serial);
    }
    function choose(i: number) {
        if (
            !mine ||
            blocked ||
            !targets.includes(i) ||
            pending.current.waiting
        ) {
            return;
        }
        select(i);
        const state =
            turn.serial >= pending.current.serial ? turn : pending.current;
        if (!state.keys.length) {
            pass(i, state.serial);
        }
    }
    function press(i: number) {
        if (!mine || blocked || pending.current.waiting) {
            return;
        }
        const state =
            turn.serial >= pending.current.serial ? turn : pending.current;
        if (!state.keys.length) {
            return;
        }
        const wrong = i !== state.keys[0];
        const keys = wrong ? state.keys : state.keys.slice(1);
        pending.current = { keys, serial: state.serial + 1, waiting: wrong };
        warn(wrong);
        refresh((n) => n + 1);
        submit(i, state.serial);
        if (!keys.length && target !== undefined) {
            pass(target, state.serial + 1);
        }
    }
    useEffect(() => {
        if (!sending && turn.serial >= pending.current.serial) {
            pending.current.waiting = false;
        }
    }, [turn.serial, sending]);
    useEffect(() => {
        if (!mine || blocked) {
            return;
        }
        function handle(e: KeyboardEvent) {
            if (e.ctrlKey || e.altKey || e.metaKey || e.repeat) {
                return;
            }
            const i = [
                'ArrowUp',
                'ArrowRight',
                'ArrowDown',
                'ArrowLeft',
            ].indexOf(e.key);
            if (i >= 0) {
                e.preventDefault();
                press(i);
            } else if (/^[1-6]$/.test(e.key)) {
                choose(Number(e.key) - 1);
            }
        }
        window.addEventListener('keydown', handle);
        return () => window.removeEventListener('keydown', handle);
    });
    const holder = turn.names[turn.active];
    return (
        <section className={'bomb-panel ' + (mine ? 'mine' : '')}>
            <strong aria-live='polite'>
                <span
                    aria-hidden='true'
                    className='fuse'
                    style={{
                        animationDuration:
                            Math.max(0.35, 1 - elapsed / 30000) + 's',
                    }}
                >
                    ●
                </span>
                {mine
                    ? sending
                        ? '전달 중…'
                        : remaining.length
                          ? '내 차례 · 방향키 입력'
                          : '받을 사람을 선택하세요'
                    : holder + ' 님이 폭탄을 들고 있어요'}
            </strong>
            <div className='bomb-sequence'>
                {[0, 1, 2].map((i) => {
                    const pos = i + remaining.length - 3;
                    return (
                        <span
                            key={i}
                            className={
                                pos < 0
                                    ? 'done'
                                    : pos === 0 && mine
                                      ? 'next'
                                      : ''
                            }
                        >
                            {pos < 0
                                ? '✓'
                                : mine
                                  ? arrows[remaining[pos]]
                                  : '·'}
                        </span>
                    );
                })}
            </div>
            {mine && (
                <div className='trial-keys bomb-pad'>
                    {arrows.map((a, i) => (
                        <button
                            key={a}
                            disabled={sending || !remaining.length}
                            onClick={() => press(i)}
                        >
                            {a}
                        </button>
                    ))}
                </div>
            )}
            <p role='status'>
                {!mine
                    ? remaining.length
                        ? '상대가 방향키를 입력 중이에요.'
                        : '상대가 넘길 사람을 고르고 있어요.'
                    : error
                      ? '오입력 · 새 화살표를 왼쪽부터 누르세요'
                      : target !== undefined
                        ? '입력 완료 시 ' +
                          turn.names[target] +
                          ' 님에게 자동 전달'
                        : remaining.length
                          ? '번호 키나 클릭으로 받을 사람을 미리 고를 수 있어요'
                          : '아래 이름을 클릭하거나 번호 키를 누르세요'}
            </p>
            <div className='bomb-roster'>
                {turn.names.map((name, i) => {
                    const eligible = targets.includes(i);
                    const selected = mine && target === i;
                    const active = i === turn.active;
                    return (
                        <button
                            key={i}
                            disabled={!mine || !eligible || sending || blocked}
                            aria-pressed={selected}
                            className={active ? 'holder' : ''}
                            onClick={() => choose(i)}
                        >
                            {mine && eligible && <kbd>{i + 1}</kbd>}
                            {i === turn.self ? '나' : name}
                            <small>
                                {active
                                    ? '폭탄 보유'
                                    : i === turn.previous
                                      ? '직전 전달자'
                                      : selected
                                        ? '✓ 전달 예정'
                                        : mine
                                          ? remaining.length
                                              ? '미리 선택'
                                              : '즉시 전달'
                                          : '대기'}
                            </small>
                        </button>
                    );
                })}
            </div>
        </section>
    );
}
