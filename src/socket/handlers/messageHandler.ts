// // server/src/socket/handlers/messageHandler.ts
// import { Server, Socket } from 'socket.io';
// import { AuthenticatedSocket } from '../middleware/authMiddleware';

// export function registerMessageHandler(io: Server, socket: AuthenticatedSocket) {
//   // Join a specific channel room
//   socket.on('channel:join', (channelId: string) => {
//     socket.join(channelId);
//     console.log(`👤 User ${socket.user?.name} joined channel room: ${channelId}`);
//   });

//   // Leave a specific channel room
//   socket.on('channel:leave', (channelId: string) => {
//     socket.leave(channelId);
//     console.log(`👤 User ${socket.user?.name} left channel room: ${channelId}`);
//   });

//   // Handle message sending
//   socket.on('message:send', (data: {
//     channelId: string;
//     text: string;
//     senderId: string;
//     senderName: string;
//     senderPhoto?: string;
//   }) => {
//     const newMessage = {
//       id: `msg-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
//       channelId: data.channelId,
//       senderId: data.senderId,
//       senderName: data.senderName,
//       senderPhoto: data.senderPhoto,
//       text: data.text,
//       timestamp: new Date(),
//       reactions: []
//     };

//     // Broadcast to all sockets in the channel room
//     io.to(data.channelId).emit('message:new', newMessage);
//     console.log(`✉️ Message sent in ${data.channelId} by ${data.senderName}`);
//   });

//   // Handle reaction toggle
//   socket.on('reaction:toggle', (data: {
//     channelId: string;
//     messageId: string;
//     emoji: string;
//     userId: string;
//   }) => {
//     // Broadcast the reaction update to everyone in the channel
//     io.to(data.channelId).emit('reaction:update', data);
//     console.log(`👍 Reaction ${data.emoji} toggled on ${data.messageId} by user ${data.userId}`);
//   });
// }


// server/src/socket/handlers/messageHandler.ts
import { Server, Socket } from 'socket.io';
import { AuthenticatedSocket } from '../middleware/authMiddleware';
// 1. Import the firebase-admin instance to talk to your database
import admin from 'firebase-admin';

export function registerMessageHandler(io: Server, socket: AuthenticatedSocket) {
  // Join a specific channel room
  socket.on('channel:join', (channelId: string) => {
    socket.join(channelId);
    console.log(`👤 User ${socket.user?.name} joined channel room: ${channelId}`);
  });

  // Leave a specific channel room
  socket.on('channel:leave', (channelId: string) => {
    socket.leave(channelId);
    console.log(`👤 User ${socket.user?.name} left channel room: ${channelId}`);
  });

  // Handle message sending
  socket.on('message:send', async (data: {
    channelId: string;
    text: string;
    senderId: string;
    senderName: string;
    senderPhoto?: string;
  }) => {

    // 🔍 1. Terminal Trace Log: See what data your phone app is actually emitting
    console.log("📥 Incoming socket payload data received:", data);

    // 🚨 2. Route Safety Rule: If channelId is empty, use a default fallback space
    const targetChannelId = data.channelId && data.channelId.trim() !== ""
      ? data.channelId
      : "test-channel-room";

    const messageId = `msg-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;

    const newMessage = {
      id: messageId,
      channelId: targetChannelId,
      senderId: data.senderId || "test-sender-id",
      senderName: data.senderName || "Test User",
      senderPhoto: data.senderPhoto || null,
      text: data.text || "Empty message body",
      timestamp: new Date().toISOString(),
      reactions: []
    };

    try {
      console.log(`📡 Database attempt: Writing to path -> channels/${targetChannelId}/messages/${messageId}`);

      // 3. Save the message permanently to Cloud Firestore!
      await admin.firestore()
        .collection('channels')
        .doc(targetChannelId)
        .collection('messages')
        .doc(messageId)
        .set(newMessage);

      // Broadcast to all sockets in the channel room AFTER database write succeeds
      io.to(targetChannelId).emit('message:new', newMessage);
      console.log(`💾 SUCCESS: Saved & Sent message in ${targetChannelId}`);
    } catch (error) {
      console.error('❌ CRITICAL FIRESTORE SYSTEM ERROR:', error);
    }
  });

  // Handle reaction toggle
  socket.on('reaction:toggle', async (data: {
    channelId: string;
    messageId: string;
    emoji: string;
    userId: string;
  }) => {
    try {
      const messageRef = admin.firestore()
        .collection('channels')
        .doc(data.channelId)
        .collection('messages')
        .doc(data.messageId);

      // 3. Keep Firestore synchronized with the reactions array
      await admin.firestore().runTransaction(async (transaction) => {
        const doc = await transaction.get(messageRef);
        if (!doc.exists) return;

        const currentReactions = doc.data()?.reactions || [];
        // Look if this specific user already placed this exact emoji
        const existingIndex = currentReactions.findIndex(
          (r: any) => r.emoji === data.emoji && r.userId === data.userId
        );

        let updatedReactions = [...currentReactions];
        if (existingIndex > -1) {
          // If it exists, remove it (toggle off)
          updatedReactions.splice(existingIndex, 1);
        } else {
          // Otherwise, add the new reaction metadata
          updatedReactions.push({ emoji: data.emoji, userId: data.userId });
        }

        transaction.update(messageRef, { reactions: updatedReactions });
      });

      // Broadcast the reaction update out to the client UI elements
      io.to(data.channelId).emit('reaction:update', data);
      console.log(`👍 Reaction ${data.emoji} synced to DB & toggled on ${data.messageId} by user ${data.userId}`);
    } catch (error) {
      console.error('❌ Firestore Error toggling reaction:', error);
    }
  });
}