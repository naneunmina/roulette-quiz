import { RoomChat } from './RoomChat.js';
import { Rulebook } from './Rulebook.js';
import { brief } from '../questions/guide.js';
import { safeTotal, reversed } from '../../../shared/trials.js';
import { FenceBoard } from '../questions/Fence.js';
import { useSeatChoice } from './useSeatChoice.js';
import { Verdict } from './Verdict.js';
import { Records } from '../questions/Stopwatch.js';
import { inks, questionNames, masks } from '../../../shared/protocol.js';
import { Sound, RoundTitle } from './Effects.js';
import React, { useEffect, useState } from 'react';
import { socket } from '../net/socket.js';
import type { Match, JoinAck, Ack } from '../../../shared/protocol.js';
import { Puzzle } from '../questions/Puzzle.js';

const Table = React.lazy(() => import('../scene/Table.js'));
const supports3D = !!document.createElement('canvas').getContext('webgl2');
const path = () => location.pathname.slice(1).toUpperCase();
const key = (code: string) => 'rr:token:' + code;
let offset = 0;
export function Lobby() {
    const [room, setRoom] = useState<Match | null>(null);
    const [rules, showRules] = useState(false);
    const [online, setOnline] = useState(socket.connected);
    const [name, setName] = useState(localStorage.getItem('rr:name') ?? '');
    const [code, setCode] = useState(path());
    const [error, setError] = useState('');
    const [first, pick] = useState('');
    const [busy, setBusy] = useState(false);
    const [now, time] = useState(Date.now());
    function update(r: Match) {
        offset = r.serverNow - Date.now();
        time(r.serverNow);
        setRoom(r);
        setError('');
    }
    function reset() {
        history.replaceState(null, '', '/');
        setRoom(null);
        setBusy(false);
        setCode('');
    }
    const action = React.useCallback(async function action(
        event: string,
        data: unknown = {},
    ) {
        try {
            const reply: Ack = await socket
                .timeout(5000)
                .emitWithAck(event, data);
            if (!reply.ok) {
                setError(reply.error.message);
            } else if (event === 'room:leave') {
                localStorage.removeItem(key(path()));
                reset();
            }
            return reply.ok;
        } catch {
            setError('연결이 지연되고 있어요.');
        }
    }, []);
    const join = React.useCallback(
        async function join(
            c: string,
            nickname: string,
            practice = false,
            practiceType = '',
        ) {
            setBusy(true);
            setError('');
            try {
                const token = localStorage.getItem(key(c));
                const reply: JoinAck = await socket
                    .timeout(7000)
                    .emitWithAck('room:join', { roomCode: c, nickname, token });
                if (!reply.ok) {
                    if (reply.error.code === 'ROOM_NOT_FOUND') {
                        localStorage.removeItem(key(c));
                    }
                    return setError(reply.error.message);
                }
                localStorage.setItem(key(c), reply.token);
                history.replaceState(null, '', '/' + c);
                update(reply.state);
                if (practice) {
                    await action('practice:start', { first: practiceType });
                }
            } catch {
                setError('연결을 확인하고 다시 시도하세요.');
            } finally {
                setBusy(false);
            }
        },
        [action],
    );
    useEffect(() => {
        function connected() {
            setOnline(true);
            const c = path();
            if (c && localStorage.getItem(key(c))) {
                void join(c, '');
            }
        }
        function ping(ack: () => void) {
            ack();
        }
        function disconnected() {
            setOnline(false);
            setRoom(null);
            setCode(path());
        }
        function replaced() {
            reset();
            setError('다른 창에서 접속했습니다.');
            socket.disconnect().connect();
        }
        socket
            .on('safe:ping', ping)
            .on('connect', connected)
            .on('disconnect', disconnected)
            .on('state:update', update)
            .on('session:replaced', replaced);
        if (socket.connected) {
            connected();
        }
        const timer = setInterval(() => time(Date.now() + offset), 200);
        return () => {
            clearInterval(timer);
            socket
                .off('safe:ping', ping)
                .off('connect', connected)
                .off('disconnect', disconnected)
                .off('state:update', update)
                .off('session:replaced', replaced);
        };
    }, [join]);
    async function enter(
        create: boolean,
        practice = false,
        practiceType = first,
    ) {
        const nickname = name.trim();
        if (!nickname) {
            return setError('닉네임을 입력하세요.');
        }
        localStorage.setItem('rr:name', nickname);
        setBusy(true);
        try {
            let c = code;
            if (create) {
                const response = await fetch('/api/rooms', { method: 'POST' });
                if (!response.ok) {
                    throw Error();
                }
                c = (await response.json()).roomCode;
            }
            await join(c, nickname, practice, practiceType);
        } catch {
            setError('방을 만들 수 없습니다.');
            setBusy(false);
        }
    }
    const { selected, move } = useSeatChoice(room);
    React.useEffect(() => {
        if (room?.phase === 'verdict' && selected?.id) {
            void action('verdict:preview', {
                round: room.round,
                targetId: selected.id,
            });
        }
    }, [room?.phase, room?.round, selected?.id, action]);
    const me = room?.players.find((p) => p.id === room.you.playerId);
    const waiting = room?.phase === 'lobby';
    const done = room?.phase === 'gameover';
    const seconds = Math.max(
        0,
        Math.ceil(((room?.phaseEndsAt ?? 0) - now) / 1000),
    );
    const winners = room?.players
        .filter((p) => room.leaders.includes(p.id))
        .map((p) => p.nickname)
        .join(' · ');
    function movement(id: string) {
        if (!room || room.round < 2 || done) {
            return null;
        }
        const entry = room.standings.find((r) => r.id === id);
        if (!entry) {
            return null;
        }
        const delta =
            room.standings.filter(
                (r) => r.total - r.points > entry.total - entry.points,
            ).length -
            room.standings.filter((r) => r.total > entry.total).length;
        return delta ? (
            <em className={delta > 0 ? 'rise' : 'fall'}>
                {delta > 0 ? '▲' : '▼'}
                {Math.abs(delta)}
            </em>
        ) : null;
    }
    const scores = room?.scoreMode && (
        <div className='scores'>
            {room.standings.map((row) => (
                <div key={row.id}>
                    <span>
                        {room.standings.findIndex(
                            (r) => r.total === row.total,
                        ) + 1}
                        위 ·{' '}
                        {room.players.find((p) => p.id === row.id)?.nickname}
                        {movement(row.id)}
                    </span>
                    <small>
                        {!done &&
                            (row.points
                                ? (110 - row.points) / 10 + '위 +' + row.points
                                : '0점')}
                    </small>
                    <strong>{row.total}점</strong>
                </div>
            ))}
        </div>
    );
    const outcome = room?.lastOutcome;
    const reveal = room?.reveal;
    const last = React.useRef<Match['question']>(null);
    if (room?.question) {
        last.current = room.question;
    }
    const payload = last.current?.payload;
    const arcade = payload && 'kind' in payload && payload.kind !== 'blocks';
    const solution =
        reveal &&
        ('lines' in reveal
            ? '울타리 완성 예시'
            : 'best' in reveal
              ? reveal.best === null
                  ? '완료 기록 없음'
                  : reveal.best + '점'
              : 'chosen' in reveal && Array.isArray(reveal.chosen)
                ? reveal.chosen.join(' + ') +
                  ' = ' +
                  reveal.chosen.reduce((x, y) => x + y, 0)
                : 'index' in reveal
                  ? payload && 'options' in payload
                      ? inks[payload.options[Number(reveal.index)]]
                      : payload && 'cols' in payload
                        ? Math.floor(Number(reveal.index) / payload.cols) +
                          1 +
                          '행 ' +
                          ((Number(reveal.index) % payload.cols) + 1) +
                          '열'
                        : Number(reveal.index) + 1 + '번째 칸'
                  : 'sequence' in reveal && Array.isArray(reveal.sequence)
                    ? reveal.sequence.map((n) => n + 1).join(' → ') + '번 칸'
                    : Object.values(reveal)[0]);

    return (
        <main
            className={
                room?.phase === 'result' && room.fallenSeat != null
                    ? 'impact'
                    : ''
            }
        >
            {supports3D ? (
                <React.Suspense fallback={<small>원탁 준비 중…</small>}>
                    <Table
                        propOwner={
                            (room?.phase === 'verdict' ||
                                (room?.phase === 'result' &&
                                    room.fallenSeat != null)) &&
                            outcome?.kind === 'living'
                                ? room.players.find(
                                      (p) => p.id === outcome.winnerId,
                                  )?.seat
                                : undefined
                        }
                        destination={
                            room?.phase === 'result'
                                ? (room.fallenSeat ?? undefined)
                                : (selected?.seat ??
                                  room?.selectionSeat ??
                                  undefined)
                        }
                        holder={
                            room?.phase === 'verdict' &&
                            outcome?.kind === 'living'
                                ? room.players.find(
                                      (p) => p.id === outcome.winnerId,
                                  )?.seat
                                : room?.phase === 'cursing' && room.canCurse
                                  ? me?.seat
                                  : undefined
                        }
                        focusSeat={selected?.seat}
                        litSeat={
                            selected?.seat ?? room?.selectionSeat ?? undefined
                        }
                        impact={
                            room?.phase === 'result' && room.fallenSeat != null
                        }
                        flicker={
                            !room?.question &&
                            !window.matchMedia(
                                '(prefers-reduced-motion: reduce)',
                            ).matches
                        }
                        players={room?.players ?? []}
                        me={room?.you.playerId ?? ''}
                    />
                </React.Suspense>
            ) : (
                <small>3D 화면을 보려면 WebGL 2가 필요합니다.</small>
            )}
            <header>
                <b>TABLE VI</b>
                {room && (
                    <>
                        <button
                            className='quiet'
                            onClick={() => action('room:leave')}
                        >
                            ← 나가기
                        </button>
                        <button
                            className='invite'
                            onClick={async () => {
                                try {
                                    await navigator.clipboard.writeText(
                                        location.href,
                                    );
                                    setError('초대 링크를 복사했어요.');
                                } catch {
                                    setError(location.href);
                                }
                            }}
                        >
                            {room.roomCode} · 링크 복사
                        </button>
                    </>
                )}
                {(!room || waiting) && (
                    <button className='quiet' onClick={() => showRules(true)}>
                        게임 방법
                    </button>
                )}
                <Sound room={room} />
                <small>{online ? '● 연결됨' : '○ 연결 중'}</small>
            </header>
            {rules && (
                <Rulebook
                    close={() => showRules(false)}
                    practice={
                        room
                            ? undefined
                            : (type) => {
                                  pick(type);
                                  showRules(false);
                                  if (name.trim()) {
                                      void enter(true, true, type);
                                  } else {
                                      requestAnimationFrame(() =>
                                          document
                                              .querySelector<HTMLInputElement>(
                                                  '.entry input',
                                              )
                                              ?.focus(),
                                      );
                                  }
                              }
                    }
                    hasName={!!name.trim()}
                />
            )}
            {!room ? (
                <section className='home panel' role='dialog' aria-label='입장'>
                    <h1 aria-label='Roulette Quiz'>
                        <span>ROULETTE</span>
                        <em>QUIZ</em>
                    </h1>
                    <div className='entry'>
                        <label>
                            닉네임
                            <input
                                placeholder='1~10자'
                                value={name}
                                maxLength={10}
                                onChange={(e) => setName(e.target.value)}
                            />
                        </label>
                        <fieldset disabled={busy || !online}>
                            <form
                                onSubmit={(e) => {
                                    e.preventDefault();
                                    void enter(false);
                                }}
                            >
                                <input
                                    aria-label='방 코드'
                                    value={code}
                                    onChange={(e) =>
                                        setCode(e.target.value.toUpperCase())
                                    }
                                    placeholder='방 코드 4자리'
                                    maxLength={4}
                                    pattern='[A-Z]{4}'
                                    required
                                />
                                <button>참가하기</button>
                            </form>
                            <button
                                className='primary'
                                onClick={() => enter(true)}
                            >
                                새 방 만들기
                            </button>
                            <div className='practice-row'>
                                <select
                                    aria-label='연습 유형'
                                    value={first}
                                    onChange={(e) => pick(e.target.value)}
                                >
                                    <option value=''>
                                        전체 연습 ·{' '}
                                        {Object.keys(questionNames).length}종
                                    </option>
                                    {Object.entries(questionNames).map(
                                        ([id, label]) => (
                                            <option key={id} value={id}>
                                                {label}
                                            </option>
                                        ),
                                    )}
                                </select>
                                <button
                                    className='quiet'
                                    onClick={() => enter(true, true)}
                                >
                                    혼자 연습하기
                                </button>
                            </div>
                        </fieldset>
                    </div>
                </section>
            ) : (
                <>
                    <div className='status'>
                        <span>
                            {me?.nickname} · {me?.isHost ? '방장 · ' : ''}
                            {waiting
                                ? room.players.length + ' / 6'
                                : room.scoreMode
                                  ? '점수전 · ' +
                                    room.standings.find((r) => r.id === me?.id)
                                        ?.total +
                                    '점'
                                  : me?.status === 'soul'
                                    ? '영혼'
                                    : '생존'}
                        </span>
                        {!waiting && !done && (
                            <>
                                <b>
                                    {room.duel ? '최종 결전' : 'ROUND'}{' '}
                                    {room.round}
                                    {room.survival
                                        ? ' · 생존 ' +
                                          room.players.filter(
                                              (p) => p.status === 'alive',
                                          ).length
                                        : room.scoreMode
                                          ? ' / ' + room.roundCount
                                          : ' · 연습'}
                                </b>
                                {!room.question && <strong>{seconds}초</strong>}
                            </>
                        )}
                    </div>
                    {!supports3D && (
                        <p>{room.players.map((p) => p.nickname).join(' · ')}</p>
                    )}
                    {waiting ? (
                        <section className='panel waiting'>
                            {room.players.length > 1 && (
                                <div className='modes'>
                                    <strong className='mode-summary'>
                                        선택한 모드 ·{' '}
                                        {room.scoreMode ? '점수전' : '서바이벌'}
                                    </strong>
                                    {(['survival', 'score'] as const).map(
                                        (mode) => (
                                            <button
                                                key={mode}
                                                disabled={!me?.isHost}
                                                aria-pressed={
                                                    room.scoreMode ===
                                                    (mode === 'score')
                                                }
                                                onClick={() =>
                                                    action('room:mode', {
                                                        mode,
                                                    })
                                                }
                                            >
                                                {room.scoreMode ===
                                                    (mode === 'score') && (
                                                    <span aria-hidden='true'>
                                                        ✓{' '}
                                                    </span>
                                                )}
                                                {mode === 'score'
                                                    ? '점수전'
                                                    : '서바이벌'}
                                            </button>
                                        ),
                                    )}
                                    {room.scoreMode && (
                                        <label className='round-picker'>
                                            총 라운드
                                            <select
                                                disabled={!me?.isHost}
                                                value={room.roundCount}
                                                onChange={(e) =>
                                                    action('room:mode', {
                                                        mode: 'score',
                                                        rounds: Number(
                                                            e.target.value,
                                                        ),
                                                    })
                                                }
                                            >
                                                {Array.from(
                                                    { length: 50 },
                                                    (_, i) => (
                                                        <option
                                                            key={i}
                                                            value={i + 1}
                                                        >
                                                            {i + 1}판
                                                        </option>
                                                    ),
                                                )}
                                            </select>
                                        </label>
                                    )}
                                    <p>
                                        {room.scoreMode
                                            ? '정답 순서·기록에 따라 1위 100점, 2위 90점, 3위 80점… 미제출은 0점입니다.'
                                            : '마지막까지 살아남으면 승리합니다.'}
                                    </p>
                                </div>
                            )}
                            <div className='roster'>
                                {room.players.map((p) => (
                                    <span key={p.id}>
                                        {p.nickname} ·{' '}
                                        {!p.connected
                                            ? '재접속'
                                            : p.isHost
                                              ? '방장'
                                              : p.ready
                                                ? '준비 완료'
                                                : '대기'}
                                    </span>
                                ))}
                            </div>
                            <div className='wardrobe'>
                                <label>
                                    내 가면{' '}
                                    <select
                                        aria-label='내 가면'
                                        value={me?.mask ?? me?.seat ?? 0}
                                        onChange={(e) =>
                                            action('room:profile', {
                                                mask: Number(e.target.value),
                                            })
                                        }
                                    >
                                        {masks.map((name, i) => {
                                            const owner = room.players.find(
                                                (p) =>
                                                    p.id !== me?.id &&
                                                    (p.mask ?? p.seat) === i,
                                            );
                                            return (
                                                <option
                                                    key={name}
                                                    value={i}
                                                    disabled={!!owner}
                                                >
                                                    {name}
                                                    {owner
                                                        ? ' · ' +
                                                          owner.nickname +
                                                          ' 사용 중'
                                                        : ''}
                                                </option>
                                            );
                                        })}
                                    </select>
                                </label>
                                {!me?.isHost && (
                                    <button
                                        aria-pressed={!!me?.ready}
                                        onClick={() =>
                                            action('room:profile', {
                                                ready: !me?.ready,
                                            })
                                        }
                                    >
                                        {me?.ready ? '준비 취소' : '준비 완료'}
                                    </button>
                                )}
                            </div>
                            <p>
                                {room.players.some((p) => !p.connected)
                                    ? '재접속을 기다리는 중입니다.'
                                    : room.players.length === 1
                                      ? '초대 링크를 공유하면 빈자리에 참가자가 앉습니다.'
                                      : me?.isHost
                                        ? '준비 상태를 확인하고 시작하세요.'
                                        : '준비 상태를 방장에게 알려주세요.'}
                            </p>
                            {me?.isHost && (
                                <button
                                    className='primary'
                                    disabled={room.players.some(
                                        (p) => !p.connected,
                                    )}
                                    onClick={() =>
                                        action(
                                            room.players.length === 1
                                                ? 'practice:start'
                                                : 'game:start',
                                            { first },
                                        )
                                    }
                                >
                                    {room.players.length === 1
                                        ? '혼자 연습하기'
                                        : '게임 시작'}
                                </button>
                            )}
                        </section>
                    ) : done ? (
                        <section className='panel'>
                            <h2>
                                {room.scoreMode
                                    ? winners +
                                      (room.leaders.length > 1
                                          ? ' · 공동 우승'
                                          : ' · 우승')
                                    : room.survival
                                      ? winners
                                          ? winners + ' · 최후의 생존자'
                                          : '생존자 없음'
                                      : '연습 종료'}
                            </h2>
                            {scores}
                            {me?.isHost && (
                                <button
                                    className='primary'
                                    onClick={() => action('game:restart')}
                                >
                                    대기실로 돌아가기
                                </button>
                            )}
                        </section>
                    ) : (
                        <section
                            key={room.phase}
                            className={
                                'panel ' +
                                (room.question
                                    ? 'puzzle ' + room.question.type
                                    : room.phase)
                            }
                            role='dialog'
                            aria-label={room.question ? '문제' : '라운드 진행'}
                        >
                            {room.upcoming && (
                                <>
                                    {room.duel && (
                                        <small className='duel-label'>
                                            FINAL DUEL ·{' '}
                                            {room.you.status === 'soul'
                                                ? '연습 참여 · 승부 제외'
                                                : '최후의 두 사람'}
                                        </small>
                                    )}
                                    {reversed(room.upcoming) && (
                                        <strong className='reverse-label'>
                                            REVERSE ROUND · 패배자를 가립니다
                                        </strong>
                                    )}
                                    <RoundTitle type={room.upcoming} />
                                    <p className='briefing'>
                                        {brief[room.upcoming]}
                                    </p>
                                </>
                            )}
                            {room.phase === 'announcement' &&
                                room.announcement && (
                                    <div className='round-notice' role='status'>
                                        <strong>
                                            {room.announcement.reason}
                                        </strong>
                                        <h2>
                                            {room.announcement.nickname}
                                            {room.announcement.playerId ===
                                            room.you.playerId
                                                ? ' (나)'
                                                : ''}
                                        </h2>
                                        <p>
                                            {room.curseTriggered
                                                ? '저주로 판정 대상이 무작위로 정해졌어요.'
                                                : '역방향 라운드에서 패배해 판정 대상이 됐어요.'}
                                        </p>
                                        <span>
                                            결과 공개까지 <b>{seconds}</b>초
                                        </span>
                                    </div>
                                )}
                            {(room.phase === 'verdict' ||
                                room.phase === 'cursing') && (
                                <Verdict
                                    room={room}
                                    selected={selected}
                                    move={move}
                                    seconds={seconds}
                                    confirm={(targetId) =>
                                        room.phase === 'cursing'
                                            ? action('curse:cast', { targetId })
                                            : action('verdict:confirm', {
                                                  targetId,
                                                  round: room.round,
                                              })
                                    }
                                />
                            )}
                            {!room.question && room.you.curseActive && (
                                <p>
                                    저주 유지 중 · 문제를 풀 수 있지만 승부에는
                                    반영되지 않아요.
                                </p>
                            )}
                            {room.question && (
                                <Puzzle
                                    key={room.question.id}
                                    room={room}
                                    now={now}
                                    skip={() =>
                                        action('practice:skip', {
                                            questionId: room.question?.id,
                                        })
                                    }
                                    submit={(answer) =>
                                        action('answer:submit', {
                                            questionId: room.question?.id,
                                            answer,
                                        })
                                    }
                                />
                            )}
                            {room.you.watch &&
                                room.phase !== 'question' &&
                                room.phase !== 'result' && (
                                    <Records times={room.you.watch.times} />
                                )}
                            {room.phase === 'result' && (
                                <>
                                    {room.you.raceTime !== undefined &&
                                        room.scoreMode && (
                                            <p>
                                                내 완주 기록 ·{' '}
                                                {(
                                                    room.you.raceTime / 1000
                                                ).toFixed(3)}
                                                초
                                            </p>
                                        )}
                                    {room.you.safeHits && (
                                        <p>
                                            <span className='safe-track'>
                                                {room.you.safeHits.map(
                                                    (hit, i) => (
                                                        <span key={i}>
                                                            {hit.grade}
                                                            <b>
                                                                {hit.points}점
                                                            </b>
                                                        </span>
                                                    ),
                                                )}
                                            </span>
                                            내 금고 기록 ·{' '}
                                            {
                                                safeTotal(room.you.safeHits)
                                                    .points
                                            }{' '}
                                            / 500점 · 누적 오차{' '}
                                            {safeTotal(room.you.safeHits).error}
                                            °
                                        </p>
                                    )}
                                    {room.scoreMode ? (
                                        scores
                                    ) : (
                                        <div
                                            aria-live='polite'
                                            className={
                                                room.eliminated
                                                    ? 'outcome lost'
                                                    : 'outcome'
                                            }
                                        >
                                            <small>
                                                {room.eliminated
                                                    ? 'ELIMINATED'
                                                    : room.spared
                                                      ? 'SURVIVED'
                                                      : room.duel
                                                        ? 'FINAL DUEL'
                                                        : 'ROUND ' + room.round}
                                            </small>
                                            <h2>
                                                {room.eliminated
                                                    ? room.eliminated + ' 탈락'
                                                    : room.spared
                                                      ? room.spared + ' 생존'
                                                      : outcome?.kind === 'soul'
                                                        ? '영혼의 선택 종료'
                                                        : payload &&
                                                            'trial' in
                                                                payload &&
                                                            reversed(
                                                                payload.trial,
                                                            ) &&
                                                            !room.skipped
                                                          ? '역방향 라운드 종료'
                                                          : last.current
                                                                  ?.type ===
                                                                  'timing' &&
                                                              !room.skipped
                                                            ? room.you
                                                                  .choice ===
                                                              undefined
                                                                ? '시간 초과'
                                                                : room.you
                                                                        .choice <
                                                                    10000
                                                                  ? '이번 라운드 실격'
                                                                  : '기록 확정'
                                                            : room.skipped
                                                              ? '정답 확인'
                                                              : arcade &&
                                                                  !room.survival
                                                                ? payload.kind ===
                                                                  'ladder'
                                                                    ? '사다리 추첨 결과'
                                                                    : '내 기록'
                                                                : room.you
                                                                        .kordle
                                                                        ?.attemptsLeft ===
                                                                    0
                                                                  ? '추측 기회 소진'
                                                                  : outcome?.kind ===
                                                                      'living'
                                                                    ? room.survival
                                                                        ? '선택 종료 · 탈락 없음'
                                                                        : room
                                                                                .you
                                                                                .choice !==
                                                                            undefined
                                                                          ? '승리'
                                                                          : room
                                                                                  .you
                                                                                  .safeHits
                                                                            ? '금고 기록 확정'
                                                                            : '정답입니다'
                                                                    : room.you
                                                                            .choice !==
                                                                        undefined
                                                                      ? room.survival
                                                                          ? '승자 없음'
                                                                          : '가상 참가자와 승부 종료'
                                                                      : '시간 종료'}
                                            </h2>
                                            {room.survival && (
                                                <b>
                                                    {room.announcement &&
                                                        room.announcement
                                                            .reason + ' · '}
                                                    {room.spared && '불발 · '}
                                                    생존{' '}
                                                    {
                                                        room.players.filter(
                                                            (p) =>
                                                                p.status ===
                                                                'alive',
                                                        ).length
                                                    }{' '}
                                                    / {room.players.length}
                                                </b>
                                            )}
                                        </div>
                                    )}
                                    {reveal && 'lines' in reveal && (
                                        <FenceBoard
                                            clues={[]}
                                            marks={Array.from(
                                                { length: 60 },
                                                (_, i) =>
                                                    reveal.lines.includes(i)
                                                        ? 1
                                                        : 0,
                                            )}
                                        />
                                    )}
                                    {room.watchResults.length > 0 && (
                                        <ol
                                            className='watch-results'
                                            aria-label='이번 라운드 기록'
                                        >
                                            {room.watchResults.map(
                                                (row, index) => (
                                                    <li key={index}>
                                                        <span>{row.name}</span>
                                                        <span>
                                                            {row.digits.join(
                                                                ' × ',
                                                            )}
                                                        </span>
                                                        <strong>
                                                            {row.score}점
                                                        </strong>
                                                    </li>
                                                ),
                                            )}
                                        </ol>
                                    )}
                                    <p>
                                        {room.survival &&
                                            outcome?.kind === 'living' &&
                                            !room.you.watch &&
                                            (arcade ? '승자 ' : '정답자 ') +
                                                (room.players.find(
                                                    (p) =>
                                                        p.id ===
                                                        outcome.winnerId,
                                                )?.nickname ??
                                                    '퇴장한 참가자') +
                                                ' · '}
                                        {room.you.choice !== undefined && (
                                            <strong>
                                                {last.current?.type === 'timing'
                                                    ? (room.you.choice < 10000
                                                          ? '실격 '
                                                          : '내 기록 ') +
                                                      (
                                                          room.you.choice / 1000
                                                      ).toFixed(3) +
                                                      '초'
                                                    : '내 선택 ' +
                                                      room.you.choice}{' '}
                                                ·{' '}
                                            </strong>
                                        )}
                                        {last.current?.type === 'timing'
                                            ? solution
                                            : payload && 'trial' in payload
                                              ? solution
                                                  ? '결과 · ' + solution
                                                  : ''
                                              : solution !== undefined
                                                ? (arcade
                                                      ? '결과 · '
                                                      : room.you.watch
                                                        ? '최고 기록 · '
                                                        : reveal &&
                                                            'chosen' in reveal
                                                          ? '가능한 조합 · '
                                                          : reveal &&
                                                              'text' in
                                                                  reveal &&
                                                              room.you
                                                                  .choice !==
                                                                  undefined
                                                            ? '전체 선택 · '
                                                            : '정답 · ') +
                                                  solution
                                                : '반응속도 라운드 종료'}
                                    </p>
                                </>
                            )}
                        </section>
                    )}
                </>
            )}
            {room &&
                (room.phase === 'lobby' || room.scoreMode || room.survival) && (
                    <RoomChat
                        key={room.roomCode}
                        code={room.roomCode}
                        self={room.you.playerId}
                        online={online}
                    />
                )}
            <output aria-live='polite'>{error}</output>
        </main>
    );
}
