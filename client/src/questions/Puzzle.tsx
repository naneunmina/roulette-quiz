import { guide, brief, playTip } from './guide.js';
import { Trials } from './Trials.js';
import { reversed, type Trial } from '../../../shared/trials.js';
import { Arcade } from './Arcade.js';
import { isArcade } from '../../../shared/arcade.js';
import { Fence } from './Fence.js';
import { Stopwatch } from './Stopwatch.js';
import { Contract } from './Contract.js';
import { Kordle } from './Kordle.js';
import React, { useEffect, useRef, useState } from 'react';
import {
    inks,
    pigments,
    questionNames,
    type Match,
    type AnswerPayload,
} from '../../../shared/protocol.js';
import { normalize, split } from '../../../shared/hangul.js';

export function Puzzle({
    room,
    now,
    submit,
    skip,
}: {
    room: Match;
    now: number;
    submit: (answer: AnswerPayload) => Promise<boolean | undefined>;
    skip: () => void;
}) {
    const watchOffset = useRef(room.serverNow - Date.now());
    const q = room.question!,
        a = q.payload;
    const { canAnswer, lockedUntil, kordle, curseActive } = room.you;
    const [value, set] = useState('');
    const [hint, warn] = useState('');

    const [sending, pending] = useState(false);
    const [sequence, choose] = useState<number[]>([]);
    const [misses, miss] = useState<number[]>([]);
    const input = useRef<HTMLInputElement>(null);
    const composing = useRef(false);
    const inFlight = useRef(false);
    const remaining = Math.max(0, q.endsAt - now);
    const wait = Math.max(0, Math.ceil(((lockedUntil ?? 0) - now) / 1000));
    const covered = q.type === 'shadow' && 'faces' in a && !a.faces[0];
    const preview =
        covered ||
        ('hideAt' in a && now < a.hideAt) ||
        ('faces' in a && now < a.until);
    const positions = [0, 1, 2, 3, 4];
    if ('faces' in a) {
        for (const [i, j] of a.swaps.slice(
            0,
            Math.max(0, Math.floor((now - q.startedAt - 1000) / 620)),
        )) {
            [positions[i], positions[j]] = [positions[j], positions[i]];
        }
    }
    const blocked = !canAnswer || !!wait || !remaining || preview || sending;
    const word = normalize(value);
    const jamo = kordle
        ? [...word.slice(0, 3)].flatMap((c) =>
              /[가-힣]/.test(c) ? split(c) : /[ㄱ-ㅎㅏ-ㅣ]/.test(c) ? [c] : [],
          )
        : [];
    useEffect(() => {
        if (
            !blocked &&
            input.current &&
            !document.activeElement?.closest('.room-chat')
        ) {
            input.current.focus({ preventScroll: true });
            input.current.select();
        }
    }, [blocked]);
    async function send(answer: AnswerPayload) {
        if (blocked || inFlight.current) {
            return;
        }
        inFlight.current = true;
        // Keep the deck visually stable while the duplicate-click guard is active.
        if (q.type !== 'pairs') {
            pending(true);
        }
        warn('');
        try {
            const accepted = await submit(answer);
            if (accepted) {
                if (q.type === 'kordle') {
                    set('');
                }
                if ('index' in answer) {
                    miss((old) => [...old, answer.index]);
                }
                choose([]);
            }
        } finally {
            inFlight.current = false;
            pending(false);
        }
    }
    useEffect(() => {
        if (q.type !== 'reaction') {
            return;
        }
        const press = (e: KeyboardEvent) => {
            if (
                e.code === 'Space' &&
                !e.repeat &&
                !e.isComposing &&
                !(e.target instanceof HTMLButtonElement)
            ) {
                e.preventDefault();
                void send({});
            }
        };
        window.addEventListener('keydown', press);
        return () => window.removeEventListener('keydown', press);
    });
    function form(e: React.FormEvent) {
        e.preventDefault();
        if (composing.current || blocked) {
            return;
        }
        if (!word) {
            return warn('답을 입력하세요.');
        }
        if ('jamoCount' in a) {
            input.current?.focus();
            input.current?.select();
            if (!/^[가-힣]{2,3}$/.test(word)) {
                return warn('완성된 한글 두세 글자를 입력하세요.');
            }
            if (jamo.length !== a.jamoCount) {
                return warn(
                    '자모 수가 다릅니다. 지금 ' +
                        jamo.length +
                        '개, 필요 ' +
                        a.jamoCount +
                        '개',
                );
            }
            if (kordle?.attempts.some((row) => row.guess === word)) {
                return warn('이미 시도한 단어입니다. 다른 단어를 입력하세요.');
            }
            return void send({ word });
        }
        void send({ text: word });
    }
    const entry = (
        <form noValidate onSubmit={form}>
            <input
                ref={input}
                aria-label='정답'
                autoComplete='off'
                spellCheck={false}
                placeholder={
                    q.type === 'typing' ? '위 문장 입력' : '한글 2~3글자'
                }
                maxLength={200}
                value={value}
                onCompositionStart={() => {
                    composing.current = true;
                }}
                onCompositionEnd={() => {
                    composing.current = false;
                }}
                onKeyDown={(e) => {
                    if (
                        e.key === 'Enter' &&
                        (e.nativeEvent.isComposing ||
                            e.nativeEvent.keyCode === 229 ||
                            e.repeat)
                    ) {
                        e.preventDefault();
                    }
                }}
                onChange={(e) => {
                    set(e.target.value);
                    warn('');
                }}
            />
            <button type='submit'>제출 ↵</button>
        </form>
    );
    const title =
        q.type === 'shadow'
            ? covered
                ? '기억한 위치를 떠올리세요'
                : preview
                  ? '여덟 기호를 기억하세요'
                  : '바뀐 기호를 찾으세요'
            : q.type === 'shuffle'
              ? preview
                  ? '◆와 ★를 따라가세요'
                  : sequence.length
                    ? '이제 ★를 고르세요'
                    : '◆ → ★ 순서로 두 장을 고르세요'
              : q.type === 'memory'
                ? preview
                    ? '1부터 9까지 숫자의 위치를 기억하세요'
                    : '1부터 9까지 순서대로 누르세요'
                : brief[q.type];
    const completion = room.you.completion;
    const doneCount = completion?.filter((x) => x.done).length ?? 0;
    let status = hint;
    if (!remaining) {
        status = '시간 종료';
    } else if (room.you.choice !== undefined) {
        status =
            q.type === 'timing'
                ? (room.you.choice < 10000
                      ? '이번 라운드 실격 · '
                      : '기록 확정 · ') +
                  (room.you.choice / 1000).toFixed(3) +
                  '초'
                : '내 선택 ' + room.you.choice + ' · 다른 참가자를 기다리는 중';
    } else if (room.you.solved || room.you.practiceSolved) {
        status =
            q.type === 'safe'
                ? '다섯 번의 기록을 모두 제출했어요.'
                : '정답입니다! 다른 참가자가 푸는 중이에요.';
    } else if (kordle?.attemptsLeft === 0) {
        status = '여섯 번의 기회를 모두 사용했습니다.';
    } else if (preview && wait) {
        status = '오답 · 숫자 순서를 다시 기억하세요.';
    } else if (wait) {
        status =
            (q.type === 'reaction' ? '너무 빨랐습니다' : '오답') +
            ' · ' +
            wait +
            '초 후 다시 시도하세요.';
    } else if (sending) {
        status = '확인 중…';
    } else if (preview && 'hideAt' in a) {
        status =
            Math.ceil((a.hideAt - now) / 1000) + '초 뒤 숫자가 사라집니다.';
    }
    return (
        <>
            <div className='qmeta'>
                <b>{questionNames[q.type]}</b>
                {room.duel && room.you.status === 'soul' && (
                    <small>영혼 연습 · 승부 제외</small>
                )}
                {curseActive && (
                    <small>저주 유지 중 · 연습 참여 · 승부 제외</small>
                )}
                <strong
                    className={
                        q.type !== 'timing' && remaining <= 5000 ? 'urgent' : ''
                    }
                >
                    {q.type === 'timing'
                        ? '기회 1회'
                        : q.type === 'bomb'
                          ? '종료 시각 비공개'
                          : q.type === 'kordle'
                            ? Math.floor(Math.ceil(remaining / 1000) / 60) +
                              ':' +
                              String(Math.ceil(remaining / 1000) % 60).padStart(
                                  2,
                                  '0',
                              )
                            : Math.ceil(remaining / 1000) + '초'}
                </strong>
            </div>
            {q.type !== 'bomb' && q.type !== 'timing' && (
                <progress max={q.endsAt - q.startedAt} value={remaining} />
            )}
            <h2>
                {title}{' '}
                <button
                    type='button'
                    className='guide-toggle'
                    aria-label='이 게임 설명'
                    popoverTarget='trial-help'
                    onMouseDown={(e) => e.preventDefault()}
                >
                    게임 방법
                </button>
            </h2>
            <div className='play-tip'>{playTip[q.type]}</div>
            <aside
                id='trial-help'
                popover='auto'
                className='trial-help'
                aria-label='게임 상세 설명'
            >
                <strong>{questionNames[q.type]}</strong>
                <button
                    type='button'
                    aria-label='설명 닫기'
                    popoverTarget='trial-help'
                    popoverTargetAction='hide'
                    onMouseDown={(e) => e.preventDefault()}
                >
                    ×
                </button>
                <p>{guide[q.type]}</p>
                <small>설명을 보는 동안에도 시간은 흘러요.</small>
            </aside>
            {completion && (
                <div className='live-rivals completion' aria-live='polite'>
                    <b>
                        완료 {doneCount} / {completion.length}
                    </b>
                    {completion.map((x) => {
                        const player = room.players.find((p) => p.id === x.id);
                        return (
                            <span
                                key={x.id}
                                className={x.done ? 'finished' : ''}
                            >
                                {player?.nickname}
                                {x.id === room.you.playerId
                                    ? ' (나)'
                                    : ''} ·{' '}
                                {x.done
                                    ? '✓ 완료'
                                    : x.exhausted
                                      ? '기회 소진'
                                      : !player?.connected
                                        ? '연결 끊김'
                                        : '진행 중'}
                            </span>
                        );
                    })}
                    {room.you.solveTime !== undefined && (
                        <b>
                            내 기록 {(room.you.solveTime / 1000).toFixed(2)}초
                        </b>
                    )}
                    {q.type === 'kordle' && doneCount > 0 && (
                        <b>첫 정답 제출 · 남은 시간 최대 30초</b>
                    )}
                </div>
            )}
            {!!room.you.rivals?.length &&
                !reversed(q.type) &&
                q.type !== 'timing' && (
                    <div className='live-rivals'>
                        {room.you.rivals.map((r, i) => (
                            <span key={i}>
                                {r.name} ·{' '}
                                {r.done
                                    ? '완료'
                                    : q.type === 'race'
                                      ? r.score + '/40'
                                      : q.type === 'pairs'
                                        ? r.score + '쌍'
                                        : q.type === 'apples'
                                          ? r.score + '개'
                                          : q.type === 'kordle'
                                            ? r.attempts + '회'
                                            : '진행 중'}
                                {q.type === 'race' && (
                                    <progress max={40} value={r.score} />
                                )}
                            </span>
                        ))}
                    </div>
                )}
            <fieldset disabled={blocked}>
                {'trial' in a ? (
                    <Trials
                        board={a as Trial}
                        hits={room.you.safeHits}
                        stage={room.you.stage ?? 0}
                        play={(v) =>
                            blocked ? Promise.resolve(false) : submit(v)
                        }
                        blocked={blocked}
                        now={now}
                        start={q.startedAt}
                    />
                ) : isArcade(a) ? (
                    <Arcade
                        board={a}
                        state={room.you.arcade}
                        now={now}
                        elapsed={now - q.startedAt}
                        lane={room.you.lane}

                        blocked={blocked}
                        play={(action) => {
                            if (!blocked) {
                                if ('tap' in action) {
                                    void submit(action);
                                } else {
                                    void send(action);
                                }
                            }
                        }}
                    />
                ) : 'clues' in a ? (
                    <Fence clues={a.clues} send={(lines) => send({ lines })} />
                ) : q.type === 'timing' ? (
                    <BlindTimer
                        initial={room.serverNow - q.startedAt}
                        disabled={blocked}
                        record={room.you.choice}
                        stop={(elapsed) => void send({ elapsed })}
                    />
                ) : 'range' in a ? (
                    <>
                        <div className={'mind-grid ' + q.type}>
                            {Array.from({ length: a.range }, (_, index) => (
                                <button
                                    key={index}
                                    aria-pressed={room.you.choice === index + 1}
                                    onClick={() => send({ index })}
                                >
                                    {index + 1}번 문
                                </button>
                            ))}
                        </div>
                        <p>
                            {room.scoreMode
                                ? '소수 쪽 전원이 100점입니다. 동수나 몰표는 0점입니다.'
                                : '동수나 몰표는 무승부입니다. 소수 쪽에서 먼저 선택한 사람이 이깁니다.'}{' '}
                        </p>
                        {!room.survival && !room.scoreMode && (
                            <small>가상 참가자 3명과 연습 중</small>
                        )}
                    </>
                ) : 'faces' in a ? (
                    <div className={'mind-grid ' + q.type}>
                        {a.faces.map((face, i) => (
                            <button
                                key={i}
                                style={
                                    q.type === 'shuffle'
                                        ? {
                                              transform:
                                                  'translateX(' +
                                                  (positions.indexOf(i) - i) *
                                                      100 +
                                                  '%)',
                                          }
                                        : undefined
                                }
                                aria-pressed={
                                    q.type === 'shuffle'
                                        ? sequence.includes(
                                              positions.indexOf(i),
                                          )
                                        : undefined
                                }
                                onClick={() => {
                                    if (q.type === 'shadow') {
                                        void send({ index: i });
                                        return;
                                    }
                                    const slot = positions.indexOf(i);
                                    if (sequence[0] === slot) {
                                        choose([]);
                                    } else if (sequence.length) {
                                        void send({
                                            sequence: [sequence[0], slot],
                                        });
                                    } else {
                                        choose([slot]);
                                    }
                                }}
                            >
                                {covered
                                    ? '?'
                                    : q.type === 'shadow' ||
                                        now - q.startedAt < 1300
                                      ? face
                                      : preview
                                        ? '✧'
                                        : sequence[0] === positions.indexOf(i)
                                          ? '◆'
                                          : positions.indexOf(i) + 1}
                            </button>
                        ))}
                    </div>
                ) : q.type === 'stopwatch' && room.you.watch ? (
                    <Stopwatch
                        watch={room.you.watch}
                        offset={watchOffset.current}
                        blocked={blocked}
                        stop={() =>
                            send({
                                stop:
                                    room.you.watch?.times.length === 1 ? 2 : 1,
                            })
                        }
                    />
                ) : 'cards' in a ? (
                    <Contract
                        cards={a.cards}
                        target={a.target}
                        send={send}
                        blocked={blocked}
                    />
                ) : 'preview' in a ? (
                    <>
                        <div className='memory-board'>
                            {Array.from({ length: 9 }, (_, i) => {
                                const n = (
                                    preview ? a.preview : sequence
                                ).indexOf(i);
                                return (
                                    <button
                                        key={i}
                                        aria-label={i + 1 + '번 칸'}
                                        className={n >= 0 ? 'picked' : ''}
                                        disabled={
                                            n >= 0 || sequence.length >= 9
                                        }
                                        onClick={() => {
                                            const next = [...sequence, i];
                                            choose(next);
                                            if (next.length === 9) {
                                                void send({ sequence: next });
                                            }
                                        }}
                                    >
                                        {n >= 0 ? n + 1 : '·'}
                                    </button>
                                );
                            })}
                        </div>
                        <button
                            className='quiet'
                            disabled={!sequence.length}
                            onClick={() => choose([])}
                        >
                            다시 선택
                        </button>
                    </>
                ) : 'options' in a ? (
                    <>
                        <div
                            className='ink-word'
                            style={{ color: pigments[a.ink] }}
                        >
                            {a.label}
                        </div>
                        <p>
                            단어를 읽지 말고 글자 색과 같은 이름의 버튼을
                            누르세요.
                        </p>
                        <div className='ink-grid'>
                            {a.options.map((n, i) => (
                                <button
                                    key={n}
                                    disabled={misses.includes(i)}
                                    onClick={() => send({ index: i })}
                                >
                                    {inks[n]}
                                </button>
                            ))}
                        </div>
                    </>
                ) : 'cells' in a ? (
                    <div
                        className='grid'
                        style={{
                            gridTemplateColumns: 'repeat(' + a.cols + ',1fr)',
                        }}
                    >
                        {a.cells.map((cell, i) => (
                            <button
                                key={i}
                                aria-label={
                                    Math.floor(i / a.cols) +
                                    1 +
                                    '행 ' +
                                    ((i % a.cols) + 1) +
                                    '열 ' +
                                    cell
                                }
                                className={misses.includes(i) ? 'miss' : ''}
                                disabled={misses.includes(i)}
                                onClick={() => send({ index: i })}
                            >
                                {cell}
                            </button>
                        ))}
                    </div>
                ) : q.type === 'reaction' ? (
                    <>
                        <button
                            className={
                                'signal ' + (q.signaled && !wait ? 'go' : '')
                            }
                            onClick={() => send({})}
                        >
                            {wait
                                ? '입력 잠김'
                                : q.signaled
                                  ? '지금 누르세요!'
                                  : '대기'}
                        </button>
                        <p>클릭 또는 스페이스바 · 신호 전 입력 시 5초 잠금</p>
                    </>
                ) : (
                    <>
                        {'text' in a && (
                            <>
                                <h3 className='copyline'>
                                    {[...a.text].map((c, i) => (
                                        <span
                                            key={i}
                                            className={
                                                i >= word.length
                                                    ? ''
                                                    : word[i] === c
                                                      ? 'matched'
                                                      : 'mismatch'
                                            }
                                        >
                                            {c}
                                        </span>
                                    ))}
                                </h3>
                                <p>
                                    {word.length} / {a.text.length}자 · 연속
                                    공백은 하나로 처리합니다.
                                </p>
                            </>
                        )}
                        {'jamoCount' in a && kordle ? (
                            <Kordle
                                count={a.jamoCount}
                                progress={kordle}
                                word={word}
                                letters={jamo}
                            >
                                {entry}
                            </Kordle>
                        ) : (
                            entry
                        )}
                    </>
                )}
            </fieldset>
            <div className='qfooter'>
                <span role='status'>{status}</span>
                {!room.survival && !room.scoreMode && (
                    <button className='quiet' disabled={sending} onClick={skip}>
                        정답 보고 넘기기 →
                    </button>
                )}
            </div>
        </>
    );
}

