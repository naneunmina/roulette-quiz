import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import { once } from 'node:events';
import { rooms } from './rooms.js';

test('방 생성과 코드 조회', async (t) => {
    const server = express().use('/api/rooms', rooms).listen(0, '127.0.0.1');
    t.after(() => {
        server.close();
    });
    await once(server, 'listening');
    const address = server.address();
    assert(address && typeof address !== 'string');
    const url = 'http://127.0.0.1:' + address.port + '/api/rooms';
    const created = await fetch(url, { method: 'POST' });
    assert.equal(created.status, 201);
    const { roomCode } = await created.json();
    assert.match(roomCode, /^[A-HJKMNP-Z]{4}$/);
    assert.deepEqual(await (await fetch(url + '/' + roomCode)).json(), {
        exists: true,
        phase: 'lobby',
        playerCount: 0,
        maxPlayers: 6,
    });
    assert.equal((await fetch(url + '/IIII')).status, 404);
});
