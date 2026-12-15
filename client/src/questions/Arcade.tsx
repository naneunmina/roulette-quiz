import React, { useEffect, useRef, useState } from 'react';
import {
    ladderPath,
    rectangle,
    type ArcadeBoard,
    type ArcadeInput,
    type ArcadeView,
} from '../../../shared/arcade.js';
type Play = (input: ArcadeInput) => void;
type Props = {
    board: ArcadeBoard;
    state?: ArcadeView;
    play: Play;
    blocked: boolean;
    now: number;
    elapsed: number;
    lane?: number;
};

function Race({
    play,
    blocked,
    score,
    goal,
}: {
    play: Play;
    blocked: boolean;
    score: number;
    goal: number;
}) {
    const seq = useRef(score);
    const [next, setNext] = useState(score % 2 ? 'right' : 'left');
    function step(side: 'left' | 'right') {
        if (
            blocked ||
            seq.current >= goal ||
            side !== (seq.current % 2 ? 'right' : 'left')
        ) {
            return;
        }
        seq.current = Math.max(seq.current, score) + 1;
        setNext(side === 'left' ? 'right' : 'left');
        play({ tap: seq.current, side });
    }
    useEffect(() => {
        function key(e: KeyboardEvent) {
            if (
                (e.code !== 'ArrowLeft' && e.code !== 'ArrowRight') ||
                e.altKey ||
                e.ctrlKey ||
                e.metaKey ||
                (e.target instanceof HTMLButtonElement &&
                    e.target.classList.contains('quiet'))
            ) {
                return;
            }
            e.preventDefault();
            if (!e.repeat) {
                step(e.code === 'ArrowLeft' ? 'left' : 'right');
            }
        }
        window.addEventListener('keydown', key);
        return () => window.removeEventListener('keydown', key);
    });
    return (
        <div className='sprint'>
            <div className='track'>
                <div style={{ left: (score / goal) * 100 + '%' }}>
                    <svg viewBox='0 0 60 70' aria-label='달리는 참가자'>
                        <circle cx='39' cy='10' r='7' fill='currentColor' />
                        <path
                            d='M34 21L21 41M31 23L18 22L7 31M34 21L42 33L55 29'
                            strokeWidth='6'
                        />
                        <path
                            d={
                                score % 2
                                    ? 'M21 41L36 48L45 64M21 41L11 52L3 43'
                                    : 'M21 41L40 39L51 49M21 41L18 54L5 64'
                            }
                            strokeWidth='7'
                        />
                    </svg>
                </div>
            </div>
            <p>
                {score} / {goal} · 왼쪽부터 번갈아 누르세요
            </p>
            {(['left', 'right'] as const).map((side) => (
                <button
                    key={side}
                    className={next === side ? 'primary' : ''}
                    onClick={() => step(side)}
                >
                    {side === 'left' ? '← 왼쪽' : '오른쪽 →'}
                </button>
            ))}
        </div>
    );
}

function Ladder({
    board,
    lane,
    elapsed,
}: {
    board: Extract<ArcadeBoard, { kind: 'ladder' }>;
    lane?: number;
    elapsed: number;
}) {
    const { lanes, rungs, prize } = board;
    const x = (i: number) => 60 + i * 120;
    const width = lanes.length * 120;
    // Start at the server's reveal position, then let the browser interpolate between ticks.
    const [offset] = useState(() => Math.max(0, elapsed));
    const finished = elapsed >= 7000;
    return (
        <div className='ladder-show'>
            <svg
                viewBox={'0 0 ' + width + ' 320'}
                aria-label='사다리 추첨 경로'
            >
                {lanes.map((name, i) => (
                    <g key={i}>
                        <text
                            x={x(i)}
                            y={20}
                            fill={i === lane ? '#ffd38c' : '#eee4da'}
                        >
                            {i === lane ? '나' : name.slice(0, 6)}
                        </text>
                        <path d={'M' + x(i) + ' 34V286'} />
                    </g>
                ))}
                {rungs.map((r, i) => (
                    <path
                        key={i}
                        d={'M' + x(r) + ' ' + (50 + i * 20) + 'h120'}
                    />
                ))}
                {lanes
                    .map((_, i) => i)
                    .sort((a, b) => Number(a === lane) - Number(b === lane))
                    .map((i) => {
                        const path = ladderPath(i, rungs);
                        const d =
                            path
                                .slice(1)
                                .reduce(
                                    (d, pos, k) =>
                                        d + 'V' + (50 + k * 20) + 'H' + x(pos),
                                    'M' + x(i) + ' 34',
                                ) + 'V286';
                        return (
                            <path
                                key={i}
                                d={d}
                                pathLength='1'
                                strokeDasharray='1'
                                className='ladder-trace'
                                style={{
                                    animationDelay: -offset + 'ms',
                                    stroke:
                                        path.at(-1) === prize && finished
                                            ? '#ff705c'
                                            : i === lane
                                              ? '#ffcf72'
                                              : '#998578',
                                    strokeWidth: i === lane ? 5 : 3,
                                }}
                            />
                        );
                    })}
                <text x={x(prize)} y='309' fill='#ff705c'>
                    패배
                </text>
            </svg>
            <p>
                무작위 추첨 ·{' '}
                {finished
                    ? '붉은 선이 패배 경로예요.'
                    : lane !== undefined && lane >= 0
                      ? '금색 선이 내 경로예요.'
                      : '패배 경로를 확인하세요.'}
            </p>
        </div>
    );
}

