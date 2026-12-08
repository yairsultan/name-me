// Firebase backend: Google sign-in + Firestore.
// Rooms are keyed by a short human code; swipes are keyed `${uid}_${nameId}` so a
// decision never changes identity when the name pool grows - new names simply
// appear as unseen, and nobody ever re-swipes a name they already answered.

import { initializeApp } from 'firebase/app'
import { useEmulators } from './emu.js'
import {
  getAuth, onAuthStateChanged, GoogleAuthProvider,
  signInWithPopup, signInWithRedirect, getRedirectResult,
  signInAnonymously,
} from 'firebase/auth'
import {
  getFirestore, doc, getDoc, getDocFromCache, setDoc, updateDoc, collection,
  query, onSnapshot, serverTimestamp, getDocs, writeBatch, deleteDoc, getCountFromServer,
} from 'firebase/firestore'

const SESSION_KEY = 'yesh-shem:session'

function loadSession() {
  try { return JSON.parse(localStorage.getItem(SESSION_KEY)) } catch { return null }
}
function saveSession(s) {
  if (s) localStorage.setItem(SESSION_KEY, JSON.stringify(s))
  else localStorage.removeItem(SESSION_KEY)
}

const LINK_ALPHABET = 'abcdefghjkmnpqrstuvwxyz23456789'
import { makeRevealCode, deleteRevealTree } from './reveal/revealData.js'
function makeFamilyCode() {
  const a = new Uint32Array(12)
  crypto.getRandomValues(a)
  return Array.from(a, (x) => LINK_ALPHABET[x % LINK_ALPHABET.length]).join('')
}

const CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ'
// ABC-1234: 3 letters + 4 digits (~110M codes), from the browser's secure random source.
function makeCode() {
  const a = new Uint32Array(4)
  crypto.getRandomValues(a)
  const letters = Array.from(a.slice(0, 3), (x) => CODE_ALPHABET[x % CODE_ALPHABET.length]).join('')
  return `${letters}-${String(1000 + (a[3] % 9000))}`
}

export class FirebaseStore {
  constructor(cfg) {
    this.mode = 'firebase'
    this.cfg = cfg
  }

  async init() {
    this.app = initializeApp(this.cfg)
    this.auth = getAuth(this.app)
    this.db = getFirestore(this.app)
    useEmulators(this.auth, this.db)
    // Complete a redirect sign-in if the page just came back from Google.
    try { await getRedirectResult(this.auth) } catch (e) { this.authError = e }
    // Resolve the persisted auth state once (Firebase Auth keeps the session in
    // IndexedDB, so a returning user is still signed in after a reload).
    await new Promise((resolve) => {
      const unsub = onAuthStateChanged(this.auth, () => { unsub(); resolve() })
    })
    this.authenticated = !!this.auth.currentUser
    if (!this.authenticated) { this.session = null; return }
    this.uid = this.auth.currentUser.uid
    await this._resumeRoom()
  }

  async _resumeRoom() {
    this.session = loadSession()
    if (this.session && this.session.mode === 'firebase') {
      const room = await getDoc(doc(this.db, 'rooms', this.session.roomCode))
      if (!room.exists()) this.session = null
      else this.room = { code: this.session.roomCode, ...room.data() }
    }
  }

  // Guest entry: anonymous Firebase account tied to this device's storage.
  async signInAsGuest() {
    const cred = await signInAnonymously(this.auth)
    this.uid = cred.user.uid
    this.authenticated = true
    await this._resumeRoom()
  }

  async signInWithGoogle() {
    const provider = new GoogleAuthProvider()
    try {
      const cred = await signInWithPopup(this.auth, provider)
      this.uid = cred.user.uid
      this.authenticated = true
      // Same account on a device that already had a room session: pick it back up.
      await this._resumeRoom()
    } catch (e) {
      // Popups are blocked or unsupported in some embedded browsers / PWAs:
      // fall back to a full-page redirect to Google and back.
      if (
        e.code === 'auth/popup-blocked' ||
        e.code === 'auth/operation-not-supported-in-this-environment' ||
        e.code === 'auth/web-storage-unsupported'
      ) {
        await signInWithRedirect(this.auth, provider)
        return
      }
      throw e
    }
  }

  get myName() { return this.session?.myName || '' }

  get authEmail() { return this.auth?.currentUser?.email || '' }

