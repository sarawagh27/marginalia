import { getApp, getApps, initializeApp } from 'firebase/app'
import { GoogleAuthProvider, getAuth } from 'firebase/auth'
import {
  clearIndexedDbPersistence,
  getFirestore,
  initializeFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
  type Firestore,
} from 'firebase/firestore'
import { SIGN_OUT_KEY, signOutCleanupPending } from './storage'

const CUSTOM_AUTH_HOSTS = new Set(['read-marginalia.vercel.app'])

function resolveAuthDomain(): string {
  if (import.meta.env.VITE_FIREBASE_AUTH_DOMAIN) {
    return import.meta.env.VITE_FIREBASE_AUTH_DOMAIN
  }
  if (typeof window !== 'undefined' && CUSTOM_AUTH_HOSTS.has(window.location.hostname)) {
    return window.location.hostname
  }
  return 'marginalia-test.firebaseapp.com'
}

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY || 'AIzaSyCtJbNFPKT43LDJn4cs9lYiem6hDYeEL4U',
  authDomain: resolveAuthDomain(),
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID || 'marginalia-test',
  storageBucket:
    import.meta.env.VITE_FIREBASE_STORAGE_BUCKET || 'marginalia-test.firebasestorage.app',
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID || '885163357603',
  appId: import.meta.env.VITE_FIREBASE_APP_ID || '1:885163357603:web:c31eec0dbe9a35a0d69616',
}

export const EMAIL_LINK_STORAGE_KEY = 'marginalia.emailLinkPending'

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

/**
 * After a sign-out, delete Firestore's offline copy of that reader's data. Must run before Firestore
 * is first used. If another tab blocks it, the marker stays and the next load tries again.
 */
export async function clearSignedOutCache(timeoutMs = 3000): Promise<void> {
  if (!signOutCleanupPending()) return
  const cleared = clearIndexedDbPersistence(db)
    .then(() => localStorage.removeItem(SIGN_OUT_KEY))
    .catch(() => {})
  await Promise.race([cleared, new Promise((resolve) => setTimeout(resolve, timeoutMs))])
}
