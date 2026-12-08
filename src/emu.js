// Test builds only (VITE_EMU=1): point the app at the local Firebase emulators.
// In production builds this whole branch is removed.
import { connectAuthEmulator } from 'firebase/auth'
import { connectFirestoreEmulator } from 'firebase/firestore'
export function useEmulators(auth, db) {
  if (import.meta.env.VITE_EMU) {
    connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true })
    connectFirestoreEmulator(db, '127.0.0.1', 8085)
  }
}
