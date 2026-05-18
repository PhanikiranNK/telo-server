// server/src/config/firebase.ts
import * as admin from 'firebase-admin';
import * as fs from 'fs';
import * as path from 'path';
import * as dotenv from 'dotenv';

dotenv.config();

const configPath = process.env.FIREBASE_CONFIG_PATH
    ? path.resolve(process.env.FIREBASE_CONFIG_PATH)
    : path.join(__dirname, 'serviceAccountKey.json');

export let isFirebaseMock = false;

if (!admin.apps.length) {
    try {
        if (!fs.existsSync(configPath)) {
            console.warn(`⚠️  Firebase service account key file missing at: ${configPath}`);
            console.warn('⚠️  TELO backend is starting in DEVELOPMENT MOCK mode (Sockets will authenticate mock-token-001 or decode real client Firebase JWTs).');
            isFirebaseMock = true;
        } else {
            const serviceAccount = JSON.parse(fs.readFileSync(configPath, 'utf8'));
            admin.initializeApp({
                credential: admin.credential.cert(serviceAccount)
            });
            console.log('✅ Firebase Admin SDK successfully initialized.');
        }
    } catch (error) {
        console.error('❌ Failed to bootstrap Firebase Admin SDK:', error);
        console.warn('⚠️  Falling back to DEVELOPMENT MOCK mode.');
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

            // Real Firebase JWT decode backup for dev environments without keyfiles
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
                console.error('⚠️ Failed to decode real JWT payload in mock mode:', e);
            }
            
            throw new Error('Invalid signature / mock verification failed.');
        }
    };

export const adminDb: any = !isFirebaseMock 
    ? admin.firestore() 
    : null;

export default admin;