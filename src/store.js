// Data layer: one interface, two backends.
// - FirebaseStore: Google sign-in + Firestore, shared state between both parents.
// - LocalStore: localStorage demo mode so the UI works before Firebase is configured.

const SESSION_KEY = 'yesh-shem:session'

export function loadSession() {
  try { return JSON.parse(localStorage.getItem(SESSION_KEY)) } catch { return null }
}

function saveSession(s) {
  if (s) localStorage.setItem(SESSION_KEY, JSON.stringify(s))
  else localStorage.removeItem(SESSION_KEY)
}

export async function createStore() {
  let cfg = null
  try {
    cfg = await fetch('./firebase-config.json', { cache: 'no-store' }).then((r) => r.json())
  } catch { /* fall through to local mode */ }
  if (cfg && cfg.apiKey && cfg.projectId) {
    try {
      const { FirebaseStore } = await import('./storeFirebase.js')
      const store = new FirebaseStore(cfg)
      await store.init()
      return store
    } catch (err) {
      console.error('Firebase init failed, falling back to local mode', err)
    }
  }
  const store = new LocalStore()
  await store.init()
  return store
}

// ---------------------------------------------------------------------------
// Local demo backend (single device, no partner). Lets the UI run before the
// Firebase project exists. Everything it stores stays on this device.
// ---------------------------------------------------------------------------
class LocalStore {
  constructor() {
    this.mode = 'local'
    this.roomCode = 'DEMO'
    this.partnerJoined = false
    this._matchListeners = []
    this._roomListeners = []
    this.uid = 'me'
    this.matches = JSON.parse(localStorage.getItem('yesh-shem:local-matches') || '[]') // demo/testing seed
  }

  async init() {
    const s = loadSession()
    this.session = s && s.mode === 'local' ? s : null
    this.swipes = JSON.parse(localStorage.getItem('yesh-shem:local-swipes') || '{}')
  }

  get myName() { return this.session?.myName || '' }

  async createRoom(myName) {
    this.session = { mode: 'local', myName }
    saveSession(this.session)
    return this.roomCode
  }

  async joinRoom(code, myName) {
    throw new Error('מצב הדגמה לא תומך בחיבור זוג - צריך חדר Firebase')
  }

  onFamilyLink() { return () => {} }

  async getSwipes() { return { ...this.swipes } }

  async swipe(nameId, decision, starred = false, prevDecision = null) {
    this.swipes[nameId] = { decision, at: Date.now(), starred: starred && decision === 'like' }
    localStorage.setItem('yesh-shem:local-swipes', JSON.stringify(this.swipes))
    if (prevDecision === 'like' && decision === 'pass') {
      this.matches = this.matches.filter((m) => m.nameId !== nameId)
      localStorage.setItem('yesh-shem:local-matches', JSON.stringify(this.matches))
      this._matchListeners.forEach((f) => f([...this.matches]))
    }
    return { matched: false } // no partner in demo mode
  }

  async undoSwipe(nameId) {
    delete this.swipes[nameId]
    localStorage.setItem('yesh-shem:local-swipes', JSON.stringify(this.swipes))
  }

  async setRating(nameId, value) {
    const m = this.matches.find((x) => x.nameId === nameId)
    if (!m) return
    m.ratings = { ...(m.ratings || {}), [this.uid]: value }
    localStorage.setItem('yesh-shem:local-matches', JSON.stringify(this.matches))
    this._matchListeners.forEach((f) => f([...this.matches]))
  }

  onMatches(cb) {
    this._matchListeners.push(cb)
    cb(this.matches)
    return () => { this._matchListeners = this._matchListeners.filter((f) => f !== cb) }
  }

  onRoom(cb) {
    this._roomListeners.push(cb)
    cb(this._roomState())
    return () => { this._roomListeners = this._roomListeners.filter((f) => f !== cb) }
  }

  _roomState() {
    const filters = JSON.parse(localStorage.getItem('yesh-shem:local-filters') || 'null') || { tiers: [1, 2, 3, 4], genders: ['M', 'U'] }
    const customNames = JSON.parse(localStorage.getItem('yesh-shem:local-custom') || '[]')
    const familyName = localStorage.getItem('yesh-shem:local-familyname') || ''
    return { filters, parentNames: [this.myName], customNames, familyName }
  }

  async addName(entry) {
    const list = JSON.parse(localStorage.getItem('yesh-shem:local-custom') || '[]')
    list.push(entry)
    localStorage.setItem('yesh-shem:local-custom', JSON.stringify(list))
    this._roomListeners.forEach((cb) => cb(this._roomState()))
  }

  async setFilters(filters) {
    localStorage.setItem('yesh-shem:local-filters', JSON.stringify(filters))
    this._roomListeners.forEach((cb) => cb(this._roomState()))
  }

  async setFamilyName(familyName) {
    if (familyName) localStorage.setItem('yesh-shem:local-familyname', familyName)
    else localStorage.removeItem('yesh-shem:local-familyname')
    this._roomListeners.forEach((cb) => cb(this._roomState()))
  }

  async deleteRoomAndData() {
    for (const k of ['swipes', 'filters', 'matches', 'familyname']) localStorage.removeItem('yesh-shem:local-' + k)
    await this.leave()
  }

  async leave() {
    saveSession(null)
    localStorage.removeItem('yesh-shem:local-swipes')
    localStorage.removeItem('yesh-shem:local-filters')
  }
}
