import { initializeApp } from 'firebase/app'
import { useEmulators } from '../emu.js'
import { getAuth, onAuthStateChanged, signInAnonymously } from 'firebase/auth'
import { getFirestore, doc, getDoc, setDoc, updateDoc, onSnapshot, serverTimestamp } from 'firebase/firestore'

// A guest only ever touches familyLinks/{code}/... The room is never read.
export class GuestStore {
  constructor(cfg, code) { this.cfg = cfg; this.code = code }

  async init() {
    this.app = initializeApp(this.cfg)
    this.auth = getAuth(this.app)
    this.db = getFirestore(this.app)
    useEmulators(this.auth, this.db)
    await new Promise((resolve) => { const un = onAuthStateChanged(this.auth, () => { un(); resolve() }) })
    if (!this.auth.currentUser) await signInAnonymously(this.auth)
    this.uid = this.auth.currentUser.uid
  }

  async getLink() {
    const s = await getDoc(doc(this.db, 'familyLinks', this.code))
    return s.exists() ? s.data() : null
  }

  async getMe() {
    const s = await getDoc(doc(this.db, 'familyLinks', this.code, 'guests', this.uid))
    return s.exists() ? { uid: this.uid, ...s.data() } : null
  }

  async join(name, avatar) {
    await setDoc(doc(this.db, 'familyLinks', this.code, 'guests', this.uid), {
      name, avatar, joinedAt: serverTimestamp(), pickCount: 0, starName: '', blocked: false, tourSeen: false, lastDeleted: '',
    })
  }

  async markTourSeen() {
    await updateDoc(doc(this.db, 'familyLinks', this.code, 'guests', this.uid), { tourSeen: true })
  }
}
