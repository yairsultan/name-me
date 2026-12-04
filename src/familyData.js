// Shared Firestore helpers for the family tree (familyLinks/{code}/guests|picks).
// Used by the guest app and by the parents' family table. Rules decide who may
// do what; nothing here is trusted for privacy.
import {
  doc, collection, onSnapshot, writeBatch, query, getDocs, where,
} from 'firebase/firestore'

export function listenFamily(db, code, onGuests, onPicks) {
  const u1 = onSnapshot(collection(db, 'familyLinks', code, 'guests'), (snap) => {
    const g = []
    snap.forEach((d) => g.push({ uid: d.id, ...d.data() }))
    onGuests(g)
  }, (e) => console.error('guests listener', e))
  const u2 = onSnapshot(collection(db, 'familyLinks', code, 'picks'), (snap) => {
    const p = []
    snap.forEach((d) => p.push({ id: d.id, ...d.data(), at: d.data().at?.toMillis?.() || 0 }))
    onPicks(p)
  }, (e) => console.error('picks listener', e))
  return () => { u1(); u2() }
}

// Parent: delete one pick and keep the guest counter in step.
export async function parentDeletePick(db, code, guest, pick) {
  const b = writeBatch(db)
  b.delete(doc(db, 'familyLinks', code, 'picks', pick.id))
  const upd = { pickCount: Math.max(0, (guest.pickCount || 0) - 1), lastDeleted: pick.nameId }
  if (guest.starName === pick.nameId) upd.starName = ''
  b.update(doc(db, 'familyLinks', code, 'guests', guest.uid), upd)
  await b.commit()
}

export async function parentDeleteGuestPicks(db, code, guest, picks) {
  const b = writeBatch(db)
  picks.filter((p) => p.uid === guest.uid).forEach((p) => b.delete(doc(db, 'familyLinks', code, 'picks', p.id)))
  b.update(doc(db, 'familyLinks', code, 'guests', guest.uid), { pickCount: 0, starName: '', lastDeleted: '' })
  await b.commit()
}

export async function parentBlockGuest(db, code, guest, blocked) {
  const b = writeBatch(db)
  b.update(doc(db, 'familyLinks', code, 'guests', guest.uid), { blocked })
  await b.commit()
}

export async function parentRemoveGuest(db, code, guest, picks) {
  const b = writeBatch(db)
  picks.filter((p) => p.uid === guest.uid).forEach((p) => b.delete(doc(db, 'familyLinks', code, 'picks', p.id)))
  b.delete(doc(db, 'familyLinks', code, 'guests', guest.uid))
  await b.commit()
}

// Guest: add a pick (batch with the counter). A star is the guest's one favourite.
export async function guestPick(db, code, uid, guest, nameId, starred, custom = false) {
  const b = writeBatch(db)
  b.set(doc(db, 'familyLinks', code, 'picks', `${uid}_${nameId}`), { uid, nameId, starred, at: new Date(), ...(custom ? { custom: true } : {}) })
  const upd = { pickCount: (guest.pickCount || 0) + 1 }
  if (custom) upd.customCount = (guest.customCount || 0) + 1
  if (starred) upd.starName = nameId
  b.update(doc(db, 'familyLinks', code, 'guests', uid), upd)
  await b.commit()
}

export async function guestUnpick(db, code, uid, guest, nameId) {
  const b = writeBatch(db)
  b.delete(doc(db, 'familyLinks', code, 'picks', `${uid}_${nameId}`))
  const upd = { pickCount: Math.max(0, (guest.pickCount || 0) - 1), lastDeleted: nameId }
  if (guest.starName === nameId) upd.starName = ''
  b.update(doc(db, 'familyLinks', code, 'guests', uid), upd)
  await b.commit()
}

// Group picks by name: who recommended it, how many stars.
export function tallyPicks(picks, guests) {
  const gmap = Object.fromEntries(guests.map((g) => [g.uid, g]))
  const by = new Map()
  for (const p of picks) {
    const g = gmap[p.uid]
    if (!g) continue
    if (!by.has(p.nameId)) by.set(p.nameId, { nameId: p.nameId, recs: [], stars: 0, custom: false, at: 0 })
    const e = by.get(p.nameId)
    e.recs.push({ pick: p, guest: g })
    if (p.starred) e.stars += 1
    if (p.custom) e.custom = true
    e.at = Math.max(e.at, p.at || 0)
  }
  return [...by.values()].sort((a, b) => b.recs.length - a.recs.length || b.stars - a.stars || b.at - a.at)
}
