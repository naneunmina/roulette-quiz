import React, { useEffect, useState } from 'react';
import type { Match, PlayerPublic } from '../../../shared/protocol.js';

export function Verdict({
    room,
    seconds,
    selected,
    move,
    confirm,
}: {
    room: Match;
    seconds: number;
    selected?: PlayerPublic;
    move: (step: number) => void;
    confirm: (id: string) => Promise<unknown>;
}) {
    const [busy, setBusy] = useState(false);
    const curse = room.phase === 'cursing';
    const disabled = busy || !seconds || !selected;
    const self = selected?.id === room.you.playerId;
    async function submit() {
        if (disabled || !selected) {
            return;
        }
        setBusy(true);
        try {
            await confirm(selected.id);
        } finally {
            setBusy(false);
        }
    }
    useEffect(() => {
        if (disabled) {
            return;
        }
        function press(e: KeyboardEvent) {
            if (
                e.isComposing ||
                e.altKey ||
                e.ctrlKey ||
                e.metaKey ||
                !['ArrowLeft', 'ArrowRight', 'Enter'].includes(e.key)
            ) {
                return;
            }
            if (
                e.key === 'Enter' &&
                e.target instanceof HTMLButtonElement &&
                !e.target.closest('.seat-picker')
            ) {
                return;
            }
            e.preventDefault();
            if (e.repeat) {
                return;
            }
            if (e.key === 'Enter') {
                void submit();
            } else {
                move(e.key === 'ArrowRight' ? 1 : -1);
            }
        }
        window.addEventListener('keydown', press);
        return () => window.removeEventListener('keydown', press);
    });
    if (!selected) {
        const preview = room.players.find((p) => p.seat === room.selectionSeat);
        const outcome = room.lastOutcome;
        const name =
            outcome?.kind === 'living'
                ? room.players.find((p) => p.id === outcome.winnerId)?.nickname
                : null;
        return (
            <p>
                {curse
                    ? '영혼이 선택 중입니다.'
                    : (name ?? '승자') + ' 님이 선택 중입니다.'}{' '}
                {!curse && preview && ' · ' + preview.nickname}{' '}
                {!curse && (
                    <span>
                        {' '}
                        · 탈락 확률{' '}
                        {room.chancesLeft === 1
                            ? '100%'
                            : '1/' + room.chancesLeft}
                    </span>
                )}
            </p>
        );
    }
    return (
        <div className='seat-picker'>
            <div
                className={'decision-clock' + (seconds <= 5 ? ' urgent' : '')}
                role='timer'
            >
                <span>{curse ? '저주 선택' : '선택 확정까지'}</span>
                <strong>{seconds}초</strong>
                <progress
                    max={10}
                    value={seconds}
                    aria-label='선택 남은 시간'
                />
            </div>
            {curse && (
                <small>
                    다른 영혼과 같은 대상을 골라도 저주는 한 번만 발동해요.
                </small>
            )}
            <div className='seat-controls'>
                <button
                    aria-label='이전 생존자'
                    disabled={disabled}
                    onClick={() => move(-1)}
                >
                    ←
                </button>
                <strong aria-live='polite'>
                    {self ? '나 · ' : ''}
                    {selected.nickname} <small>좌석 {selected.seat + 1}</small>
                </strong>
                <button
                    aria-label='다음 생존자'
                    disabled={disabled}
                    onClick={() => move(1)}
                >
                    →
                </button>
            </div>
            <p>
                {self ? '본인도 탈락할 수 있습니다.' : '← → 방향키로 좌석 이동'}
                {!curse && (
                    <span>
                        {' '}
                        · 탈락 확률{' '}
                        {room.chancesLeft === 1
                            ? '100%'
                            : '1/' + room.chancesLeft}
                    </span>
                )}
            </p>
            <button
                className='primary seal'
                disabled={disabled}
                onClick={submit}
            >
                {curse ? '저주 확정' : self ? '본인 선택 확정' : '선택 확정'} ·
                Enter
            </button>
        </div>
    );
}
