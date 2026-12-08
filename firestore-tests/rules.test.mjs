import { initializeTestEnvironment, assertFails, assertSucceeds } from '@firebase/rules-unit-testing';
import { doc, getDoc, getDocs, setDoc, updateDoc, deleteDoc, collection, writeBatch } from 'firebase/firestore';
import fs from 'fs';
import test from 'node:test';
const env = await initializeTestEnvironment({ projectId: 'demo-test', firestore: { rules: fs.readFileSync('../firestore.rules', 'utf8'), host: '127.0.0.1', port: 8085 } });
const G = 'gcode123456';
const RV = 'revcode123456';
const cache = new Map();
const db = (u, tok) => { const k = u + JSON.stringify(tok || {}); if (!cache.has(k)) cache.set(k, env.authenticatedContext(u, tok).firestore()); return cache.get(k); };
const P1 = 'p1', P2 = 'p2', GU1 = 'g1', GU2 = 'g2', OUT = 'outsider', P3 = 'pOther';
async function seed() {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async ctx => {
    const d = ctx.firestore();
    await setDoc(doc(d, 'rooms/AB-1234'), { parentUids: [P1, P2], familyCode: G });
    await setDoc(doc(d, 'rooms/AB-1234/swipes/p1_נועם'), { uid: P1, nameId: 'נועם', decision: 'like' });
    await setDoc(doc(d, 'rooms/AB-1234/matches/נועם'), { starredBy: [], ratings: { p1: 5 } });
    await setDoc(doc(d, 'rooms/ZZ-0000'), { parentUids: [P3] });
    await setDoc(doc(d, 'familyLinks/' + G), { active: true, parentUids: [P1, P2], parentNames: ['יאיר', 'עמית'], familyName: 'סולטן' });
    await setDoc(doc(d, `familyLinks/${G}/guests/g1`), { name: 'סבתא', avatar: '👵', joinedAt: 1, pickCount: 1, starName: '', blocked: false });
    await setDoc(doc(d, `familyLinks/${G}/guests/g2`), { name: 'דודו', avatar: '👨', joinedAt: 2, pickCount: 1, starName: '', blocked: false });
    await setDoc(doc(d, `familyLinks/${G}/picks/g1_נועם`), { uid: GU1, nameId: 'נועם', starred: false, at: 1 });
    await setDoc(doc(d, `familyLinks/${G}/picks/g2_אורי`), { uid: GU2, nameId: 'אורי', starred: false, at: 2 });
    await setDoc(doc(d, 'reveals/' + RV), { closed: false, parentUids: [P1, P2], parentNames: ['יאיר', 'עמית'] });
    await setDoc(doc(d, `reveals/${RV}/people/דנה`), { key: 'דנה', name: 'דנה', guess: 'girl' });
    await setDoc(doc(d, `reveals/${RV}/sugs/מאיה`), { key: 'מאיה', name: 'מאיה', gender: 'girl', by: 'דנה', byKey: 'דנה' });
    await setDoc(doc(d, `reveals/${RV}/hearts/מאיה_דנה`), { skey: 'מאיה', pkey: 'דנה', pname: 'דנה' });
    await setDoc(doc(d, 'familyLinks/otherlink0001'), { active: true, parentUids: [P3] });
    await setDoc(doc(d, 'familyLinks/otherlink0001/guests/gx'), { name: 'x', avatar: 'x', joinedAt: 1, pickCount: 0, starName: '', blocked: false });
  });
}
const t = (name, fn) => test(name, async () => { await seed(); await fn(); });
const pick = (g, id, nm, extra = {}) => doc(g, `familyLinks/${G}/picks/${id}_${nm}`);
const gdoc = (d, id) => doc(d, `familyLinks/${G}/guests/${id}`);

