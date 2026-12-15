import React from 'react';
import type { KordleMark, KordleProgress } from '../../../shared/protocol.js';

const labels = { correct: '제자리', present: '다른 자리', absent: '해당 없음' };
export function Kordle({
    count,
    progress,
    word,
    letters,
    children,
}: {
    count: number;
    progress: KordleProgress;
    word: string;
    letters: string[];
    children: React.ReactNode;
}) {
    const { attempts, attemptsLeft } = progress;
    const known = new Map<string, KordleMark>();
    const fixed = Array<string>(count).fill('');
    const ranks = { correct: 3, present: 2, absent: 1 };
    attempts.forEach((row) =>
        row.jamo.forEach((letter, i) => {
            const mark = row.marks[i];
            const old = known.get(letter);
            if (!old || ranks[mark] > ranks[old]) {
                known.set(letter, mark);
            }
            if (mark === 'correct') {
                fixed[i] = letter;
            }
        }),
    );
    const hint = progress.hint;
    if (hint) {
        fixed[hint.index] = hint.letter;
        known.set(hint.letter, 'correct');
    }
    const duplicate = attempts.some((row) => row.guess === word);
    const invalid =
        word.length > 3 ||
        letters.length > count ||
        (word.length === 3 && letters.length !== count);
    return (
        <div className='deduction'>
            <div className='guesses'>
                <div className='k-summary'>
                    <b>추측 기록</b>
                    <span>남은 기회 {attemptsLeft} / 6</span>
                </div>
                {Array.from({ length: 6 }, (_, n) => {
                    const row = attempts[n],
                        current = n === attempts.length;
                    return (
                        <div
                            key={n}
                            className={'guess ' + (current ? 'current' : '')}
                            aria-label={n + 1 + '번째 추측'}
                        >
                            <span>{n + 1}</span>
                            <b>{row?.guess ?? (current ? '입력 중' : '')}</b>
                            {Array.from({ length: count }, (_, j) => {
                                const mark = row?.marks[j];
                                const letter =
                                    row?.jamo[j] ??
                                    (current ? letters[j] : undefined);
                                return (
                                    <span
                                        key={j}
                                        className={'tile ' + (mark ?? '')}
                                        aria-label={
                                            mark
                                                ? letter + ' ' + labels[mark]
                                                : undefined
                                        }
                                    >
                                        {letter ??
                                            (current && fixed[j] ? (
                                                <em>{fixed[j]}</em>
                                            ) : null)}
                                    </span>
                                );
                            })}
                        </div>
                    );
                })}
            </div>
            <div className='clues'>
                <b>한글 2~3글자 · 자모 {count}칸</b>
                <div className='letter-hint' role='status'>
                    {hint
                        ? '힌트 · ' +
                          (hint.index + 1) +
                          '번째 칸은 ' +
                          hint.letter
                        : '1분 15초가 남으면 자모 한 칸을 공개해요.'}
                </div>
                <p>
                    창문 → ㅊ ㅏ ㅇ ㅁ ㅜ ㄴ<br />
                    바나나 → ㅂ ㅏ ㄴ ㅏ ㄴ ㅏ
                </p>
                <div className='key-hints' aria-label='두벌식 자모 단서'>
                    <div>
                        {(['correct', 'present', 'absent'] as const).map(
                            (mark) => (
                                <b key={mark} className={mark}>
                                    {labels[mark]}
                                </b>
                            ),
                        )}
                    </div>
                    {[
                        'ㅃㅉㄸㄲㅆ  ㅒㅖ ',
                        'ㅂㅈㄷㄱㅅㅛㅕㅑㅐㅔ',
                        'ㅁㄴㅇㄹㅎㅗㅓㅏㅣ',
                        'ㅋㅌㅊㅍㅠㅜㅡ',
                    ].map((row, i) => (
                        <div className='key-row' key={row}>
                            {[...row].map((letter, j) => {
                                const mark = known.get(letter);
                                return (
                                    <span
                                        key={j}
                                        className={
                                            letter === ' '
                                                ? 'gap'
                                                : (mark ?? 'unused')
                                        }
                                        aria-label={
                                            letter === ' '
                                                ? undefined
                                                : letter +
                                                  ' ' +
                                                  (mark
                                                      ? labels[mark]
                                                      : '미확인')
                                        }
                                    >
                                        {letter}
                                    </span>
                                );
                            })}
                            {i === 0 && <small>Shift</small>}
                        </div>
                    ))}
                </div>
                {attemptsLeft > 0 ? (
                    <>
                        <div className='counter' aria-live='polite'>
                            {!word
                                ? '틀려도 바로 다음 단어를 입력할 수 있어요.'
                                : duplicate
                                  ? '이미 시도한 단어예요.'
                                  : word.length > 3
                                    ? '두세 글자만 입력하세요.'
                                    : letters.length +
                                      ' / ' +
                                      count +
                                      '칸' +
                                      (invalid
                                          ? ' · 자모 수를 맞춰 주세요.'
                                          : '')}
                        </div>
                        {children}
                    </>
                ) : (
                    <p>다른 참가자의 추측을 기다리는 중입니다.</p>
                )}
            </div>
        </div>
    );
}
