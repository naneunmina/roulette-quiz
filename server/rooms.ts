import { games, Game } from './game.js';
import { randomInt } from 'node:crypto';
import { Router } from 'express';

const alphabet = 'ABCDEFGHJKMNPQRSTUVWXYZ';
export const rooms = Router();

rooms.post('/', (_, res) => {
    if (games.size >= alphabet.length ** 4) {
        return res.sendStatus(503);
    }
    let code: string;
    do {
        code = Array.from(
            { length: 4 },
            () => alphabet[randomInt(alphabet.length)],
        ).join('');
    } while (games.has(code));
    games.set(code, new Game(code));
    res.status(201).json({ roomCode: code });
});

rooms.get('/:code', (req, res) => {
    if (!games.has(req.params.code)) {
        return res.status(404).json({ exists: false });
    }
    res.json({
        exists: true,
        phase: games.get(req.params.code)!.phase,
        playerCount: games.get(req.params.code)!.players.length,
        maxPlayers: 6,
    });
});