// ---- privacy: guests cannot reach parents' data
t('guest cannot get swipes', async () => assertFails(getDoc(doc(db(GU1), 'rooms/AB-1234/swipes/p1_נועם'))));
t('guest cannot list swipes', async () => assertFails(getDocs(collection(db(GU1), 'rooms/AB-1234/swipes'))));
t('guest cannot get or list matches', async () => { await assertFails(getDoc(doc(db(GU1), 'rooms/AB-1234/matches/נועם'))); await assertFails(getDocs(collection(db(GU1), 'rooms/AB-1234/matches'))); });
t('guest cannot write ratings', async () => assertFails(updateDoc(doc(db(GU1), 'rooms/AB-1234/matches/נועם'), { ratings: { p1: 5, g1: 5 } })));
t('guest cannot write swipes into a room', async () => assertFails(setDoc(doc(db(GU1), 'rooms/AB-1234/swipes/g1_נועם'), { uid: GU1, nameId: 'נועם', decision: 'like' })));
t('guest cannot add self to parentUids', async () => assertFails(updateDoc(doc(db(GU1), 'rooms/AB-1234'), { parentUids: [P1, GU1] })));
t('guest cannot change room doc', async () => assertFails(updateDoc(doc(db(GU1), 'rooms/AB-1234'), { familyName: 'x' })));
t('link doc has no room code', async () => { const s = await assertSucceeds(getDoc(doc(db(GU1), 'familyLinks/' + G))); const d = s.data(); if ('roomCode' in d || 'roomId' in d || JSON.stringify(d).includes('AB-1234')) throw new Error('leak'); });
t('nobody can list familyLinks', async () => assertFails(getDocs(collection(db(P1), 'familyLinks'))));
t('guest cannot read another link tree', async () => { await assertFails(getDocs(collection(db(GU1), 'familyLinks/otherlink0001/guests'))); await assertFails(getDocs(collection(db(GU1), 'familyLinks/otherlink0001/picks'))); });
t('parent of another room cannot read this tree', async () => { await assertFails(getDocs(collection(db(P3), `familyLinks/${G}/picks`))); await assertFails(getDocs(collection(db(P3), `familyLinks/${G}/guests`))); });
t('outsider (no guest doc) cannot read picks/guests', async () => { await assertFails(getDocs(collection(db(OUT), `familyLinks/${G}/picks`))); await assertFails(getDocs(collection(db(OUT), `familyLinks/${G}/guests`))); });
t('unauthenticated cannot read link', async () => assertFails(getDoc(doc(env.unauthenticatedContext().firestore(), 'familyLinks/' + G))));
t('non-parent signed-in cannot write swipes in room (rule tightening)', async () => assertFails(setDoc(doc(db(OUT), 'rooms/AB-1234/swipes/outsider_x'), { uid: OUT, nameId: 'x', decision: 'like' })));
// ---- regression: existing parent flow
t('parent can create swipe, read swipes/matches, rate', async () => {
  await assertSucceeds(setDoc(doc(db(P1), 'rooms/AB-1234/swipes/p1_אורי'), { uid: P1, nameId: 'אורי', decision: 'like' }));
  await assertSucceeds(getDocs(collection(db(P2), 'rooms/AB-1234/swipes')));
  await assertSucceeds(getDoc(doc(db(P2), 'rooms/AB-1234/matches/נועם')));
  await assertSucceeds(updateDoc(doc(db(P2), 'rooms/AB-1234/matches/נועם'), { ratings: { p1: 5, p2: 4 } }));
  await assertFails(updateDoc(doc(db(P2), 'rooms/AB-1234/matches/נועם'), { ratings: { p1: 1, p2: 4 } }));
  await assertFails(updateDoc(doc(db(P2), 'rooms/AB-1234/matches/נועם'), { ratings: { p1: 5, p2: 9 } }));
});
t('swipe as another uid still fails', async () => assertFails(setDoc(doc(db(P1), 'rooms/AB-1234/swipes/p2_x'), { uid: P2, nameId: 'x', decision: 'like' })));
t('room create/join/list rules unchanged', async () => {
  await assertSucceeds(setDoc(doc(db('newp'), 'rooms/NE-1111'), { parentUids: ['newp'] }));
  await assertFails(setDoc(doc(db('newp'), 'rooms/NE-2222'), { parentUids: ['someoneelse'] }));
  await assertSucceeds(updateDoc(doc(db('joiner'), 'rooms/NE-1111'), { parentUids: ['newp', 'joiner'] }));
  await assertFails(updateDoc(doc(db('third'), 'rooms/NE-1111'), { parentUids: ['newp', 'joiner', 'third'] }));
  await assertFails(getDocs(collection(db(P1), 'rooms')));
  await assertSucceeds(getDoc(doc(db('anyone'), 'rooms/AB-1234')));
});
// ---- link management
t('parent creates link; others cannot take it over', async () => {
  await assertSucceeds(setDoc(doc(db('newp'), 'familyLinks/abcdefghij12'), { active: true, parentUids: ['newp'], parentNames: ['a'], familyName: 'x' }));
  await assertFails(setDoc(doc(db('newp'), 'familyLinks/short'), { active: true, parentUids: ['newp'] }));
  await assertFails(setDoc(doc(db('newp'), 'familyLinks/abcdefghij34'), { active: true, parentUids: ['someoneelse'] }));
  await assertFails(setDoc(doc(db('newp'), 'familyLinks/abcdefghij56'), { active: true, parentUids: ['newp'], roomCode: 'AB-1234' }));
  await assertFails(updateDoc(doc(db(GU1), 'familyLinks/' + G), { parentUids: [P1, P2, GU1] }));
  await assertFails(updateDoc(doc(db(GU1), 'familyLinks/' + G), { active: false }));
  await assertFails(updateDoc(doc(db(P3), 'familyLinks/' + G), { active: false }));
});
t('parent can revoke, and revoke blocks guests', async () => {
  await assertSucceeds(updateDoc(doc(db(P1), 'familyLinks/' + G), { active: false }));
  await assertFails(setDoc(gdoc(db('newg'), 'newg'), { name: 'n', avatar: 'a', joinedAt: 5, pickCount: 0, starName: '', blocked: false }));
  const b = writeBatch(db(GU1)); b.set(pick(db(GU1), 'g1', 'ים'), { uid: GU1, nameId: 'ים', starred: false, at: 5 }); b.update(gdoc(db(GU1), 'g1'), { pickCount: 2 }); await assertFails(b.commit());
  await assertSucceeds(getDocs(collection(db(P1), `familyLinks/${G}/picks`)));
});
t('parent cannot be shrunk; parent can add partner', async () => {
  await assertFails(updateDoc(doc(db(P1), 'familyLinks/' + G), { parentUids: [P1] }));
  await assertSucceeds(setDoc(doc(db('np'), 'familyLinks/abcdefghij12'), { active: true, parentUids: ['np'] }));
  await assertSucceeds(updateDoc(doc(db('np'), 'familyLinks/abcdefghij12'), { parentUids: ['np', 'np2'] }));
  await assertFails(updateDoc(doc(db('np'), 'familyLinks/abcdefghij12'), { parentUids: ['np', 'np2', 'np3'] }));
});
// ---- guest join
t('guest joins with valid doc only', async () => {
  const ok = { name: 'סבתא רחל', avatar: '👵', joinedAt: 5, pickCount: 0, starName: '', blocked: false };
  await assertSucceeds(setDoc(gdoc(db('new1'), 'new1'), ok));
  await assertFails(setDoc(gdoc(db('new2'), 'someone'), ok)); // other uid
  await assertFails(setDoc(gdoc(db('new3'), 'new3'), { ...ok, name: 'x'.repeat(31) }));
  await assertFails(setDoc(gdoc(db('new4'), 'new4'), { ...ok, name: '' }));
  await assertFails(setDoc(gdoc(db('new5'), 'new5'), { ...ok, pickCount: 5 }));
  await assertFails(setDoc(gdoc(db(P1), P1), ok));
  await assertFails(setDoc(gdoc(db('new6'), 'new6'), { ...ok, admin: true }));
});
t('guest can read guests and picks, parents too', async () => {
  await assertSucceeds(getDocs(collection(db(GU1), `familyLinks/${G}/guests`)));
  await assertSucceeds(getDocs(collection(db(GU1), `familyLinks/${G}/picks`)));
  await assertSucceeds(getDocs(collection(db(P2), `familyLinks/${G}/picks`)));
});
// ---- picks
t('guest creates own pick with paired counter', async () => {
  const b = writeBatch(db(GU1)); b.set(pick(db(GU1), 'g1', 'אורי'), { uid: GU1, nameId: 'אורי', starred: false, at: 5 }); b.update(gdoc(db(GU1), 'g1'), { pickCount: 2 }); await assertSucceeds(b.commit());
});
t('pick without counter bump fails; as other uid fails; wrong id fails', async () => {
  await assertFails(setDoc(pick(db(GU1), 'g1', 'ים'), { uid: GU1, nameId: 'ים', starred: false, at: 5 }));
  const b = writeBatch(db(GU1)); b.set(pick(db(GU1), 'g2', 'ים'), { uid: GU2, nameId: 'ים', starred: false, at: 5 }); b.update(gdoc(db(GU1), 'g1'), { pickCount: 2 }); await assertFails(b.commit());
  const c = writeBatch(db(GU1)); c.set(doc(db(GU1), `familyLinks/${G}/picks/g1_other`), { uid: GU1, nameId: 'ים', starred: false, at: 5 }); c.update(gdoc(db(GU1), 'g1'), { pickCount: 2 }); await assertFails(c.commit());
  const d = writeBatch(db(GU1)); d.set(pick(db(GU1), 'g1', 'ים'), { uid: GU1, nameId: 'ים', starred: false, at: 5, extra: 1 }); d.update(gdoc(db(GU1), 'g1'), { pickCount: 2 }); await assertFails(d.commit());
});
t('outsider without guest doc cannot pick', async () => {
  const b = writeBatch(db(OUT)); b.set(doc(db(OUT), `familyLinks/${G}/picks/outsider_ים`), { uid: OUT, nameId: 'ים', starred: false, at: 5 }); await assertFails(b.commit());
});
t('cap: 10 picks, 11th fails; star allows one extra', async () => {
  await env.withSecurityRulesDisabled(async ctx => { await setDoc(gdoc(ctx.firestore(), 'g1'), { name: 'סבתא', avatar: '👵', joinedAt: 1, pickCount: 10, starName: '', blocked: false }); });
  const b = writeBatch(db(GU1)); b.set(pick(db(GU1), 'g1', 'עוד'), { uid: GU1, nameId: 'עוד', starred: false, at: 5 }); b.update(gdoc(db(GU1), 'g1'), { pickCount: 11 }); await assertFails(b.commit());
  const c = writeBatch(db(GU1)); c.set(pick(db(GU1), 'g1', 'כוכב'), { uid: GU1, nameId: 'כוכב', starred: true, at: 5 }); c.update(gdoc(db(GU1), 'g1'), { pickCount: 11, starName: 'כוכב' }); await assertSucceeds(c.commit());
  const d = writeBatch(db(GU1)); d.set(pick(db(GU1), 'g1', 'עוד2'), { uid: GU1, nameId: 'עוד2', starred: false, at: 6 }); d.update(gdoc(db(GU1), 'g1'), { pickCount: 12, starName: 'כוכב' }); await assertFails(d.commit());
});
t('guest cannot lower own counter without deleting a pick', async () => {
  await assertFails(updateDoc(gdoc(db(GU1), 'g1'), { pickCount: 0 }));
  await assertFails(updateDoc(gdoc(db(GU1), 'g1'), { pickCount: 0, lastDeleted: 'נועם' }));
});
t('guest deletes own pick with paired counter (undo)', async () => {
  const b = writeBatch(db(GU1)); b.delete(pick(db(GU1), 'g1', 'נועם')); b.update(gdoc(db(GU1), 'g1'), { pickCount: 0, lastDeleted: 'נועם' }); await assertSucceeds(b.commit());
});
t('guest cannot delete another guest pick, nor unpaired own', async () => {
  await assertFails(deleteDoc(pick(db(GU1), 'g2', 'אורי')));
  await assertFails(deleteDoc(pick(db(GU1), 'g1', 'נועם')));
  const b = writeBatch(db(GU1)); b.delete(pick(db(GU1), 'g2', 'אורי')); b.update(gdoc(db(GU1), 'g1'), { pickCount: 0, lastDeleted: 'אורי' }); await assertFails(b.commit());
});
t('star: set, move, cannot star unpicked or two names', async () => {
  const b = writeBatch(db(GU1)); b.update(pick(db(GU1), 'g1', 'נועם'), { starred: true }); b.update(gdoc(db(GU1), 'g1'), { starName: 'נועם' }); await assertSucceeds(b.commit());
  await assertFails(updateDoc(gdoc(db(GU2), 'g2'), { starName: 'לאבחירה' }));
  await assertFails(updateDoc(pick(db(GU2), 'g2', 'אורי'), { starred: true }));
  await assertFails(updateDoc(pick(db(GU1), 'g1', 'נועם'), { uid: GU2 }));
});
t('blocked guest cannot write; parent blocks and unblocks; guest cannot unblock self', async () => {
  await assertSucceeds(updateDoc(gdoc(db(P1), 'g1'), { blocked: true }));
  const b = writeBatch(db(GU1)); b.set(pick(db(GU1), 'g1', 'ים'), { uid: GU1, nameId: 'ים', starred: false, at: 5 }); b.update(gdoc(db(GU1), 'g1'), { pickCount: 2 }); await assertFails(b.commit());
  await assertFails(updateDoc(gdoc(db(GU1), 'g1'), { blocked: false }));
  await assertFails(updateDoc(gdoc(db(GU1), 'g1'), { name: 'new' }));
  await assertSucceeds(updateDoc(gdoc(db(P1), 'g1'), { blocked: false }));
});
t('guest cannot block others, change counter of others, or self-delete via parent powers', async () => {
  await assertFails(updateDoc(gdoc(db(GU1), 'g2'), { blocked: true }));
  await assertFails(updateDoc(gdoc(db(GU1), 'g2'), { name: 'hack' }));
  await assertFails(deleteDoc(gdoc(db(GU1), 'g2')));
  await assertFails(deleteDoc(gdoc(db(GU1), 'g1')));
});
// ---- parent moderation
t('parent deletes any pick, resets counter; delete all of one guest', async () => {
  await assertSucceeds(deleteDoc(pick(db(P1), 'g2', 'אורי')));
  await assertSucceeds(updateDoc(gdoc(db(P2), 'g2'), { pickCount: 0 }));
  await assertSucceeds(deleteDoc(pick(db(P2), 'g1', 'נועם')));
  await assertSucceeds(deleteDoc(gdoc(db(P2), 'g1')));
});
t('other-room parent cannot delete or block', async () => {
  await assertFails(deleteDoc(pick(db(P3), 'g2', 'אורי')));
  await assertFails(updateDoc(gdoc(db(P3), 'g1'), { blocked: true }));
  await assertFails(deleteDoc(gdoc(db(P3), 'g1')));
});
t('parent cannot create picks (parents use the room deck)', async () => {
  const b = writeBatch(db(P1)); b.set(pick(db(P1), 'p1', 'ים'), { uid: P1, nameId: 'ים', starred: false, at: 5 }); await assertFails(b.commit());
});
// ---- users / tour flag
t('tour flag: own doc only', async () => {
  await assertSucceeds(setDoc(doc(db(P1), 'users/p1'), { familyTourSeen: true }));
  await assertSucceeds(getDoc(doc(db(P1), 'users/p1')));
  await assertFails(getDoc(doc(db(P2), 'users/p1')));
  await assertFails(setDoc(doc(db(P2), 'users/p1'), { familyTourSeen: true }));
  await assertFails(setDoc(doc(db(P1), 'users/p1'), { admin: true }));
});
t('admin can list rooms and links, others cannot', async () => {
  const a = db('adm', { email: 'yair.sultanv@gmail.com', email_verified: true });
  await assertSucceeds(getDocs(collection(a, 'rooms')));
  await assertSucceeds(getDocs(collection(a, 'familyLinks')));
  await assertFails(getDocs(collection(a, 'rooms/AB-1234/swipes')));
  await assertFails(getDocs(collection(db('fake', { email: 'yair.sultanv@gmail.com', email_verified: false }), 'rooms')));
});
// ---- undo (swipe + match delete)
t('undo: parent deletes own swipe; not the partner\'s; guests/outsiders cannot', async () => {
  await assertSucceeds(deleteDoc(doc(db(P1), 'rooms/AB-1234/swipes/p1_נועם')));
  await env.withSecurityRulesDisabled(async ctx => { await setDoc(doc(ctx.firestore(), 'rooms/AB-1234/swipes/p2_נועם'), { uid: P2, nameId: 'נועם', decision: 'like' }); });
  await assertFails(deleteDoc(doc(db(P1), 'rooms/AB-1234/swipes/p2_נועם')));
  await assertFails(deleteDoc(doc(db(GU1), 'rooms/AB-1234/swipes/p2_נועם')));
  await assertFails(deleteDoc(doc(db(OUT), 'rooms/AB-1234/swipes/p2_נועם')));
  await assertFails(deleteDoc(doc(db(P3), 'rooms/AB-1234/swipes/p2_נועם')));
});
t('undo: match deleted only together with own swipe', async () => {
  await assertFails(deleteDoc(doc(db(P1), 'rooms/AB-1234/matches/נועם')));
  const b = writeBatch(db(P1)); b.delete(doc(db(P1), 'rooms/AB-1234/swipes/p1_נועם')); b.delete(doc(db(P1), 'rooms/AB-1234/matches/נועם')); await assertSucceeds(b.commit());
});
t('undo: match delete by guest, outsider, other-room parent, or alongside partner swipe fails', async () => {
  await env.withSecurityRulesDisabled(async ctx => { await setDoc(doc(ctx.firestore(), 'rooms/AB-1234/swipes/p2_נועם'), { uid: P2, nameId: 'נועם', decision: 'like' }); });
  for (const u of [GU1, OUT, P3]) { const b = writeBatch(db(u)); b.delete(doc(db(u), 'rooms/AB-1234/matches/נועם')); await assertFails(b.commit()); }
  // P1 has a swipe doc, but deleting a match while keeping own swipe fails
  await assertFails(deleteDoc(doc(db(P1), 'rooms/AB-1234/matches/נועם')));
  // P2 deletes match with own swipe deleted: allowed (it is P2's own undo)
  const b = writeBatch(db(P2)); b.delete(doc(db(P2), 'rooms/AB-1234/swipes/p2_נועם')); b.delete(doc(db(P2), 'rooms/AB-1234/matches/נועם')); await assertSucceeds(b.commit());
});
t('undo: delete of a match that has no own swipe fails', async () => {
  await env.withSecurityRulesDisabled(async ctx => { await setDoc(doc(ctx.firestore(), 'rooms/AB-1234/matches/ים'), { nameId: 'ים' }); });
  const b = writeBatch(db(P1)); b.delete(doc(db(P1), 'rooms/AB-1234/matches/ים')); await assertFails(b.commit());
});
// ---- start over (overwrite own swipe; flip like->pass removes match)
t('restart: parent overwrites own swipe; not partner\'s; guest/outsider cannot', async () => {
  const sw = (u, id, dec) => setDoc(doc(db(u), 'rooms/AB-1234/swipes/' + id + '_נועם'), { uid: u, nameId: 'נועם', decision: dec });
  await assertSucceeds(sw(P1, 'p1', 'pass'));
  await env.withSecurityRulesDisabled(async ctx => { await setDoc(doc(ctx.firestore(), 'rooms/AB-1234/swipes/p2_נועם'), { uid: P2, nameId: 'נועם', decision: 'like' }); });
  await assertFails(setDoc(doc(db(P1), 'rooms/AB-1234/swipes/p2_נועם'), { uid: P1, nameId: 'נועם', decision: 'pass' }));
  await assertFails(setDoc(doc(db(P1), 'rooms/AB-1234/swipes/p2_נועם'), { uid: P2, nameId: 'נועם', decision: 'pass' }));
  for (const u of [GU1, OUT, P3]) await assertFails(sw(u, 'p2', 'pass'));
  await assertFails(setDoc(doc(db(P1), 'rooms/AB-1234/swipes/p1_נועם'), { uid: P1, nameId: 'ים', decision: 'pass' }));
});
t('restart: like flipped to pass may delete the match in the same batch only', async () => {
  await assertFails(deleteDoc(doc(db(P1), 'rooms/AB-1234/matches/נועם')));
  const keep = writeBatch(db(P1)); keep.set(doc(db(P1), 'rooms/AB-1234/swipes/p1_נועם'), { uid: P1, nameId: 'נועם', decision: 'like' }); keep.delete(doc(db(P1), 'rooms/AB-1234/matches/נועם')); await assertFails(keep.commit());
  const b = writeBatch(db(P1)); b.set(doc(db(P1), 'rooms/AB-1234/swipes/p1_נועם'), { uid: P1, nameId: 'נועם', decision: 'pass' }); b.delete(doc(db(P1), 'rooms/AB-1234/matches/נועם')); await assertSucceeds(b.commit());
});
t('restart: guest/outsider cannot use the flip to delete a match', async () => {
  for (const u of [GU1, OUT, P3]) { const b = writeBatch(db(u)); b.set(doc(db(u), 'rooms/AB-1234/swipes/' + u + '_נועם'), { uid: u, nameId: 'נועם', decision: 'pass' }); b.delete(doc(db(u), 'rooms/AB-1234/matches/נועם')); await assertFails(b.commit()); }
});
// ---- custom (new) names proposed by guests
const cpick = (nm, extra = {}) => ({ uid: GU1, nameId: nm, starred: false, at: 5, custom: true, ...extra });
const cbatch = async (nm, counts, extra) => { const b = writeBatch(db(GU1)); b.set(pick(db(GU1), 'g1', nm), cpick(nm, extra)); b.update(gdoc(db(GU1), 'g1'), counts); return b.commit(); };
t('custom: guest adds a new name with both counters', async () => { await assertSucceeds(cbatch('מיכאלה', { pickCount: 2, customCount: 1 })); });
t('custom: without customCount bump fails; pool pick may not bump it', async () => {
  await assertFails(cbatch('מיכאלה', { pickCount: 2 }));
  const b = writeBatch(db(GU1)); b.set(pick(db(GU1), 'g1', 'אורי'), { uid: GU1, nameId: 'אורי', starred: false, at: 5 }); b.update(gdoc(db(GU1), 'g1'), { pickCount: 2, customCount: 1 }); await assertFails(b.commit());
});
t('custom: bad names fail (latin, digits, 1 letter, 21 letters, spaces, nikud)', async () => {
  for (const nm of ['abc', 'דני1', 'א', 'א'.repeat(21), 'דנה לי', 'דָּנה']) await assertFails(cbatch(nm, { pickCount: 2, customCount: 1 }));
  await assertSucceeds(cbatch('א'.repeat(20), { pickCount: 2, customCount: 1 }));
});
t('custom: max 3 new names per guest', async () => {
  await env.withSecurityRulesDisabled(async ctx => { await setDoc(gdoc(ctx.firestore(), 'g1'), { name: 'סבתא', avatar: '👵', joinedAt: 1, pickCount: 4, starName: '', blocked: false, customCount: 3 }); });
  await assertFails(cbatch('מיכאלה', { pickCount: 5, customCount: 4 }));
});
t('custom: guest cannot lower customCount; parent can reset it', async () => {
  await env.withSecurityRulesDisabled(async ctx => { await setDoc(gdoc(ctx.firestore(), 'g1'), { name: 'סבתא', avatar: '👵', joinedAt: 1, pickCount: 1, starName: '', blocked: false, customCount: 2 }); });
  await assertFails(updateDoc(gdoc(db(GU1), 'g1'), { customCount: 0 }));
  await assertSucceeds(updateDoc(gdoc(db(P1), 'g1'), { customCount: 0 }));
  await assertFails(updateDoc(gdoc(db(P1), 'g1'), { customCount: 4 }));
});
t('custom: join with customCount 0 ok, 3 fails; outsiders cannot add custom', async () => {
  const ok = { name: 'חדש', avatar: '🦊', joinedAt: 1, pickCount: 0, starName: '', blocked: false, tourSeen: false, lastDeleted: '' };
  await assertSucceeds(setDoc(gdoc(db('newg'), 'newg'), { ...ok, customCount: 0 }));
  await assertFails(setDoc(gdoc(db('newg2'), 'newg2'), { ...ok, customCount: 3 }));
  const b = writeBatch(db(OUT)); b.set(doc(db(OUT), `familyLinks/${G}/picks/outsider_מיכאלה`), { uid: OUT, nameId: 'מיכאלה', starred: false, at: 5, custom: true }); await assertFails(b.commit());
});
test.after(() => env.cleanup());

