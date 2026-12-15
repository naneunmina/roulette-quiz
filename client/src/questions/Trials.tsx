import { useState, useEffect, useRef } from 'react';
import {
    arrows,
    safeTotal,
    type SafeHit,
    dial,
    correctLayout,
    neighbor,
    power,
    rotate,
    trace,
    type Trial,
    type TrialInput,
} from '../../../shared/trials.js';
const palette = ['#ff9078', '#83d6ec', '#ffd06a', '#b99afe', '#7ddfb2'];
const symbols = ['●', '◆', '✦', '▲', '■'];
const cells = (n: number) => Array.from({ length: n }, (_, i) => i);
export function Trials({
    board,
    hits = [],
    stage,
    play,
    now,
    start,
    blocked,
}: {
    board: Trial;
    hits?: SafeHit[];
    stage: number;
    play: (a: TrialInput) => void;
    now: number;
    start: number;
    blocked: boolean;
}) {
    const [layout, set] = useState(() =>
        board.trial === 'circuit' ? board.tiles : Array<number>(36).fill(0),
    );
    const [paths, draw] = useState<number[][]>(() =>
        Array.from({ length: 5 }, () => []),
    );
    const drag = useRef(-1);
    const pendingStage = useRef(stage);
    const [origin] = useState(
        () => performance.now() - Math.max(0, now - start),
    );
    const needle = useRef<HTMLDivElement>(null);
    const displayed = useRef(0);
    const [hover, preview] = useState<number>();
    useEffect(() => {
        if (board.trial !== 'safe' || stage >= 5) {
            return;
        }
        let frame = 0;
        function tick() {
            displayed.current = performance.now() - origin;
            if (needle.current) {
                needle.current.style.transform =
                    'rotate(' + dial(stage, displayed.current) + 'deg)';
            }
            frame = requestAnimationFrame(tick);
        }
        tick();
        return () => cancelAnimationFrame(frame);
    }, [board.trial, stage, origin]);
    const turn = 'turn' in board ? board.turn : undefined;
    const mine = turn && turn.active === turn.self;
    function key(i: number) {
        if (blocked) {
            return;
        }
        if (board.trial === 'arrows') {
            const index = pendingStage.current;
            if (index >= board.keys.length) {
                return;
            }
            pendingStage.current =
                board.keys[index] === i ? index + 1 : Math.max(0, index - 2);
            play({ step: i, index });
        } else if (board.trial === 'safe') {
            play({ step: i, index: stage, elapsed: displayed.current });
        } else if (turn && mine && turn.keys.length) {
            play({ pick: i, serial: turn.serial });
        }
    }
    useEffect(() => {
        const press = (e: KeyboardEvent) => {
            const i = [
                'ArrowUp',
                'ArrowRight',
                'ArrowDown',
                'ArrowLeft',
            ].indexOf(e.code);
            if (
                (i >= 0 && (board.trial === 'arrows' || turn?.keys.length)) ||
                (e.code === 'Space' && board.trial === 'safe')
            ) {
                e.preventDefault();
                if (!e.repeat) {
                    key(Math.max(0, i));
                }
            }
        };
        window.addEventListener('keydown', press);
        return () => window.removeEventListener('keydown', press);
    });
    const keys = (
        <div className='trial-keys'>
            {arrows.map((a, i) => (
                <button key={a} onClick={() => key(i)}>
                    {a}
                </button>
            ))}
        </div>
    );
    if (board.trial === 'arrows') {
        return (
            <>
                <div className='arrow-row'>
                    {board.keys.slice(stage).map((d, i) => (
                        <span key={i}>{arrows[d]}</span>
                    ))}
                </div>
                {keys}
                <p>{stage} / 25 · 틀리면 두 칸 뒤로</p>
            </>
        );
    }
    if (board.trial === 'safe') {
        const n = Math.min(stage, 4),
            radius = 32 - n * 3;
        const latest = hits.at(-1);
        return (
            <>
                {stage < 5 && (
                    <div
                        className='safe-wheel'
                        style={{
                            background: `conic-gradient(from ${board.targets[n] - radius}deg,#b5813d 0deg ${radius - 8}deg,#edc475 ${radius - 8}deg ${radius - 3}deg,#fffbe3 ${radius - 3}deg ${radius + 3}deg,#edc475 ${radius + 3}deg ${radius + 8}deg,#b5813d ${radius + 8}deg ${2 * radius}deg,#392d25 0deg)`,
                        }}
                    >
                        <div ref={needle} />
                        <strong>{stage + 1} / 5</strong>
                    </div>
                )}
                <div className='safe-track'>
                    {cells(5).map((i) => (
                        <span key={i}>
                            {hits[i]?.grade ?? '—'}
                            <b>
                                {hits[i]
                                    ? hits[i].points + '점'
                                    : '시도 ' + (i + 1)}
                            </b>
                        </span>
                    ))}
                </div>
                <p aria-live='polite'>
                    {latest
                        ? latest.grade +
                          ' · ' +
                          latest.error +
                          '° · +' +
                          latest.points +
                          '점'
                        : '±3° 100점 · ±8° 80점 · 금색 50점'}{' '}
                    · {safeTotal(hits).points} / 500점
                </p>
                {stage < 5 && (
                    <button className='primary' onClick={() => key(0)}>
                        멈추기 · Space
                    </button>
                )}
            </>
        );
    }
    if (turn) {
        const pick = (n: number) => play({ pick: n, serial: turn.serial });
        return (
            <section className='reverse-game'>
                <strong>
                    {mine ? '내 차례' : turn.names[turn.active] + ' 차례'}{' '}
                    {board.trial !== 'bomb' &&
                        Math.max(0, Math.ceil((turn.until - now) / 1000)) +
                            '초'}
                </strong>
                {board.trial === 'bomb' ? (
                    <>
                        <div
                            className='fuse'
                            style={{
                                animationDuration:
                                    Math.max(0.18, 1 - (now - start) / 30000) +
                                    's',
                            }}
                        >
                            ◆
                        </div>
                        {mine ? (
                            turn.keys.length ? (
                                <>
                                    <p>
                                        방향키 세 개를 입력하고 넘길 사람을
                                        선택하세요.
                                    </p>
                                    <div className='arrow-row'>
                                        {turn.keys.map((d, i) => (
                                            <span key={i}>{arrows[d]}</span>
                                        ))}
                                    </div>
                                    {keys}
                                </>
                            ) : (
                                turn.names.map((name, i) => (
                                    <button
                                        key={i}
                                        disabled={
                                            i === turn.previous ||
                                            i === turn.active
                                        }
                                        onClick={() => pick(i)}
                                    >
                                        {name}
                                    </button>
                                ))
                            )
                        ) : (
                            <p>마지막에 들고 있는 사람이 패배합니다.</p>
                        )}
                    </>
                ) : board.trial === 'croc' ? (
                    <>
                        <p>이빨 하나를 고르세요. 함정은 단 하나입니다.</p>
                        <div className='teeth'>
                            {cells(turn.size).map((i) => (
                                <button
                                    key={i}
                                    disabled={!mine || turn.used.includes(i)}
                                    onClick={() => pick(i)}
                                >
                                    {turn.used.includes(i) ? '·' : i + 1}
                                </button>
                            ))}
                        </div>
                    </>
                ) : (
                    <>
                        <div className='theft'>
                            <div className='hand-counts'>
                                {turn.names.map((n, i) => (
                                    <span
                                        key={i}
                                        className={
                                            i === turn.active ? 'active' : ''
                                        }
                                    >
                                        {i === turn.self ? '나' : n} ·{' '}
                                        {turn.counts[i]
                                            ? turn.counts[i] + '장'
                                            : '완료'}
                                    </span>
                                ))}
                            </div>
                            <h3>
                                {mine
                                    ? turn.names[turn.from] +
                                      '의 뒷면 카드 한 장을 클릭하세요'
                                    : turn.names[turn.active] +
                                      ' → ' +
                                      (turn.self === turn.from
                                          ? '내 패'
                                          : turn.names[turn.from] + '의 패') +
                                      '에서 뽑는 중'}
                            </h3>
                            <div className='draw-pile'>
                                {cells(turn.counts[turn.from]).map((i) => (
                                    <button
                                        key={i}
                                        disabled={!mine}
                                        aria-label={i + 1 + '번째 카드 뽑기'}
                                        onClick={() => pick(i)}
                                    >
                                        ✦
                                    </button>
                                ))}
                            </div>
                            {turn.self >= 0 && (
                                <>
                                    <p role='status'>
                                        {turn.lastDraw
                                            ? turn.names[turn.lastDraw.from] +
                                              '에게서 ' +
                                              (turn.lastDraw.card === -1
                                                  ? '저주 카드'
                                                  : turn.lastDraw.card +
                                                    1 +
                                                    '번') +
                                              ' 획득 · ' +
                                              (turn.lastDraw.paired
                                                  ? '짝 완성! 두 장 제거'
                                                  : '내 패에 추가')
                                            : '같은 숫자는 자동으로 사라져요. 끝까지 저주 카드를 들고 있으면 패배해요.'}
                                    </p>
                                    <div className='my-hand'>
                                        내 패{' '}
                                        {turn.hand.length
                                            ? turn.hand.map((n) => (
                                                  <b
                                                      key={n}
                                                      className={
                                                          n === -1
                                                              ? 'cursed-card'
                                                              : ''
                                                      }
                                                  >
                                                      {n === -1
                                                          ? '저주'
                                                          : n + 1}
                                                  </b>
                                              ))
                                            : ' · 모두 비웠어요'}
                                    </div>
                                </>
                            )}
                        </div>
                    </>
                )}
                {board.trial !== 'bomb' && (
                    <small>4초가 지나면 자동 선택됩니다.</small>
                )}
            </section>
        );
    }
    if (board.trial === 'circuit') {
        const network = power(layout);
        return (
            <>
                <div className='trial-grid circuit'>
                    {layout.map((mask, i) => (
                        <button
                            key={i}
                            disabled={i === 12}
                            aria-label={
                                i === 12
                                    ? '중앙 전원 고정'
                                    : i + 1 + '번 회로 회전'
                            }
                            className={network.active.has(i) ? 'lit' : ''}
                            onClick={() => {
                                const next = layout.slice();
                                next[i] = rotate(mask);
                                set(next);
                                if (power(next).complete) {
                                    play({ layout: next });
                                }
                            }}
                        >
                            <svg viewBox='0 0 40 40'>
                                {cells(4).map((d) =>
                                    mask & (1 << d) ? (
                                        <path
                                            key={d}
                                            d='M20 20V0'
                                            transform={
                                                'rotate(' + d * 90 + ' 20 20)'
                                            }
                                            stroke='currentColor'
                                            strokeWidth='4'
                                        />
                                    ) : null,
                                )}
                                <circle
                                    cx='20'
                                    cy='20'
                                    r={i === 12 ? 8 : 4}
                                    fill='currentColor'
                                />
                            </svg>
                        </button>
                    ))}
                </div>
                <p>
                    중앙 전원 고정 · 연결된 칸 {network.active.size} / 25 · 열린
                    끝이 없어야 합니다.
                </p>
            </>
        );
    }
    if (board.trial === 'mirrors') {
        const beam = trace(board, layout);
        const change = (i: number, erase: boolean) => {
            const next = layout.slice();
            next[i] = erase ? 0 : (next[i] + 1) % 3;
            if (next.filter(Boolean).length > board.limit) {
                return;
            }
            set(next);
            if (trace(board, next).complete) {
                play({ layout: next });
            }
        };
        const last = beam.path.at(-1)!;
        const points = beam.path.map((i) => [
            (i % 6) + 0.5,
            Math.floor(i / 6) + 0.5,
        ]);
        if (
            !beam.complete &&
            !board.walls.includes(last) &&
            points.length < 145
        ) {
            const a = points.at(-2) ?? [-0.5, points[0][1]],
                b = points.at(-1)!;
            let dx = b[0] - a[0],
                dy = b[1] - a[1];
            if (layout[last]) {
                const s = layout[last] === 1 ? -1 : 1;
                [dx, dy] = [dy * s, dx * s];
            }
            points.push([b[0] + dx / 2, b[1] + dy / 2]);
        }
        return (
            <>
                <div className='trial-grid mirrors'>
                    {layout.map((v, i) => (
                        <button
                            aria-label={i + 1 + '번 거울 칸'}
                            onPointerEnter={() => preview(i)}
                            onPointerLeave={() => preview(undefined)}
                            onFocus={() => preview(i)}
                            onBlur={() => preview(undefined)}
                            key={i}
                            disabled={
                                board.walls.includes(i) ||
                                i === board.start ||
                                i === board.exit
                            }
                            onContextMenu={(e) => {
                                e.preventDefault();
                                change(i, true);
                            }}
                            onClick={() => change(i, false)}
                        >
                            {i === board.start
                                ? '➜'
                                : i === board.exit
                                  ? '◎'
                                  : board.walls.includes(i)
                                    ? '▩'
                                    : v === 1
                                      ? '╱'
                                      : v === 2
                                        ? '╲'
                                        : ''}
                            {hover === i &&
                                i !== board.start &&
                                i !== board.exit &&
                                !board.walls.includes(i) && (
                                    <span className='mirror-preview'>
                                        {v === 2
                                            ? '× 회수'
                                            : v === 1
                                              ? '╲ 회전'
                                              : layout.filter(Boolean).length >=
                                                  board.limit
                                                ? '수량 초과'
                                                : '╱ 설치'}
                                    </span>
                                )}
                        </button>
                    ))}
                    <svg viewBox='0 0 6 6'>
                        <polyline
                            points={points.map((p) => p.join(',')).join(' ')}
                            fill='none'
                            stroke='#ff7354'
                            strokeWidth='.056'
                        />
                    </svg>
                </div>
                <p>
                    거울 {layout.filter(Boolean).length} / 4 · 클릭으로 설치 →
                    회전 → 회수 · 우클릭으로 바로 회수
                </p>
                <button onClick={() => set(Array(36).fill(0))}>초기화</button>
            </>
        );
    }
    if (board.trial !== 'wires') {
        return null;
    }
    function extend(i: number) {
        const k = drag.current;
        if (k < 0 || board.trial !== 'wires') {
            return;
        }
        const p = paths[k],
            j = p.at(-1)!;
        if (![0, 1, 2, 3].some((d) => neighbor(j, d, 6) === i)) {
            return;
        }
        const old = p.indexOf(i);
        if (
            old < 0 &&
            ((p.length > 1 && board.ends[k].includes(j)) ||
                paths.some((line) => line.includes(i)) ||
                board.ends.some((pair, id) => id !== k && pair.includes(i)))
        ) {
            return;
        }
        const next = paths.slice();
        next[k] = old >= 0 ? p.slice(0, old + 1) : [...p, i];
        draw(next);
        const normalized = next.map((line, id) =>
            line[0] === board.ends[id][1] ? [...line].reverse() : line,
        );
        if (correctLayout(board, { paths: normalized })) {
            drag.current = -1;
            play({ paths: normalized });
        }
    }
    return (
        <>
            <div
                className='trial-grid wires'
                onPointerLeave={() => (drag.current = -1)}
                onPointerUp={() => (drag.current = -1)}
                onPointerCancel={() => (drag.current = -1)}
            >
                {cells(36).map((i) => {
                    const k = board.ends.findIndex((pair) => pair.includes(i));
                    return (
                        <button
                            key={i}
                            style={{ color: palette[k] }}
                            onPointerDown={(e) => {
                                if (
                                    e.currentTarget.hasPointerCapture(
                                        e.pointerId,
                                    )
                                ) {
                                    e.currentTarget.releasePointerCapture(
                                        e.pointerId,
                                    );
                                }
                                drag.current = k;
                                if (k >= 0) {
                                    const next = paths.slice();
                                    next[k] = [i];
                                    draw(next);
                                }
                            }}
                            onPointerEnter={(e) => {
                                if (e.buttons === 1) {
                                    extend(i);
                                }
                            }}
                        >
                            {symbols[k]}
                        </button>
                    );
                })}
                <svg viewBox='0 0 6 6'>
                    {paths.map((line, k) => (
                        <polyline
                            key={k}
                            points={line
                                .map((i) =>
                                    [
                                        (i % 6) + 0.5,
                                        Math.floor(i / 6) + 0.5,
                                    ].join(','),
                                )
                                .join(' ')}
                            stroke={palette[k]}
                            fill='none'
                            strokeWidth='.14'
                            strokeLinejoin='round'
                            strokeLinecap='round'
                        />
                    ))}
                </svg>
            </div>
            <p>
                상하좌우로 드래그 · 같은 단자에서 다시 시작하면 해당 선만
                지워집니다.
            </p>
            <button onClick={() => draw(paths.map(() => []))}>초기화</button>
        </>
    );
}