  // Admin: counts only. No names, swipes or matches are read (data minimisation).
  async adminStats() {
    const rooms = await getDocs(query(collection(this.db, 'rooms')))
    let couples = 0, withFamily = 0, newest = 0
    rooms.forEach((d) => {
      const x = d.data()
      if ((x.parentUids || []).length >= 2) couples++
      if (x.familyCode) withFamily++
      newest = Math.max(newest, x.createdAt?.toMillis?.() || 0)
    })
    const links = await getCountFromServer(collection(this.db, 'familyLinks'))
    return { rooms: rooms.size, couples, withFamily, links: links.data().count, newest }
  }
  get roomCode() { return this.session?.roomCode || null }
  get partnerJoined() {
    return !!(this.room && (this.room.parentUids || []).length >= 2)
  }
  get partnerName() {
    if (!this.room?.parents) return ''
    const other = Object.entries(this.room.parents).find(([uid]) => uid !== this.uid)
    return other ? other[1].name : ''
  }

  async createRoom(myName) {
    for (let attempt = 0; attempt < 5; attempt++) {
      const code = makeCode()
      const ref = doc(this.db, 'rooms', code)
      const existing = await getDoc(ref)
      if (existing.exists()) continue
      await setDoc(ref, {
        createdAt: serverTimestamp(),
        parentUids: [this.uid],
        parents: { [this.uid]: { name: myName } },
        filters: { tiers: [1, 2, 3, 4], genders: ['M', 'U'] },
      })
      this.session = { mode: 'firebase', roomCode: code, myName }
      saveSession(this.session)
      this.room = { code, parentUids: [this.uid], parents: { [this.uid]: { name: myName } }, filters: { tiers: [1, 2, 3, 4], genders: ['M', 'U'] } }
      return code
    }
    throw new Error('לא הצלחנו ליצור חדר, נסו שוב')
  }

  async joinRoom(code, myName) {
    const normalized = code.trim().toUpperCase()
    if (!/^[A-Z]{2,3}-[0-9]{4}$/.test(normalized)) throw new Error('הקוד לא נמצא, בדקו שוב')
    const ref = doc(this.db, 'rooms', normalized)
    const snap = await getDoc(ref)
    if (!snap.exists()) throw new Error('הקוד לא נמצא, בדקו שוב')
    const data = snap.data()
    const uids = data.parentUids || []
    if (uids.includes(this.uid)) {
      // rejoining from a device that lost its session
      this.session = { mode: 'firebase', roomCode: normalized, myName }
      saveSession(this.session)
      this.room = { code: normalized, ...data }
      return normalized
    }
    if (uids.length >= 2) throw new Error('החדר הזה כבר מלא - מיועד לשני הורים')
    await updateDoc(ref, {
      parentUids: [...uids, this.uid],
      [`parents.${this.uid}`]: { name: myName },
    })
    this.session = { mode: 'firebase', roomCode: normalized, myName }
    saveSession(this.session)
    this.room = { code: normalized, ...data, parentUids: [...uids, this.uid] }
    return normalized
  }

  roomRef() { return doc(this.db, 'rooms', this.session.roomCode) }

  async getSwipes() {
    const snap = await getDocs(query(collection(this.db, 'rooms', this.session.roomCode, 'swipes')))
    const mine = {}
    snap.forEach((d) => {
      const data = d.data()
      if (data.uid === this.uid) mine[data.nameId] = { decision: data.decision, at: data.at?.toMillis?.() || 0, starred: data.starred === true }
    })
    return mine
  }