// ---- hardening bundle (Dec 5)
const R = 'rooms/AB-1234';
t('room: no arbitrary fields on update, members only edit allowed fields', async () => {
  await assertSucceeds(updateDoc(doc(db(P1), R), { familyName: 'סולטן' }));
  await assertSucceeds(updateDoc(doc(db(P2), R), { 'customNames.c_1': { id: 'c_1' } }));
  await assertSucceeds(updateDoc(doc(db(P1), R), { filters: { tiers: [1] } }));
  await assertFails(updateDoc(doc(db(P1), R), { evil: 'x' }));
  await assertFails(updateDoc(doc(db(P1), R), { familyName: 'x'.repeat(41) }));
  await assertFails(updateDoc(doc(db(P1), R), { createdAt: 5 }));
  await assertFails(updateDoc(doc(db(P1), R), { parentUids: [P1] }));
});
t('room: join adds only parentUids+own parents entry, only when there is space', async () => {
  await assertSucceeds(setDoc(doc(db('newp'), 'rooms/NEW-1111'), { parentUids: ['newp'], parents: { newp: { name: 'a' } }, filters: {}, createdAt: 1 }));
  await assertFails(updateDoc(doc(db('joiner'), 'rooms/NEW-1111'), { parentUids: ['newp', 'joiner'], familyName: 'hijack' }));
  await assertSucceeds(updateDoc(doc(db('joiner'), 'rooms/NEW-1111'), { parentUids: ['newp', 'joiner'], 'parents.joiner': { name: 'b' } }));
  await assertFails(updateDoc(doc(db('third'), 'rooms/NEW-1111'), { parentUids: ['newp', 'joiner', 'third'] }));
  await assertFails(updateDoc(doc(db('third'), 'rooms/NEW-1111'), { parentUids: ['third', 'joiner'] }));
});
t('room: create needs code format and allowed fields', async () => {
  await assertFails(setDoc(doc(db('newp'), 'rooms/bad'), { parentUids: ['newp'] }));
  await assertFails(setDoc(doc(db('newp'), 'rooms/AB-1111'), { parentUids: ['newp'], evil: 1 }));
  await assertSucceeds(setDoc(doc(db('newp'), 'rooms/ABC-2222'), { parentUids: ['newp'] }));
});
t('swipe: id must be uid_nameId, decision like/pass, only known fields', async () => {
  const s = (id, d) => setDoc(doc(db(P1), `${R}/swipes/${id}`), d);
  await assertSucceeds(s('p1_אורי', { uid: P1, nameId: 'אורי', decision: 'pass', at: 1, starred: false }));
  await assertFails(s('p1_other', { uid: P1, nameId: 'אורי', decision: 'like' }));
  await assertFails(s('p1_אורי', { uid: P1, nameId: 'אורי', decision: 'maybe' }));
  await assertFails(s('p1_אורי', { uid: P1, nameId: 'אורי', decision: 'like', evil: 1 }));
  await assertSucceeds(s('p1_נועם', { uid: P1, nameId: 'נועם', decision: 'pass' })); // start over (update)
});
const likeBoth = async (a, b) => env.withSecurityRulesDisabled(async ctx => {
  const d = ctx.firestore();
  if (a) await setDoc(doc(d, `${R}/swipes/p1_${a}`), { uid: P1, nameId: a, decision: 'like' });
  if (b) await setDoc(doc(d, `${R}/swipes/p2_${b}`), { uid: P2, nameId: b, decision: 'like' });
});
t('match: needs both likes', async () => {
  await likeBoth('שיינא', null);
  await assertFails(setDoc(doc(db(P1), `${R}/matches/שיינא`), { nameId: 'שיינא', at: 1, by: [P1, P2], starredBy: [] }));
  await likeBoth(null, 'שיינא');
  await assertSucceeds(setDoc(doc(db(P1), `${R}/matches/שיינא`), { nameId: 'שיינא', at: 1, by: [P1, P2], starredBy: [] }));
});
t('match: via alias like counts, wrong via or extra fields fail', async () => {
  await likeBoth('שיינא', 'שיינה');
  await assertFails(setDoc(doc(db(P1), `${R}/matches/שיינא`), { nameId: 'שיינא', at: 1, by: [P1, P2], starredBy: [] }));
  await assertFails(setDoc(doc(db(P1), `${R}/matches/שיינא`), { nameId: 'שיינא', at: 1, by: [P1, P2], starredBy: [], via: 'אחר' }));
  await assertFails(setDoc(doc(db(P1), `${R}/matches/שיינא`), { nameId: 'שיינא', at: 1, by: [P1, P2], starredBy: [], via: 'שיינה', evil: 1 }));
  await assertSucceeds(setDoc(doc(db(P1), `${R}/matches/שיינא`), { nameId: 'שיינא', at: 1, by: [P1, P2], starredBy: [], via: 'שיינה' }));
});
t('match: cannot claim someone else as creator or a non-member partner', async () => {
  await likeBoth('x1', 'x1');
  await assertFails(setDoc(doc(db(P1), `${R}/matches/x1`), { nameId: 'x1', at: 1, by: [P2, P1], starredBy: [] }));
  await assertFails(setDoc(doc(db(P1), `${R}/matches/x1`), { nameId: 'x1', at: 1, by: [P1, OUT], starredBy: [] }));
});
t('familyLink: shape and createdAt immutable', async () => {
  await assertSucceeds(updateDoc(doc(db(P1), 'familyLinks/' + G), { familyName: 'כהן' }));
  await assertFails(updateDoc(doc(db(P1), 'familyLinks/' + G), { familyName: 'x'.repeat(41) }));
  await assertFails(updateDoc(doc(db(P1), 'familyLinks/' + G), { parentNames: ['a', 'b', 'c'] }));
  await assertFails(updateDoc(doc(db(P1), 'familyLinks/' + G), { active: 'yes' }));
  await assertFails(updateDoc(doc(db(P1), 'familyLinks/' + G), { createdAt: 7 }));
});

