import { randomInt } from 'node:crypto';
import { Router } from 'express';

const alphabet = 'ABCDEFGHJKMNPQRSTUVWXYZ';
export const rooms = Router();
const codes = new Set<string>();

rooms.post('/', (_, res) => {
    if (codes.size >= alphabet.length ** 4) {
        return res.sendStatus(503);
    }
    let code: string;
    do {
        code = Array.from(
            { length: 4 },
            () => alphabet[randomInt(alphabet.length)],
        ).join('');
    } while (codes.has(code));
    codes.add(code);
    setTimeout(() => codes.delete(code), 300_000).unref();
    res.status(201).json({ roomCode: code });
});

rooms.get('/:code', (req, res) => {
    if (!codes.has(req.params.code)) {
        return res.status(404).json({ exists: false });
    }
    res.json({ exists: true, phase: 'lobby', playerCount: 0, maxPlayers: 6 });
});
