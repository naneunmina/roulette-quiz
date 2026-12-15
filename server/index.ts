import { connect } from './game.js';
import express from 'express';
import { createServer } from 'node:http';
import { Server } from 'socket.io';
import { rooms } from './rooms.js';

const app = express();
const server = createServer(app);
connect(new Server(server));
app.get('/healthz', (_, res) => res.send('ok'));
app.use('/api/rooms', rooms);
if (process.argv.includes('--dev')) {
    const { createServer } = await import('vite');
    const vite = await createServer({
        root: 'client',
        server: { middlewareMode: true, hmr: { server } },
    });
    app.use(vite.middlewares);
} else {
    app.use(express.static('client/dist'));
    app.get(/^\/[A-Z]{4}$/, (_, res) =>
        res.sendFile('client/dist/index.html', { root: process.cwd() }),
    );
}
const port = Number(process.env.PORT || 3000);
server.listen(port, () => console.log('http://localhost:' + port));