// ---- delete room and data + admin counts
const ADMIN = { email: 'yair.sultanv@gmail.com', email_verified: true };
t('delete room: needs deleting flag; partner swipes/matches deletable only then', async () => {
  await assertFails(deleteDoc(doc(db(P1), R)));
  await assertFails(deleteDoc(doc(db(P2), `${R}/swipes/p1_נועם`)));
  await assertFails(updateDoc(doc(db(OUT), R), { deleting: true }));
  await assertSucceeds(updateDoc(doc(db(P2), R), { deleting: true }));
  await assertFails(deleteDoc(doc(db(OUT), `${R}/swipes/p1_נועם`)));
  await assertSucceeds(deleteDoc(doc(db(P2), `${R}/swipes/p1_נועם`)));
  await assertSucceeds(deleteDoc(doc(db(P2), `${R}/matches/נועם`)));
  await assertFails(deleteDoc(doc(db(OUT), R)));
  await assertSucceeds(deleteDoc(doc(db(P2), R)));
});
t('family link tree is deletable by a parent (picks, guests, link)', async () => {
  await assertSucceeds(deleteDoc(doc(db(P1), `familyLinks/${G}/picks/g1_נועם`)));
  await assertSucceeds(deleteDoc(doc(db(P1), `familyLinks/${G}/guests/g1`)));
  await assertSucceeds(deleteDoc(doc(db(P1), 'familyLinks/' + G)));
  await assertFails(deleteDoc(doc(db(OUT), 'familyLinks/otherlink0001')));
});
t('users doc: own delete only', async () => {
  await assertSucceeds(setDoc(doc(db(P1), 'users/p1'), { familyTourSeen: true }));
  await assertFails(deleteDoc(doc(db(P2), 'users/p1')));
  await assertSucceeds(deleteDoc(doc(db(P1), 'users/p1')));
});
t('admin: lists rooms, no longer reads swipes or matches', async () => {
  await assertSucceeds(getDocs(collection(db('adm', ADMIN), 'rooms')));
  await assertFails(getDocs(collection(db('adm', ADMIN), `${R}/swipes`)));
  await assertFails(getDocs(collection(db('adm', ADMIN), `${R}/matches`)));
});

