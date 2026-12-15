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
    const progress = Math.max(
        0,
        Math.min(
            1,
            elapsed < 5700
                ? (elapsed - 600) / 5600
                : elapsed < 6500
                  ? 5100 / 5600
                  : (elapsed - 1400) / 5600,
        ),
    );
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
                {lanes.map((_, i) => {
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
                            strokeDashoffset={1 - progress}
                            style={{
                                stroke:
                                    i === lane
                                        ? '#ffcf72'
                                        : path.at(-1) === prize &&
                                            progress === 1
                                          ? '#96dab3'
                                          : '#998578',
                                strokeWidth: i === lane ? 5 : 3,
                            }}
                        />
                    );
                })}
                <text x={x(prize)} y='309' fill='#ffcf72'>
                    당첨
                </text>
            </svg>
            <p>
                무작위 추첨 ·{' '}
                {lane !== undefined && lane >= 0
                    ? '금색 선이 내 경로예요.'
                    : '당첨 경로를 확인하세요.'}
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
                        {board.lanes.map((name, i) => (
                            <button
                                key={i}
                                disabled={
                                    picked ||
                                    board.taken?.includes(i) ||
                                    lane === -1
                                }
                                className={lane === i ? 'primary' : ''}
                                onClick={() => play({ lane: i })}
                            >
                                {i + 1}번<br />
                                {board.taken?.includes(i)
                                    ? lane === i
                                        ? '나'
                                        : name
                                    : '빈자리'}
                            </button>
                        ))}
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
    const [turn, rotate] = useState(0);
    const [value, setValue] = useState('');
    const [overhead, toggle] = useState(false);
    const stacks = heights
        .map((h, i) => {
            let x = i % 5,
                y = Math.floor(i / 5);
            for (let k = 0; k < turn; k++) {
                [x, y] = [4 - y, x];
            }
            return { x, y, h };
        })
        .sort((a, b) => a.x + a.y - b.x - b.y);
    return (
        <div className='block-game'>
            {overhead ? (
                <svg viewBox='0 0 250 250' aria-label='위에서 본 블록 배치'>
                    {stacks.map(({ x, y, h }) => (
                        <rect
                            key={5 * x + y}
                            x={x * 50}
                            y={y * 50}
                            width={49}
                            height={49}
                            fill={h ? '#f0d29b' : '#382d22'}
                        />
                    ))}
                </svg>
            ) : (
                <svg viewBox='0 0 320 295' aria-label='회전 가능한 블록 더미'>
                    {stacks.map(({ x, y }) => (
                        <path
                            key={x * 5 + y}
                            transform={
                                'translate(' +
                                (160 + 30 * (x - y)) +
                                ' ' +
                                (153 + 15 * (x + y)) +
                                ')'
                            }
                            d='M0 -15L30 0L0 15L-30 0Z'
                            fill='#382d22'
                            stroke='#927352'
                        />
                    ))}
                    {stacks.map(({ x, y, h }) =>
                        Array.from({ length: h }, (_, z) => (
                            <g
                                key={x * 25 + y * 5 + z}
                                transform={
                                    'translate(' +
                                    (160 + 30 * (x - y)) +
                                    ' ' +
                                    (153 + 15 * (x + y) - 27 * (z + 1)) +
                                    ')'
                                }
                                stroke='#332318'
                                strokeLinejoin='round'
                            >
                                <path
                                    d='M0 -15L30 0L0 15L-30 0Z'
                                    fill='#f0d29b'
                                />
                                <path
                                    d='M-30 0L0 15V42L-30 27Z'
                                    fill='#b98450'
                                />
                                <path d='M30 0L0 15V42L30 27Z' fill='#835235' />
                            </g>
                        )),
                    )}
                </svg>
            )}
            <div>
                <p>
                    빈틈 없이 바닥부터 쌓여 있어요.
                    <br />
                    돌려 보면서 가려진 블록도 세세요.
                </p>
                <div>
                    <button onClick={() => rotate((turn + 3) % 4)}>
                        ↶ 왼쪽
                    </button>{' '}
                    <button onClick={() => rotate((turn + 1) % 4)}>
                        오른쪽 ↷
                    </button>
                </div>
                <button type='button' onClick={() => toggle(!overhead)}>
                    {overhead ? '입체 보기' : '위에서 보기'}
                </button>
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
