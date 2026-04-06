import admin from 'firebase-admin';
import dotenv from 'dotenv';

dotenv.config();

let db = null;

try {
  if (process.env.FIREBASE_PROJECT_ID && process.env.FIREBASE_CLIENT_EMAIL) {
    admin.initializeApp({
      credential: admin.credential.cert({
        projectId: process.env.FIREBASE_PROJECT_ID,
        clientEmail: process.env.FIREBASE_CLIENT_EMAIL,
        privateKey: process.env.FIREBASE_PRIVATE_KEY?.replace(/\\n/g, '\n'),
      }),
    });
    db = admin.firestore();
    console.log('🔥 Firebase Admin initialized successfully (Firestore ready)');
  } else {
    console.warn('⚠️ Firebase configuration missing — proceeding without Firestore logging.');
  }
} catch (error) {
  console.error('❌ Failed to initialize Firebase:', error.message);
}

export { db, admin };