function BlindTimer({
    initial,
    disabled,
    record,
    stop,
}: {
    initial: number;
    disabled: boolean;
    record?: number;
    stop: (ms: number) => void;
}) {
    const [origin] = useState(() => performance.now() - initial);
    const [elapsed, setElapsed] = useState(initial);
    useEffect(() => {
        if (record !== undefined) {
            return;
        }
        let frame = 0;
        function tick() {
            const t = performance.now() - origin;
            setElapsed(t);
            if (t < 5000) {
                frame = requestAnimationFrame(tick);
            }
        }
        tick();
        return () => cancelAnimationFrame(frame);
    }, [origin, record]);
    function press() {
        if (!disabled && record === undefined) {
            stop(Math.floor(performance.now() - origin));
        }
    }
    useEffect(() => {
        function key(e: KeyboardEvent) {
            if (
                e.code === 'Space' &&
                !e.isComposing &&
                !e.altKey &&
                !e.ctrlKey &&
                !e.metaKey
            ) {
                e.preventDefault();
                if (!e.repeat) {
                    press();
                }
            }
        }
        window.addEventListener('keydown', key);
        return () => window.removeEventListener('keydown', key);
    });
    return (
        <div className='blind-game'>
            <div className='blind-time'>
                {record !== undefined
                    ? (record / 1000).toFixed(3)
                    : elapsed >= 5000
                      ? '—.——'
                      : (Math.floor(elapsed / 10) / 100).toFixed(2)}
            </div>
            <p>
                5초부터 시간은 가려져요. 10초 전에 멈추면 이번 판은 실격입니다.
            </p>
            <button className='primary' onClick={press}>
                {record === undefined
                    ? '멈추기 · Space'
                    : record < 10000
                      ? '실격'
                      : '기록 완료'}
            </button>
        </div>
    );
}
