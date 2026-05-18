// server/src/index.ts
import express from 'express';
import { createServer } from 'http';
import { Server } from 'socket.io';
import cors from 'cors';
import * as dotenv from 'dotenv';
import { socketAuthMiddleware, AuthenticatedSocket } from './socket/middleware/authMiddleware';
import { registerMessageHandler } from './socket/handlers/messageHandler';
import { registerPresenceHandler } from './socket/handlers/presenceHandler';
import { registerTypingHandler } from './socket/handlers/typingHandler';
import { registerTeamHandler } from './socket/handlers/teamHandler';
import { registerTaskHandler } from './socket/handlers/taskHandler';
import './config/firebase'; // Forces firebase admin compilation tracking on boot

// Task extraction router
import taskRouter from './routes/tasks';

dotenv.config();

const app = express();
const httpServer = createServer(app);

app.use(cors());
app.use(express.json());
app.use('/api/tasks', taskRouter);


const io = new Server(httpServer, {
    cors: {
        origin: '*',
        methods: ['GET', 'POST']
    }
});

io.use(socketAuthMiddleware);

app.get('/health', (req, res) => {
    res.status(200).json({ status: 'healthy', timestamp: new Date().toISOString() });
});

io.on('connection', (socket) => {
    const authSocket = socket as AuthenticatedSocket;
    console.log(`📡 Connected: Channel pipeline opened -> ID: ${authSocket.id} (User: ${authSocket.user?.name})`);

    // Register all real-time stream handlers
    registerMessageHandler(io, authSocket);
    registerPresenceHandler(io, authSocket);
    registerTypingHandler(io, authSocket);
    registerTeamHandler(io, authSocket);
    registerTaskHandler(io, authSocket);

    socket.on('disconnect', () => {
        console.log(`🔌 Disconnected: Stream dropped -> ID: ${authSocket.id}`);
    });
});

const PORT = process.env.PORT || 5000;
httpServer.listen(Number(PORT), '0.0.0.0', () => {
    console.log(`🚀 Telo Backend Engine running on http://10.222.118.77:${PORT}`);
});