function Apples({
    shuffled,
    fruit,
    state,
    play,
}: {
    shuffled: boolean;
    fruit: number[];
    state?: ArcadeView;
    play: Play;
}) {
    const [drag, setDrag] = useState<[number, number]>();
    const selected = drag
        ? rectangle(...drag).filter((i) => !state?.removed.includes(i))
        : [];
    const sum = selected.reduce((total, i) => total + fruit[i], 0);
    function cell(e: React.PointerEvent<HTMLDivElement>) {
        const r = e.currentTarget.getBoundingClientRect();
        const index = (v: number, n: number) =>
            Math.max(0, Math.min(n - 1, Math.floor(v * n)));
        return (
            index((e.clientY - r.top) / r.height, 6) * 10 +
            index((e.clientX - r.left) / r.width, 10)
        );
    }
    return (
        <>
            <div
                className='orchard'
                onPointerDown={(e) => {
                    if (
                        !e.isPrimary ||
                        e.button !== 0 ||
                        e.currentTarget.closest('fieldset:disabled')
                    ) {
                        return;
                    }
                    e.currentTarget.setPointerCapture(e.pointerId);
                    setDrag([cell(e), cell(e)]);
                }}
                onPointerMove={(e) => {
                    if (drag && e.isPrimary) {
                        setDrag([drag[0], cell(e)]);
                    }
                }}
                onPointerCancel={() => setDrag(undefined)}
                onPointerUp={(e) => {
                    if (!drag || !e.isPrimary) {
                        return;
                    }
                    const rect: [number, number] = [drag[0], cell(e)];
                    if (
                        rectangle(...rect).reduce(
                            (a, i) =>
                                a + (state?.removed.includes(i) ? 0 : fruit[i]),
                            0,
                        ) === 10
                    ) {
                        play({ rect });
                    }
                    setDrag(undefined);
                }}
            >
                {fruit.map((n, i) => (
                    <span
                        key={i}
                        className={
                            state?.removed.includes(i)
                                ? 'picked'
                                : selected.includes(i)
                                  ? sum === 10
                                      ? 'ripe'
                                      : 'marked'
                                  : ''
                        }
                    >
                        <b>{n}</b>
                    </span>
                ))}
            </div>
            <p>
                선택 합계 <strong>{sum}</strong> · 수확 {state?.score ?? 0}개 ·
                빈칸은 0점 ·{' '}
                {shuffled ? '남은 사과를 다시 섞었어요' : '막히면 자동 재배열'}
            </p>
        </>
    );
}

const faces = ['♞', '☾', '✦', '♣', '♛', '♜', '☀', '♠'];
export function Arcade({
    board,
    state,
    play,
    blocked,
    elapsed,
    now,
    lane,
}: Props) {
    switch (board.kind) {
        case 'race':
            return (
                <Race
                    play={play}
                    blocked={blocked}

                    score={state?.score ?? 0}
                    goal={board.goal}
                />
            );
        case 'ladder':
            if (board.taken) {
                const picked = lane !== undefined && board.taken.includes(lane);
                return (
                    <div className='lane-pick'>
                        <p>
                            {picked
                                ? '내 출발점이 확정됐어요.'
                                : '출발점을 선택하세요. 남은 자리는 자동 배정됩니다.'}{' '}
                            · {Math.max(0, Math.ceil((4000 - elapsed) / 1000))}
                            초
                        </p>
                        <div className='lane-options'>
                            {board.lanes.map((name, i) => {
                                const taken = board.taken?.includes(i);
                                const mine = picked && lane === i;
                                return (
                                    <button
                                        key={i}
                                        disabled={
                                            picked || taken || lane === -1
                                        }
                                        aria-pressed={mine}
                                        onClick={() => play({ lane: i })}
                                    >
                                        <b>{i + 1}번</b>
                                        <span>
                                            {mine
                                                ? '✓ 내 자리'
                                                : taken
                                                  ? name
                                                  : '빈자리'}
                                        </span>
                                    </button>
                                );
                            })}
                        </div>
                    </div>
                );
            }
            return (
                <Ladder board={board} elapsed={elapsed - 4000} lane={lane} />
            );
        case 'apples':
            return (
                <Apples
                    shuffled={now < (state?.shuffleUntil ?? 0)}
                    play={play}
                    fruit={board.fruit}
                    state={state}
                />
            );
        case 'pairs':
            return (
                <>
                    <div className='pair-deck'>
                        {Array.from({ length: board.size }, (_, i) => {
                            const cleared = state?.removed.includes(i);
                            const shown = state?.preview
                                ? state.preview[i]
                                : state?.open.length === 2 && now >= state.until
                                  ? undefined
                                  : state?.open.find(([id]) => id === i)?.[1];
                            return (
                                <button
                                    key={i}
                                    aria-label={i + 1 + '번 카드'}
                                    className={
                                        cleared
                                            ? 'cleared'
                                            : shown !== undefined
                                              ? 'turned'
                                              : ''
                                    }
                                    disabled={
                                        cleared ||
                                        shown !== undefined ||
                                        now < (state?.until ?? 0)
                                    }
                                    onClick={() => play({ flip: i })}
                                >
                                    {cleared
                                        ? '✓'
                                        : shown === undefined
                                          ? '✥'
                                          : faces[shown]}
                                </button>
                            );
                        })}
                    </div>
                    <p>
                        {state?.preview
                            ? '위치를 기억하세요'
                            : '같은 문양을 두 장씩 찾으세요'}{' '}
                        · {state?.score ?? 0} / 8쌍
                    </p>
                </>
            );
        case 'blocks':
            return <Blocks heights={board.heights} play={play} />;
    }
}

