import React, { useEffect, useRef, useState } from 'react';
import type { Match, QuestionType } from '../../../shared/protocol.js';

import { questionNames as labels } from '../../../shared/protocol.js';
export function RoundTitle({ type }: { type: QuestionType }) {
    return <h2>{labels[type]}</h2>;
}

export function Sound({ room }: { room: Match | null }) {
    const audio = useRef<AudioContext | null>(null);
    const [enabled, toggle] = useState(false);
    useEffect(() => {
        if (!enabled) {
            return;
        }
        function buzz() {
            const ctx = audio.current;
            if (!ctx || ctx.state !== 'running') {
                return;
            }
            const buffer = ctx.createBuffer(
                1,
                Math.round(ctx.sampleRate * 0.17),
                ctx.sampleRate,
            );
            const wave = buffer.getChannelData(0);
            for (let i = 0; i < wave.length; i++) {
                const t = i / ctx.sampleRate;
                wave[i] =
                    (Math.random() - 0.5) *
                    0.045 *
                    Math.exp(-t * 18) *
                    Math.sin(377 * t);
            }
            const noise = ctx.createBufferSource();
            noise.buffer = buffer;
            noise.connect(ctx.destination);
            noise.start();
        }
        window.addEventListener('lamp:dip', buzz);
        return () => window.removeEventListener('lamp:dip', buzz);
    }, [enabled]);
    const duel = room?.duel;
    const players = room?.players.length;
    const phaseEnd =
        room?.question?.type === 'timing' ? undefined : room?.phaseEndsAt;
    const question =
        room?.question?.id ??
        (room?.phase === 'verdict' || room?.phase === 'cursing'
            ? room.phase
            : undefined);
    useEffect(() => {
        const ctx = audio.current;
        if (!ctx || !enabled) {
            return;
        }
        const bed = ctx.createGain();
        bed.gain.value = 0.0001;
        bed.gain.linearRampToValueAtTime(
            duel ? 0.023 : 0.012,
            ctx.currentTime + 1.2,
        );
        bed.connect(ctx.destination);
        const sources = [48, 48.6, 72, 96.2].map((hz) => {
            const oscillator = ctx.createOscillator();
            oscillator.frequency.value = hz;
            oscillator.connect(bed);
            oscillator.start();
            return oscillator;
        });
        return () => {
            bed.gain.cancelScheduledValues(ctx.currentTime);
            bed.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.07);
            sources.forEach((source) => source.stop(ctx.currentTime + 0.45));
        };
    }, [enabled, duel]);
    const fuseStart =
        room?.question?.type === 'bomb' ? room.question.startedAt : undefined;
    const offset = useRef(0);
    useEffect(() => {
        if (room) {
            offset.current = room.serverNow - Date.now();
        }
    }, [room]);
    useEffect(() => {
        const ctx = audio.current;
        if (!enabled || !ctx || !question || !phaseEnd) {
            return;
        }
        if (fuseStart !== undefined) {
            let lastTick = 0;
            const timer = setInterval(() => {
                const now = Date.now() + offset.current;
                if (
                    now - lastTick <
                    Math.max(160, 950 - (now - fuseStart) / 33)
                ) {
                    return;
                }
                lastTick = now;
                const tone = ctx.createOscillator(),
                    gain = ctx.createGain();
                tone.frequency.value = 330;
                gain.gain.value = 0.035;
                gain.gain.exponentialRampToValueAtTime(
                    0.0001,
                    ctx.currentTime + 0.09,
                );
                tone.connect(gain).connect(ctx.destination);
                tone.start();
                tone.stop(ctx.currentTime + 0.1);
            }, 50);
            return () => clearInterval(timer);
        }
        let last = 6;
        const timer = setInterval(() => {
            const left = Math.ceil(
                (phaseEnd - Date.now() - offset.current) / 1000,
            );
            if (left < 1 || left >= last) {
                return;
            }
            last = left;
            const tick = ctx.createOscillator(),
                vol = ctx.createGain();
            tick.frequency.value = left === 1 ? 920 : 650;
            vol.gain.value = 0.028;
            vol.gain.exponentialRampToValueAtTime(
                0.0001,
                ctx.currentTime + 0.075,
            );
            tick.connect(vol).connect(ctx.destination);
            tick.start();
            tick.stop(ctx.currentTime + 0.09);
        }, 80);
        return () => clearInterval(timer);
    }, [enabled, question, phaseEnd, fuseStart]);
    const impact = room?.phase === 'result' && room.fallenSeat !== null;
    const phase = room?.phase;
    const signal = room?.question?.signaled;
    const lock = room?.you.lockedUntil;
    useEffect(() => {
        const ctx = audio.current;
        if (!ctx || !enabled) {
            return;
        }
        function note(hz: number, delay = 0, length = 0.22, volume = 0.055) {
            if (!ctx) {
                return;
            }
            const start = ctx.currentTime + delay;
            const o = ctx.createOscillator(),
                gain = ctx.createGain();
            o.type = 'sine';
            o.frequency.value = hz;
            gain.gain.setValueAtTime(0.0001, start);
            gain.gain.exponentialRampToValueAtTime(volume, start + 0.015);
            gain.gain.exponentialRampToValueAtTime(0.0001, start + length);
            o.connect(gain).connect(ctx.destination);
            o.start(start);
            o.stop(start + length);
        }
        if (impact) {
            note(98, 0, 0.32, 0.04);
            note(53, 0.54, 1.3, 0.13);
            note(84, 0.56, 0.6, 0.08);
            note(156, 0.6, 0.32, 0.045);
            return;
        }
        if (phase === 'lobby' && players) {
            note(117, 0, 0.31);
            note(82, 0.08, 0.44);
        }
        if (phase === 'intro' && duel) {
            note(146.8, 0, 1.7);
            note(147.9, 0, 1.6);
        }
        if (lock) {
            note(155);
        } else if (signal) {
            note(990);
        } else if (phase === 'intro') {
            note(82, 0, 1.2);
            note(65, 0.45, 1.1);
        } else if (phase === 'result' || phase === 'gameover') {
            [146.83, 73.42].forEach((f, i) => note(f, i * 0.32, 1.5));
        } else if (phase === 'cursing') {
            note(196);
            note(207, 0.1, 0.8);
        }
        if (!phase || phase === 'question' || phase === 'intro') {
            return;
        }
        let beat = 0;
        const timer = setInterval(
            () => note([73.42, 110, 73.42, 77.78][beat++ % 4], 0, 2.6, 0.035),
            1800,
        );
        return () => clearInterval(timer);
    }, [enabled, phase, signal, lock, impact, players, duel]);
    useEffect(
        () => () => {
            void audio.current?.close();
        },
        [],
    );
    if (!window.AudioContext) {
        return null;
    }
    return (
        <button
            className='quiet'
            aria-pressed={enabled}
            onClick={() => {
                const ctx = (audio.current ??= new AudioContext());
                if (enabled) {
                    void ctx.suspend();
                } else {
                    void ctx.resume();
                }
                toggle(!enabled);
            }}
        >
            ♫ 소리 {enabled ? '켬' : '끔'}
        </button>
    );
}