  async swipe(nameId, decision, starred = false, prevDecision = null) {
    const room = ['rooms', this.session.roomCode]
    const swipesCol = collection(this.db, ...room, 'swipes')
    const data = {
      uid: this.uid, nameId, decision, at: serverTimestamp(),
      ...(starred && decision === 'like' ? { starred: true } : {}),
    }
    if (prevDecision && decision === 'pass' && prevDecision === 'like') {
      // Flipped a like to a pass on a re-swipe: the match (if any) goes with it,
      // in the same batch as the swipe overwrite (the rules require that).
      const batch = writeBatch(this.db)
      batch.set(doc(swipesCol, `${this.uid}_${nameId}`), data)
      const mref = doc(this.db, ...room, 'matches', nameId)
      let m
      try { m = await getDocFromCache(mref) } catch { m = await getDoc(mref) }
      if (m.exists()) batch.delete(mref)
      await batch.commit()
      return { matched: false }
    }
    await setDoc(doc(swipesCol, `${this.uid}_${nameId}`), data)
    if (decision !== 'like') return { matched: false }
    // Already a match: keep it (its time and ratings), do not recreate it.
    if (prevDecision === 'like') {
      const existing = await getDoc(doc(this.db, ...room, 'matches', nameId))
      if (existing.exists()) return { matched: false }
    }
    const partnerUids = (this.room?.parentUids || []).filter((u) => u !== this.uid)
    for (const partner of partnerUids) {
      // A like on a merged spelling counts as a like on the kept name.
      let theirs = null
      let via = nameId
      for (const id of [nameId, ...(this.aliases?.[nameId] || [])]) {
        const snap = await getDoc(doc(swipesCol, `${partner}_${id}`))
        if (snap.exists() && snap.data().decision === 'like') { theirs = snap; via = id; break }
      }
      if (theirs) {
        // Deterministic doc id: if both swipe in the same second, both writes
        // land on the same doc and the match is created exactly once.
        await setDoc(doc(this.db, 'rooms', this.session.roomCode, 'matches', nameId), {
          nameId, at: serverTimestamp(), by: [this.uid, partner],
          ...(via !== nameId ? { via } : {}),
          // Super-likes stay hidden until here: the match doc is the first place they surface.
          starredBy: [starred ? this.uid : null, theirs.data().starred === true ? partner : null].filter(Boolean),
        })
        return { matched: true }
      }
    }
    return { matched: false }
  }

  // Undo my own swipe. If it formed a match, the match goes in the same batch
  // (the rules only allow a match delete together with the caller's own swipe).
  async undoSwipe(nameId) {
    const room = ['rooms', this.session.roomCode]
    const batch = writeBatch(this.db)
    batch.delete(doc(this.db, ...room, 'swipes', `${this.uid}_${nameId}`))
    const mref = doc(this.db, ...room, 'matches', nameId)
    // Local cache first (the matches listener keeps it warm): no server round trip before the delete.
    let m
    try { m = await getDocFromCache(mref) } catch { m = await getDoc(mref) }
    if (m.exists()) batch.delete(mref)
    await batch.commit()
  }

  // Rating 1-5 hearts for a matched name. Writes only my own key.
  async setRating(nameId, value) {
    const v = Math.max(1, Math.min(5, Math.round(value)))
    await updateDoc(doc(this.db, 'rooms', this.session.roomCode, 'matches', nameId), { [`ratings.${this.uid}`]: v })
  }

  onMatches(cb) {
    return onSnapshot(
      query(collection(this.db, 'rooms', this.session.roomCode, 'matches')),
      (snap) => {
        const matches = []
        snap.forEach((d) => matches.push({ nameId: d.id, at: d.data().at?.toMillis?.() || Date.now(), starredBy: d.data().starredBy || [], ratings: d.data().ratings || {} }))
        matches.sort((a, b) => b.at - a.at)
        cb(matches)
      },
      (err) => console.error('matches listener failed', err)
    )
  }

  onRoom(cb) {
    return onSnapshot(this.roomRef(), (snap) => {
      if (!snap.exists() || snap.data().deleting === true) { cb({ gone: true }); return }
      this.room = { code: this.session.roomCode, ...snap.data() }
      // Order by parentUids (creator first) so both phones show the same pair order.
      const parents = this.room.parents || {}
      const uids = (this.room.parentUids || []).filter((u) => parents[u])
      const parentNames = (uids.length ? uids.map((u) => parents[u]) : Object.values(parents)).map((p) => p.name)
      const customNames = Object.values(this.room.customNames || {})
      cb({ filters: this.room.filters || { tiers: [1, 2, 3, 4], genders: ['M', 'U'] }, parentNames, customNames, familyName: this.room.familyName || '', familyCode: this.room.familyCode || '', revealCode: this.room.revealCode || '' })
    })
  }

  // Per-user flags (users/{uid}): familyTourSeen, lastSeenFamilyAt. Own doc only.
  async getUserSettings() {
    try { const s = await getDoc(doc(this.db, 'users', this.uid)); return s.exists() ? s.data() : {} } catch { return {} }
  }
  async setUserSettings(partial) {
    await setDoc(doc(this.db, 'users', this.uid), partial, { merge: true })
  }

  // Custom names live as a map on the room doc (customNames.<id>) rather than a
  // new subcollection, so they need no Firestore rule changes: members may
  // already update their room doc. Per-key dotted writes never clobber each
  // other when both parents add names at once.
  async addName(entry) {
    await updateDoc(this.roomRef(), { [`customNames.${entry.id}`]: entry })
  }