function Blocks({ heights, play }: { heights: number[]; play: Play }) {
    const [value, setValue] = useState('');
    const [focus, highlight] = useState<number>();
    const cells = heights.map((h, id) => ({
        h,
        id,
        x: id % 5,
        y: Math.floor(id / 5),
    }));
    function perspective(side: 'left' | 'right') {
        // The bottom of the top view is the front. Turn the left view a quarter turn.
        const left = side === 'left';
        const stacks = cells
            .map(({ h, id, x, y }) => ({
                h,
                id,
                x: left ? y : x,
                y: left ? 4 - x : y,
            }))
            .sort((a, b) => a.x + a.y - b.x - b.y);
        const label = left ? '왼쪽에서' : '오른쪽에서';
        return (
            <figure>
                <figcaption>{label}</figcaption>
                <svg viewBox='0 0 320 246' aria-label={label + ' 본 블록'}>
                    {stacks.map(({ id, x, y }) => (
                        <path
                            key={id}
                            transform={`translate(${160 + 30 * (x - y)} ${100 + 15 * (x + y)})`}
                            d='M0 -15L30 0L0 15L-30 0Z'
                            fill={id === focus ? '#538a81' : '#382d22'}
                            stroke='#927352'
                            onPointerEnter={() => highlight(id)}
                        />
                    ))}
                    {stacks.map(({ x, y, h, id }) => (
                        <g
                            key={id}
                            onPointerEnter={() => highlight(id)}
                            opacity={
                                focus !== undefined &&
                                heights[focus] &&
                                focus !== id
                                    ? 0.3
                                    : 1
                            }
                        >
                            {Array.from({ length: h }, (_, z) => (
                                <g
                                    key={z}
                                    transform={`translate(${160 + 30 * (x - y)} ${100 + 15 * (x + y) - 27 * (z + 1)})`}
                                    stroke={
                                        id === focus ? '#d9fff5' : '#332318'
                                    }
                                    strokeLinejoin='round'
                                >
                                    <path
                                        d='M0 -15L30 0L0 15L-30 0Z'
                                        fill={
                                            id === focus ? '#a9f0df' : '#f0d29b'
                                        }
                                    />
                                    <path
                                        d='M-30 0L0 15V42L-30 27Z'
                                        fill={
                                            id === focus ? '#58ac99' : '#b98450'
                                        }
                                    />
                                    <path
                                        d='M30 0L0 15V42L30 27Z'
                                        fill={
                                            id === focus ? '#327867' : '#835235'
                                        }
                                    />
                                </g>
                            ))}
                        </g>
                    ))}
                </svg>
            </figure>
        );
    }
    return (
        <div className='block-game'>
            <div
                className='block-views'
                onPointerLeave={() => highlight(undefined)}
            >
                {perspective('left')}
                <figure>
                    <figcaption>위에서</figcaption>
                    <svg viewBox='0 0 250 250' aria-label='위에서 본 블록 배치'>
                        {cells.map(({ x, y, h, id }) => (
                            <rect
                                key={id}
                                x={x * 50}
                                y={y * 50}
                                width={49}
                                height={49}
                                rx='3'
                                stroke='#927352'
                                fill={
                                    id === focus
                                        ? '#89e2d0'
                                        : h
                                          ? '#f0d29b'
                                          : '#382d22'
                                }
                                onPointerEnter={() => highlight(id)}
                            />
                        ))}
                    </svg>
                </figure>
                {perspective('right')}
            </div>
            <div>
                <p>
                    같은 블록을 세 방향에서 본 모습이에요. 마우스를 올리면 같은
                    위치가 표시돼요.
                </p>
                <form
                    onSubmit={(e) => {
                        e.preventDefault();
                        play({ count: Number(value) });
                    }}
                >
                    <input
                        type='number'
                        min={1}
                        max={125}
                        required
                        placeholder='블록 수'
                        aria-label='블록 수'
                        value={value}
                        onChange={(e) => setValue(e.target.value)}
                    />
                    <button>제출</button>
                </form>
            </div>
        </div>
    );
}
