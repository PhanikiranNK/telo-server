import * as admin from 'firebase-admin';
import * as dotenv from 'dotenv';

dotenv.config();

export let isFirebaseMock = false;

if (!admin.apps.length) {
    try {
        if (
            !process.env.FIREBASE_PROJECT_ID ||
            !process.env.FIREBASE_CLIENT_EMAIL ||
            !process.env.FIREBASE_PRIVATE_KEY
        ) {
            console.warn('⚠️ Firebase environment variables missing.');
            console.warn('⚠️ Starting in DEVELOPMENT MOCK mode.');
            isFirebaseMock = true;
        } else {
            admin.initializeApp({
                credential: admin.credential.cert({
                    projectId: process.env.FIREBASE_PROJECT_ID,
                    clientEmail: process.env.FIREBASE_CLIENT_EMAIL,
                    privateKey: process.env.FIREBASE_PRIVATE_KEY.replace(/\\n/g, '\n'),
                }),
            });

            console.log('✅ Firebase Admin SDK successfully initialized.');
        }
    } catch (error) {
        console.error('❌ Failed to bootstrap Firebase Admin SDK:', error);
        console.warn('⚠️ Falling back to DEVELOPMENT MOCK mode.');
        isFirebaseMock = true;
    }
}

export const adminAuth: any = !isFirebaseMock
    ? admin.auth()
    : {
        verifyIdToken: async (token: string) => {
            if (token.startsWith('mock-token')) {
                return {
                    uid: 'mock-uid-001',
                    email: 'alex@telo.app',
                    name: 'Alex Chen',
                    firebase: { sign_in_provider: 'google' }
                };
            }

            try {
                const parts = token.split('.');

                if (parts.length === 3 && parts[1]) {
                    const payloadJson = Buffer.from(parts[1], 'base64').toString('utf8');
                    const decoded = JSON.parse(payloadJson);

                    return {
                        uid: decoded.user_id || decoded.sub || 'mock-uid-gen',
                        email: decoded.email || 'user@telo.app',
                        name: decoded.name || decoded.email?.split('@')[0] || 'Email User',
                        firebase: { sign_in_provider: 'password' }
                    };
                }
            } catch (e) {
                console.error('⚠️ Failed to decode JWT payload in mock mode:', e);
            }

            throw new Error('Invalid signature / mock verification failed.');
        }
    };

export const adminDb: any = !isFirebaseMock
    ? admin.firestore()
    : null;

export default admin;