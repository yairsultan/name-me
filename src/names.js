import { adaptiveOrder, decodeVectors } from './adaptive.js'
// Meanings UI is hidden until the meanings data is regenerated from better
// sources. Data loading and code paths stay intact; only rendering is gated.
export const SHOW_MEANINGS = false

// Name pool loading and filtering. The pool is a static JSON generated from
// Israeli CBS birth-name data (see public/names.json for provenance).
// Adding names later = appending entries with fresh ids; swipe history is keyed
// by id, so existing decisions are untouched.

export const TIER_LABELS = { 1: 'נפוץ מאוד', 2: 'נפוץ', 3: 'בינוני', 4: 'נדיר' }
export const GENDER_LABELS = { M: 'בן', F: 'בת', U: 'יוניסקס' }
// Gender filter: a multi-select over the three name genders (M/U/F), at least
// one on. Stored on the room as filters.genders. Rooms created before this
// stored a single mode in filters.gender; genderSet() maps those so existing
// rooms keep their meaning: 'all'/'boys' -> M+U, 'girls' -> F+U, 'surprise' -> all.
export const GENDER_ORDER = ['M', 'U', 'F']
export function genderSet(filters) {
  const g = filters?.genders
  if (Array.isArray(g) && g.length) return g.filter((x) => GENDER_ORDER.includes(x))
  const legacy = filters?.gender
  if (legacy === 'girls') return ['F', 'U']
  if (legacy === 'surprise') return ['M', 'U', 'F']
  return ['M', 'U']
}
export function genderProgressLabel(filters) {
  const set = genderSet(filters)
  if (set.length === 3) return 'הפתעה - בן, בת ויוניסקס'
  const names = GENDER_ORDER.filter((x) => set.includes(x)).map((x) => ({ M: 'בן', U: 'יוניסקס', F: 'בת' }[x]))
  return `שמות ל${names.join(' ו')}`
}
export const STYLES = ['מקראי', 'מודרני', 'בינלאומי', 'טבע', 'נוסטלגי']
export const SYL_OPTIONS = [{ key: 1, label: 'הברה אחת' }, { key: 2, label: '2 הברות' }, { key: 3, label: '3 ויותר' }]
export const ORDER_LABELS = { adaptive: 'מותאם לי', popularity: 'לפי פופולריות', random: 'אקראי', alpha: 'מא״ב עד ת״א' }

let cache = null
let vectors = new Map()
export const getVectors = () => vectors

export async function loadNames() {
  if (cache) return cache
  const res = await fetch('./names.json', { cache: 'no-store' })
  if (!res.ok) throw new Error('לא הצלחנו לטעון את מאגר השמות')
  const data = await res.json()
  // Authored metadata: syllable count + style tags (public/name-meta.json).
  let meta = {}
  try {
    const mres = await fetch('./name-meta.json', { cache: 'no-store' })
    if (mres.ok) meta = await mres.json()
  } catch { /* metadata is optional; filters just match nothing extra */ }
  // Authored meaning + fun fact (public/name-about.json), only where known.
  let about = {}
  try {
    const ares = await fetch('./name-about.json', { cache: 'no-store' })
    if (ares.ok) about = await ares.json()
  } catch { /* optional */ }
  // Per-name vectors for the adaptive order (optional: without them it falls back to random).
  try {
    const vres = await fetch('./name-vectors.json', { cache: 'force-cache' })
    if (vres.ok) vectors = decodeVectors(await vres.json())
  } catch { /* optional */ }
  cache = data.names.map((n) => ({ ...n, syl: meta[n.id]?.syl || 0, styles: meta[n.id]?.styles || [], about: about[n.id] || null }))
  return cache
}

// One matcher for pool and totals. Names the parents typed in are exempt from
// everything except gender: they have no CBS tier or authored tags, and the
// parent who typed one clearly wants to see it.
export function matchesFilters(n, filters) {
  const tiers = filters?.tiers?.length ? filters.tiers : [1, 2, 3, 4]
  if (n.hidden) return false // merged spelling variant: resolves by id, never shown in the deck
  if (!genderSet(filters).includes(n.gender)) return false
  if (n.custom === true) return true
  if (!tiers.includes(n.popularityTier)) return false
  const styles = filters?.styles || []
  if (styles.length && !n.styles.some((x) => styles.includes(x))) return false
  const syl = filters?.syl || []
  if (syl.length && !syl.includes(Math.min(n.syl, 3))) return false
  const letters = filters?.letters || []
  if (letters.length && !letters.includes(n.letter)) return false
  return true
}

// restartAt: after a "start over", names swiped before that moment are shown again.
export function filterPool(names, swipes, filters, restartAt = 0) {
  return names.filter((n) => (!swipes[n.id] || (swipes[n.id].at || 0) < restartAt) && matchesFilters(n, filters))
}

export function totalInFilter(names, filters) {
  return names.filter((n) => matchesFilters(n, filters)).length
}

// --- display order ---
// Seeded PRNG so "random" is stable: reshuffling mid-session would make
// unseen cards jump around. The seed is the room code, so both parents get
// the same shuffled order and can refer to "the card you're on".
function hashSeed(str) {
  let h = 1779033703
  for (let i = 0; i < str.length; i++) {
    h = Math.imul(h ^ str.charCodeAt(i), 3432918353)
    h = (h << 13) | (h >>> 19)
  }
  return h >>> 0
}

export function normalizeName(s) {
  // strip nikud/cantillation and punctuation so 'דָּוִד' and 'דוד' compare equal
  return s.replace(/[\u0591-\u05C7]/g, '').replace(/[\s"'\u05F3\u05F4-]/g, '').trim()
}

export function makeCustomEntry(name, gender, by) {
  const id = `c_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`
  return { id, name: name.trim(), gender, by: by || '', at: Date.now() }
}

// Turn stored custom entries into pool names (same shape as the CBS names).
export function customToName(e) {
  return { id: e.id, name: e.name, gender: e.gender, custom: true, by: e.by, at: e.at, popularityTier: 0, popularityRank: null, born2024: 0 }
}

export function orderPool(pool, order, seedStr = '', swipes = {}) {
  // Names the parents typed in go first in every order, oldest first.
  const custom = pool.filter((n) => n.custom).sort((a, b) => a.at - b.at)
  const rest = orderRest(pool.filter((n) => !n.custom), order, seedStr, swipes)
  return [...custom, ...rest]
}

function orderRest(pool, order, seedStr, swipes) {
  if (order === 'adaptive') return adaptiveOrder(pool, swipes, vectors, seedStr)
  if (order === 'alpha') return [...pool].sort((a, b) => a.name.localeCompare(b.name, 'he'))
  if (order === 'random') {
    // Sort by a per-name hash key instead of shuffling: a Fisher-Yates
    // shuffle of the *filtered* pool changes completely when a swiped card
    // is removed, so the pre-rendered back card was not the card that came
    // up next. Hash keys keep every unseen card's relative order fixed.
    return [...pool].sort((a, b) => hashSeed(seedStr + '|' + a.id) - hashSeed(seedStr + '|' + b.id))
  }
  return pool // 'popularity' = source order, already sorted by CBS rank
}

// A swipe on a merged spelling counts as a swipe on the kept name.
export function withAliasSwipes(names, swipes) {
  if (!swipes) return swipes
  let out = swipes
  for (const n of names) {
    if (!n.aka || swipes[n.id]) continue
    const hit = n.aka.map((a) => swipes[a]).find(Boolean)
    if (hit) { if (out === swipes) out = { ...swipes }; out[n.id] = hit }
  }
  return out
}
