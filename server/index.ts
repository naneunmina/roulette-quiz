import express from 'express';
import { createServer } from 'node:http';
import { Server } from 'socket.io';
import { rooms } from './rooms.js';

const app = express();
const server = createServer(app);
new Server(server);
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
}
const port = Number(process.env.PORT || 3000);
server.listen(port, () => console.log('http://localhost:' + port));
