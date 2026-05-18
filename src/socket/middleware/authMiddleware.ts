// server/src/socket/middleware/authMiddleware.ts
import { Socket } from 'socket.io';
import { adminAuth } from '../../config/firebase';

export interface AuthenticatedSocket extends Socket {
    user?: {
        uid: string;
        email?: string;
        name?: string;
    };
}

export const socketAuthMiddleware = async (
    socket: AuthenticatedSocket,
    next: (err?: Error) => void
) => {
    try {
        const token = socket.handshake.auth?.token || socket.handshake.headers?.authorization;
        if (!token) {
            return next(new Error('Authentication failed: Missing token.'));
        }
        const cleanToken = token.startsWith('Bearer ') ? token.replace('Bearer ', '') : token;
        const decodedToken = await adminAuth.verifyIdToken(cleanToken);

        const userObj: { uid: string; email?: string; name?: string } = {
            uid: decodedToken.uid,
        };

        if (decodedToken.email !== undefined) {
            userObj.email = decodedToken.email;
        }
        
        userObj.name = decodedToken.name || 'Anonymous';

        socket.user = userObj;
        console.log(`🔐 Handshake Secure: User verified (${userObj.name})`);
        next();
    } catch (error) {
        console.error('❌ Socket authentication rejected:', error);
        next(new Error('Authentication failed: Invalid signature.'));
    }
};