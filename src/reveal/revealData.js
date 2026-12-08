// Gender-reveal party event: data helpers. Tree: reveals/{code}/people|sugs|hearts.
// The baby's real gender is never stored anywhere.
import {
  doc, collection, onSnapshot, getDoc, setDoc, deleteDoc, getDocs, writeBatch, updateDoc, serverTimestamp,
} from 'firebase/firestore'

export const MAX_PERSON = 24
export const MAX_NAME = 30
const ALPHABET = 'abcdefghjkmnpqrstuvwxyz23456789'
export function makeRevealCode() {
  const a = new Uint32Array(12); crypto.getRandomValues(a)
  return Array.from(a, (x) => ALPHABET[x % ALPHABET.length]).join('')
}
export const revealUrl = (code) => `${window.location.origin}${window.location.pathname}?reveal=${code}`
export function revealInviteText(code, parentNames) {
  const who = parentNames && parentNames.length ? parentNames.join(' ו') : 'ההורים'
  return `${who} מזמינים אתכם למסיבת החשיפה 🎉\nמנחשים בן או בת, מציעים שמות ונותנים לבבות. מספיק שם אחד כדי להיכנס.\n${revealUrl(code)}`
}
export const revealWhatsappUrl = (code, parentNames) => `https://wa.me/?text=${encodeURIComponent(revealInviteText(code, parentNames))}`

// Display text: trimmed, inner spaces collapsed, length-limited.
export const cleanText = (s, max) => String(s || '').replace(/\s+/g, ' ').trim().slice(0, max)
// Key: same person / same name regardless of case, spacing, niqqud or punctuation.
export function normKey(s) {
  return String(s || '').normalize('NFKC').replace(/[\u0591-\u05C7]/g, '').toLowerCase()
    .replace(/[\s'"`´’‘׳״.,\-_\/\\!?()]/g, '').slice(0, 40)
}

export function listenReveal(db, code, on) {
  const out = { people: [], sugs: [], hearts: [] }
  const mk = (sub) => onSnapshot(collection(db, 'reveals', code, sub), (snap) => {
    out[sub] = snap.docs.map((d) => ({ id: d.id, ...d.data(), at: d.data().at?.toMillis?.() || 0 }))
    on({ ...out })
  }, (e) => console.error('reveal listener', sub, e))
  const offs = ['people', 'sugs', 'hearts'].map(mk)
  return () => offs.forEach((f) => f())
}

export async function joinPerson(db, code, name) {
  const display = cleanText(name, MAX_PERSON)
  const key = normKey(display)
  if (!key) return null
  const ref = doc(db, 'reveals', code, 'people', key)
  const snap = await getDoc(ref)
  if (!snap.exists()) await setDoc(ref, { key, name: display, guess: '', at: serverTimestamp() })
  return { key, name: snap.exists() ? snap.data().name : display }
}

export const setGuess = (db, code, me, guess) =>
  setDoc(doc(db, 'reveals', code, 'people', me.key), { key: me.key, name: me.name, guess, at: serverTimestamp() })

export async function addSuggestion(db, code, me, rawName, gender) {
  const name = cleanText(rawName, MAX_NAME)
  const key = normKey(name)
  if (!key) return { ok: false, why: 'empty' }
  const ref = doc(db, 'reveals', code, 'sugs', key)
  if ((await getDoc(ref)).exists()) return { ok: false, why: 'dup', key }
  await setDoc(ref, { key, name, gender, by: me.name, byKey: me.key, at: serverTimestamp() })
  return { ok: true, key }
}

export const toggleHeart = (db, code, me, skey, on) => {
  const ref = doc(db, 'reveals', code, 'hearts', `${skey}_${me.key}`)
  return on ? deleteDoc(ref) : setDoc(ref, { skey, pkey: me.key, pname: me.name, at: serverTimestamp() })
}

// Parent moderation: remove a suggestion with its hearts.
export async function removeSuggestion(db, code, skey, hearts) {
  const b = writeBatch(db)
  hearts.filter((h) => h.skey === skey).forEach((h) => b.delete(doc(db, 'reveals', code, 'hearts', h.id)))
  b.delete(doc(db, 'reveals', code, 'sugs', skey))
  await b.commit()
}

export const setClosed = (db, code, closed) => updateDoc(doc(db, 'reveals', code), { closed })

// Delete the whole event (children first, in chunks). Used by "delete event" and room delete.
export async function deleteRevealTree(db, code) {
  for (const sub of ['hearts', 'sugs', 'people']) {
    const snap = await getDocs(collection(db, 'reveals', code, sub))
    for (let i = 0; i < snap.docs.length; i += 400) {
      const b = writeBatch(db)
      snap.docs.slice(i, i + 400).forEach((d) => b.delete(d.ref))
      await b.commit()
    }
  }
  await deleteDoc(doc(db, 'reveals', code))
}

// Ranking: hearts desc, then oldest first. tab: all | boy | girl ("both" counts in both).
export function rank(sugs, hearts, tab) {
  const by = {}
  hearts.forEach((h) => { (by[h.skey] ||= []).push(h.pname) })
  return sugs
    .filter((s) => tab === 'all' || s.gender === 'both' || s.gender === tab)
    .map((s) => ({ ...s, hearters: (by[s.key] || []).sort((a, b) => a.localeCompare(b, 'he')), count: (by[s.key] || []).length }))
    .sort((a, b) => b.count - a.count || a.at - b.at || a.name.localeCompare(b.name, 'he'))
}