// ---- gender reveal event
const rp = (k) => doc(db(GU1), `reveals/${RV}/people/${k}`);
const rs = (k) => doc(db(GU1), `reveals/${RV}/sugs/${k}`);
const rh = (k) => doc(db(GU1), `reveals/${RV}/hearts/${k}`);
t('reveal: anyone signed in with the code reads event, people, sugs, hearts', async () => {
  await assertSucceeds(getDoc(doc(db(OUT), 'reveals/' + RV)));
  await assertSucceeds(getDocs(collection(db(OUT), `reveals/${RV}/people`)));
  await assertSucceeds(getDocs(collection(db(OUT), `reveals/${RV}/sugs`)));
  await assertSucceeds(getDocs(collection(db(OUT), `reveals/${RV}/hearts`)));
});
t('reveal: unauthenticated cannot read', async () => assertFails(getDoc(doc(env.unauthenticatedContext().firestore(), 'reveals/' + RV))));
t('reveal: nobody but admin lists events', async () => assertFails(getDocs(collection(db(P1), 'reveals'))));
t('reveal: parent creates event, partner added after, stranger cannot create for others', async () => {
  await assertSucceeds(setDoc(doc(db('np'), 'reveals/newevent12345'), { closed: false, parentUids: ['np'], parentNames: ['א'] }));
  await assertSucceeds(updateDoc(doc(db('np'), 'reveals/newevent12345'), { parentUids: ['np', 'np2'] }));
  await assertFails(setDoc(doc(db('np'), 'reveals/newevent99999'), { closed: false, parentUids: ['someone'] }));
  await assertFails(setDoc(doc(db('np'), 'reveals/short'), { closed: false, parentUids: ['np'] }));
  await assertFails(setDoc(doc(db('np'), 'reveals/newevent55555'), { closed: false, parentUids: ['np'], babyGender: 'girl' }));
});
t('reveal: only parents close, reopen, delete the event; guests cannot take over', async () => {
  await assertFails(updateDoc(doc(db(GU1), 'reveals/' + RV), { closed: true }));
  await assertFails(updateDoc(doc(db(GU1), 'reveals/' + RV), { parentUids: [P1, P2, GU1] }));
  await assertFails(deleteDoc(doc(db(GU1), 'reveals/' + RV)));
  await assertSucceeds(updateDoc(doc(db(P1), 'reveals/' + RV), { closed: true }));
  await assertSucceeds(updateDoc(doc(db(P2), 'reveals/' + RV), { closed: false }));
  await assertFails(updateDoc(doc(db(P1), 'reveals/' + RV), { parentUids: [P1] }));
  await assertFails(updateDoc(doc(db(P1), 'reveals/' + RV), { realGender: 'boy' }));
  await assertSucceeds(deleteDoc(doc(db(P1), 'reveals/' + RV)));
});
t('reveal: join by name, guess, change, cancel', async () => {
  await assertSucceeds(setDoc(rp('סבתא'), { key: 'סבתא', name: 'סבתא', guess: '' }));
  await assertSucceeds(setDoc(rp('סבתא'), { key: 'סבתא', name: 'סבתא', guess: 'boy' }));
  await assertSucceeds(setDoc(rp('סבתא'), { key: 'סבתא', name: 'סבתא', guess: 'girl' }));
  await assertSucceeds(setDoc(rp('סבתא'), { key: 'סבתא', name: 'סבתא', guess: '' }));
});
t('reveal: people shape is enforced', async () => {
  await assertFails(setDoc(rp('x'), { key: 'x', name: '', guess: '' }));
  await assertFails(setDoc(rp('x'), { key: 'x', name: 'a'.repeat(25), guess: '' }));
  await assertFails(setDoc(rp('x'), { key: 'y', name: 'x', guess: '' }));
  await assertFails(setDoc(rp('x'), { key: 'x', name: 'x', guess: 'maybe' }));
  await assertFails(setDoc(rp('x'), { key: 'x', name: 'x', guess: '', secret: 1 }));
  await assertFails(setDoc(rp('a'.repeat(41)), { key: 'a'.repeat(41), name: 'x', guess: '' }));
});
t('reveal: suggest a name; shape, duplicate-id and unknown person rules', async () => {
  await assertSucceeds(setDoc(rp('סבתא'), { key: 'סבתא', name: 'סבתא', guess: '' }));
  await assertSucceeds(setDoc(rs('אורי'), { key: 'אורי', name: 'אורי', gender: 'boy', by: 'סבתא', byKey: 'סבתא' }));
  await assertFails(setDoc(rs('x1'), { key: 'x1', name: 'x1', gender: 'alien', by: 'סבתא', byKey: 'סבתא' }));
  await assertFails(setDoc(rs('x2'), { key: 'x2', name: 'a'.repeat(31), gender: 'boy', by: 'סבתא', byKey: 'סבתא' }));
  await assertFails(setDoc(rs('x3'), { key: 'x4', name: 'x3', gender: 'boy', by: 'סבתא', byKey: 'סבתא' }));
  await assertFails(setDoc(rs('x5'), { key: 'x5', name: 'x5', gender: 'both', by: 'ghost', byKey: 'ghost' }));
  await assertFails(setDoc(rs('x6'), { key: 'x6', name: 'x6', gender: 'both', by: 'סבתא', byKey: 'סבתא', trueGender: 'boy' }));
});
t('reveal: suggestions are never edited or deleted by guests', async () => {
  await assertFails(setDoc(rs('מאיה'), { key: 'מאיה', name: 'מאיה', gender: 'boy', by: 'דנה', byKey: 'דנה' }));
  await assertFails(deleteDoc(rs('מאיה')));
  await assertSucceeds(deleteDoc(doc(db(P1), `reveals/${RV}/sugs/מאיה`)));
});
t('reveal: one heart per person per name, toggle, id must match', async () => {
  await assertSucceeds(setDoc(rp('סבתא'), { key: 'סבתא', name: 'סבתא', guess: '' }));
  await assertSucceeds(setDoc(rh('מאיה_סבתא'), { skey: 'מאיה', pkey: 'סבתא', pname: 'סבתא' }));
  await assertSucceeds(deleteDoc(rh('מאיה_סבתא')));
  await assertFails(setDoc(rh('whatever'), { skey: 'מאיה', pkey: 'סבתא', pname: 'סבתא' }));
  await assertFails(setDoc(rh('אין_סבתא'), { skey: 'אין', pkey: 'סבתא', pname: 'סבתא' }));
  await assertFails(setDoc(rh('מאיה_רוח'), { skey: 'מאיה', pkey: 'רוח', pname: 'רוח' }));
});
t('reveal: closed event is read-only for guests, parents can still clean up', async () => {
  await env.withSecurityRulesDisabled(async (c) => { await updateDoc(doc(c.firestore(), 'reveals/' + RV), { closed: true }); });
  await assertFails(setDoc(rp('דנה'), { key: 'דנה', name: 'דנה', guess: 'boy' }));
  await assertFails(setDoc(rs('חדש'), { key: 'חדש', name: 'חדש', gender: 'boy', by: 'דנה', byKey: 'דנה' }));
  await assertFails(deleteDoc(rh('מאיה_דנה')));
  await assertSucceeds(getDocs(collection(db(GU1), `reveals/${RV}/hearts`)));
  await assertSucceeds(deleteDoc(doc(db(P1), `reveals/${RV}/hearts/מאיה_דנה`)));
  await assertSucceeds(deleteDoc(doc(db(P2), `reveals/${RV}/people/דנה`)));
});
t('reveal: parents of another room cannot moderate this event', async () => {
  await assertFails(deleteDoc(doc(db(P3), `reveals/${RV}/sugs/מאיה`)));
  await assertFails(deleteDoc(doc(db(P3), 'reveals/' + RV)));
});
t('reveal: room points to its event with revealCode only; other room fields still locked', async () => {
  await assertSucceeds(updateDoc(doc(db(P1), 'rooms/AB-1234'), { revealCode: R }));
  await assertFails(updateDoc(doc(db(GU1), 'rooms/AB-1234'), { revealCode: 'hack' }));
  await assertFails(updateDoc(doc(db(P1), 'rooms/AB-1234'), { revealCode: 'a'.repeat(41) }));
  await assertFails(updateDoc(doc(db(P1), 'rooms/AB-1234'), { revealCode: 5 }));
});
t('reveal: event data does not expose room data (no room code in event)', async () => {
  const s = await assertSucceeds(getDoc(doc(db(GU1), 'reveals/' + RV))); if (JSON.stringify(s.data()).includes('AB-1234')) throw new Error('leak');
  await assertFails(getDoc(doc(db(GU1), 'rooms/AB-1234/swipes/p1_נועם')));
});
