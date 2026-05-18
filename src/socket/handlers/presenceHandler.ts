// server/src/socket/handlers/presenceHandler.ts
import { Server } from 'socket.io';
import { AuthenticatedSocket } from '../middleware/authMiddleware';

// Global in-memory presence store (for demo purposes)
// userId -> status
const presenceStore = new Map<string, 'online' | 'away' | 'offline'>();

export function registerPresenceHandler(io: Server, socket: AuthenticatedSocket) {
  const userId = socket.user?.uid;
  const userName = socket.user?.name || 'Anonymous';

  if (userId) {
    // Set user as online initially
    presenceStore.set(userId, 'online');
    
    // Broadcast status to everyone
    io.emit('presence:update', {
      userId,
      status: 'online'
    });
  }

  // Client requests presence update for a room or user
  socket.on('presence:join', (data: { channelId: string }) => {
    // Emit status of all current online users back to the client
    presenceStore.forEach((status, uid) => {
      socket.emit('presence:update', {
        userId: uid,
        status
      });
    });
  });

  // Client manually changes status
  socket.on('presence:set', (data: { status: 'online' | 'away' | 'offline' }) => {
    if (userId) {
      presenceStore.set(userId, data.status);
      io.emit('presence:update', {
        userId,
        status: data.status
      });
      console.log(`🟢 Status changed: ${userName} is now ${data.status}`);
    }
  });

  // Handle cleanup on disconnect
  socket.on('disconnect', () => {
    if (userId) {
      // For real apps, add a debounce delay before marking offline in case of brief disconnects
      presenceStore.set(userId, 'offline');
      io.emit('presence:update', {
        userId,
        status: 'offline'
      });
      console.log(`🔴 User ${userName} went offline`);
    }
  });
}
