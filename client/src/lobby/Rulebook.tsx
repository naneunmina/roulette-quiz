import { useState } from 'react';
import {
    questionNames,
    seconds,
    type QuestionType,
} from '../../../shared/protocol.js';
import { reversed } from '../../../shared/trials.js';
import { guide, brief } from '../questions/guide.js';

const groups = [
    [
        '순발력 · 감각',
        [
            'arrows',
            'race',
            'safe',
            'reaction',
            'stopwatch',
            'typing',
            'ink',
            'oddone',
            'timing',
        ],
    ],
    [
        '퍼즐 · 기억',
        [
            'mirrors',
            'circuit',
            'wires',
            'fence',
            'blocks',
            'apples',
            'math',
            'kordle',
            'memory',
        ],
    ],
    ['관찰 · 선택', ['pairs', 'shadow', 'shuffle', 'minority']],
    ['역방향', ['bomb', 'croc', 'ladder']],
] as const;
export function Rulebook({
    close,
    practice,
    hasName,
}: {
    close: () => void;
    practice?: (type: QuestionType) => void;
    hasName: boolean;
}) {
    const [game, select] = useState<QuestionType | null>(null);
    return (
        <dialog
            className='rulebook'
            aria-labelledby='rule-title'
            ref={(el) => {
                if (el && !el.open) {
                    el.showModal();
                }
            }}
            onClose={close}
        >
            <div className='rule-head'>
                <h2 id='rule-title'>게임 방법</h2>
                <button className='quiet' aria-label='닫기' onClick={close}>
                    닫기 ×
                </button>
            </div>
            <div className='rule-layout'>
                <nav aria-label='게임 목록'>
                    <button
                        className='rule-overview'
                        aria-pressed={!game}
                        onClick={() => select(null)}
                    >
                        기본 규칙
                    </button>
                    <div className='rule-list'>
                        {groups.map(([name, types]) => (
                            <section key={name}>
                                <h3>{name}</h3>
                                {types.map((t) => (
                                    <button
                                        key={t}
                                        aria-pressed={game === t}
                                        onClick={() => select(t)}
                                    >
                                        {questionNames[t]}
                                    </button>
                                ))}
                            </section>
                        ))}
                    </div>
                </nav>
                <article aria-live='polite'>
                    {game ? (
                        <>
                            <small>
                                {reversed(game) ? 'REVERSE' : 'NORMAL'} /{' '}
                                {game === 'bomb' ? '20~35' : seconds[game]}초
                            </small>
                            <h3>{questionNames[game]}</h3>
                            <strong>{brief[game]}</strong>
                            <p>{guide[game]}</p>
                            {game === 'safe' && (
                                <p>
                                    중심에서 3° 이내 100점 · 8° 이내 80점 ·
                                    나머지 금색 구간 50점 · 밖은 0점
                                </p>
                            )}
                            {game === 'minority' && (
                                <p>
                                    서바이벌은 소수 쪽의 첫 선택자가 승리하고,
                                    점수전은 소수 쪽 전원이 100점을 얻어요.
                                </p>
                            )}
                            {reversed(game) && (
                                <p>
                                    서바이벌에서는 패배자가 판정을 받아요.
                                    점수전은 패배자가 0점이고 나머지 전원이
                                    100점을 얻어요.
                                </p>
                            )}
                            {practice && (
                                <button
                                    className='practice-choice'
                                    onClick={() => practice(game)}
                                >
                                    {hasName
                                        ? '이 게임 연습하기 →'
                                        : '선택하고 닉네임 입력하기 →'}
                                </button>
                            )}
                        </>
                    ) : (
                        <>
                            <small>ROULETTE QUIZ / 2~6인</small>
                            <h3>서바이벌</h3>
                            <p>
                                마지막까지 살아남으면 승리해요. 먼저 푼 사람이
                                있어도 전원이 끝내거나 시간이 다 될 때까지 풀 수
                                있어요. 꼬들은 첫 정답 이후 최대 30초가 남아요.
                                라운드 승자는 10초 안에 방향키로 대상을 고르고
                                Enter로 확정해요. 시간이 지나면 건너뜁니다.
                            </p>
                            <p>
                                탈락한 영혼도 문제를 풀고 이기면 저주할 수
                                있어요. 두 명이 남으면 저주가 풀리고 영혼은
                                연습으로 참여해요.
                            </p>
                            <h3>점수전</h3>
                            <p>
                                탈락 없이 1~50판 동안 누적 점수로 겨뤄요. 다른
                                사람이 먼저 풀어도 계속 참여하세요. 1위
                                100점부터 등수마다 10점씩 줄고, 최고점이 같으면
                                공동 우승이에요.
                            </p>
                            <h3>역방향 라운드</h3>
                            <p>
                                첫 판과 역방향 직후에는 일반 게임만 나와요.
                                접속한 생존자가 3명 이상이면 매번 10% 확률로
                                나와요.
                            </p>
                        </>
                    )}
                </article>
            </div>
        </dialog>
    );
}