  async setFilters(filters) {
    await updateDoc(this.roomRef(), { filters })
  }

  // Family name for the liked-tab fit check: one plain string on the room
  // doc, same member-update permission as filters.
  async setFamilyName(familyName) {
    await updateDoc(this.roomRef(), { familyName })
  }

  // ---- Family link (guests recommend names; they never see the room) --------
  // The link lives in familyLinks/{code}: it holds no room code. The room only
  // points to it (rooms.familyCode), so guests can never reach the room.
  async createFamilyLink(oldCode) {
    const code = makeFamilyCode()
    const parents = this.room?.parents || {}
    const uids = (this.room?.parentUids || [this.uid])
    const parentNames = uids.map((u) => parents[u]?.name).filter(Boolean)
    const ref = doc(this.db, 'familyLinks', code)
    await setDoc(ref, {
      active: true, parentUids: [this.uid], parentNames,
      familyName: this.room?.familyName || '', createdAt: serverTimestamp(),
    })
    if (uids.length > 1) await updateDoc(ref, { parentUids: uids })
    await updateDoc(this.roomRef(), { familyCode: code })
    if (oldCode) { try { await updateDoc(doc(this.db, 'familyLinks', oldCode), { active: false }) } catch { /* already gone */ } }
    return code
  }

  // ---- Gender-reveal event (reveals/{code}); the room only points to it.
  async createReveal() {
    const code = makeRevealCode()
    const parents = this.room?.parents || {}
    const uids = (this.room?.parentUids || [this.uid])
    const parentNames = uids.map((u) => parents[u]?.name).filter(Boolean)
    const ref = doc(this.db, 'reveals', code)
    await setDoc(ref, { closed: false, parentUids: [this.uid], parentNames, createdAt: serverTimestamp() })
    if (uids.length > 1) await updateDoc(ref, { parentUids: uids })
    await updateDoc(this.roomRef(), { revealCode: code })
    return code
  }

  async deleteReveal(code) {
    await deleteRevealTree(this.db, code)
    await updateDoc(this.roomRef(), { revealCode: '' })
  }

  async revokeFamilyLink(code) {
    await updateDoc(doc(this.db, 'familyLinks', code), { active: false })
  }

  // Live link state. Also lets the creating parent add the partner to the link
  // when the partner joined the room after the link was made.
  onFamilyLink(code, cb) {
    return onSnapshot(doc(this.db, 'familyLinks', code), (snap) => {
      if (!snap.exists()) { cb(null); return }
      const data = snap.data()
      cb({ code, ...data })
      const roomUids = this.room?.parentUids || []
      if ((data.parentUids || []).includes(this.uid) && roomUids.some((u) => !(data.parentUids || []).includes(u))) {
        updateDoc(snap.ref, { parentUids: roomUids }).catch(console.error)
      }
    }, () => cb(null))
  }

  // Delete the whole room and everything under it, plus the family link tree
  // and my settings doc. Marks the room "deleting" first (the rules let either
  // parent delete the room's swipes/matches only then), so an interrupted run
  // can simply be started again.
  async deleteRoomAndData() {
    const roomRef = this.roomRef()
    this.selfDeleting = true
    await updateDoc(roomRef, { deleting: true })
    const chunked = async (refs) => {
      for (let i = 0; i < refs.length; i += 400) {
        const batch = writeBatch(this.db)
        refs.slice(i, i + 400).forEach((r) => batch.delete(r))
        await batch.commit()
      }
    }
    const famCode = this.room?.familyCode
    if (famCode) {
      for (const sub of ['picks', 'guests']) {
        const snap = await getDocs(collection(this.db, 'familyLinks', famCode, sub))
        await chunked(snap.docs.map((d) => d.ref))
      }
      try { await deleteDoc(doc(this.db, 'familyLinks', famCode)) } catch (e) { console.error(e) }
    }
    const revCode = this.room?.revealCode
    if (revCode) { try { await deleteRevealTree(this.db, revCode) } catch (e) { console.error(e) } }
    for (const sub of ['matches', 'swipes']) {
      const snap = await getDocs(collection(roomRef, sub))
      await chunked(snap.docs.map((d) => d.ref))
    }
    await deleteDoc(roomRef)
    try { await deleteDoc(doc(this.db, 'users', this.uid)) } catch { /* nothing stored */ }
    await this.leave()
  }

  async leave() {
    saveSession(null)
    this.session = null
  }
}
