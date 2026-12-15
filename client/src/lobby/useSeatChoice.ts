import { useState } from 'react';
import type { Match, PlayerPublic } from '../../../shared/protocol.js';

export function useSeatChoice(room: Match | null) {
    const [choice, setChoice] = useState<{ key: string; id: string }>();
    const me = room?.players.find((p) => p.id === room.you.playerId);
    const curse = room?.phase === 'cursing' && room.canCurse;
    const enabled =
        room &&
        me &&
        (curse ||
            (room.phase === 'verdict' &&
                room.lastOutcome?.kind === 'living' &&
                room.lastOutcome.winnerId === me.id));
    if (!enabled) {
        return { selected: undefined, move: () => {} };
    }
    const key = [room.roomCode, me.id, room.round, room.phase].join('/');
    const distance = (p: PlayerPublic) => (p.seat - me.seat + 6) % 6 || 6;
    const seats = room.players
        .filter((p) => p.status === 'alive')
        .sort((a, b) => distance(a) - distance(b));
    const selected =
        (choice?.key === key && seats.find((p) => p.id === choice.id)) ||
        seats[0];
    function move(step: number) {
        if (!seats.length) {
            return;
        }
        setChoice((prev) => {
            const index =
                prev?.key === key
                    ? seats.findIndex((p) => p.id === prev.id)
                    : 0;
            const next =
                (Math.max(0, index) + step + seats.length) % seats.length;
            return { key, id: seats[next].id };
        });
    }
    return { selected, move };
}
