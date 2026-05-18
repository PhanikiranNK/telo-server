// server/src/socket/handlers/typingHandler.ts
import { Server } from 'socket.io';
import { AuthenticatedSocket } from '../middleware/authMiddleware';

// Map of channelId -> Set of typing user names
const typingStore = new Map<string, Set<string>>();

export function registerTypingHandler(io: Server, socket: AuthenticatedSocket) {
  const userName = socket.user?.name || 'Anonymous';

  socket.on('typing:start', (data: { channelId: string; userId: string }) => {
    if (!typingStore.has(data.channelId)) {
      typingStore.set(data.channelId, new Set());
    }

    const typingUsers = typingStore.get(data.channelId)!;
    typingUsers.add(userName);

    // Broadcast updated typing list to everyone in the channel
    io.to(data.channelId).emit('typing:update', {
      channelId: data.channelId,
      typingUsers: Array.from(typingUsers)
    });
  });

  socket.on('typing:stop', (data: { channelId: string; userId: string }) => {
    const typingUsers = typingStore.get(data.channelId);
    if (typingUsers) {
      typingUsers.delete(userName);

      // Broadcast updated typing list
      io.to(data.channelId).emit('typing:update', {
        channelId: data.channelId,
        typingUsers: Array.from(typingUsers)
      });
    }
  });

  // Handle sudden disconnects during typing
  socket.on('disconnect', () => {
    typingStore.forEach((typingUsers, channelId) => {
      if (typingUsers.has(userName)) {
        typingUsers.delete(userName);
        io.to(channelId).emit('typing:update', {
          channelId,
          typingUsers: Array.from(typingUsers)
        });
      }
    });
  });
}
