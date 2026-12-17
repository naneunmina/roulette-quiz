/*
Date: 16DEC2026
Author: Jung Minkyu
Purpose: 인게임에서 플레이어 머리 위에 말풍선으로 띄워주는 기능 추가 (기존 -> 채팅창에서만 대화 확인 가능)
*/
import { useEffect, useState } from 'react';
import { socket } from '../../net/socket.js';
import type { ChatMessage } from '../../../../shared/protocol.js';

const BUBBLE_DURATION_MS = 4000; // 말풍선 시간 4초 ㅋ 바꾸려면 합의 필요 알려주세요~

/** 누가 무슨 말 했는지 ID별로 돌려줌 */
export function useChatBubbles() {
    const [bubbles, setBubbles] = useState<Record<string, string>>({});

    useEffect(() => {
        const timers = new Map<string, ReturnType<typeof setTimeout>>();

        function removeBubble(playerId: string) {
            setBubbles((previous) => {
                const next = { ...previous };
                delete next[playerId];
                return next;
            });
        }

        // 중복 채팅 방지? 합의 필요 알려주세요~
        function handleMessage({ playerId, text }: ChatMessage) {
            // 또 말하면 4초 다시 셈 ㅋㅋ
            clearTimeout(timers.get(playerId));
            setBubbles((previous) => ({ ...previous, [playerId]: text }));
            timers.set(
                playerId,
                setTimeout(() => removeBubble(playerId), BUBBLE_DURATION_MS),
            );
        }

        socket.on('chat:message', handleMessage);
        return () => {
            socket.off('chat:message', handleMessage);
            timers.forEach((timer) => clearTimeout(timer));
        };
    }, []);

    return bubbles;
}
