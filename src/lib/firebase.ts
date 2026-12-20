import { getApp, getApps, initializeApp } from 'firebase/app'
import { GoogleAuthProvider, getAuth } from 'firebase/auth'
import {
  getFirestore,
  initializeFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
  type Firestore,
} from 'firebase/firestore'

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY || 'AIzaSyCtJbNFPKT43LDJn4cs9lYiem6hDYeEL4U',
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN || 'marginalia-test.firebaseapp.com',
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID || 'marginalia-test',
  storageBucket:
    import.meta.env.VITE_FIREBASE_STORAGE_BUCKET || 'marginalia-test.firebasestorage.app',
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID || '885163357603',
  appId: import.meta.env.VITE_FIREBASE_APP_ID || '1:885163357603:web:c31eec0dbe9a35a0d69616',
}

export const firebaseConfigured = Boolean(
  firebaseConfig.apiKey && firebaseConfig.projectId && firebaseConfig.appId,
)

export const app = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig)
export const auth = getAuth(app)
export const googleProvider = new GoogleAuthProvider()

function initDb(): Firestore {
  if (typeof window !== 'undefined' && typeof indexedDB !== 'undefined') {
    try {
      return initializeFirestore(app, {
        localCache: persistentLocalCache({
          tabManager: persistentMultipleTabManager(),
        }),
      })
    } catch {
      // Already initialized or persistence unsupported in this context
    }
  }
  return getFirestore(app)
}

export const db = initDb()
