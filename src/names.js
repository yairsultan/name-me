// Name pool loading and filtering. The pool is a static JSON generated from
// Israeli CBS birth-name data (see public/names.json for provenance).
// Adding names later = appending entries with fresh ids; swipe history is keyed
// by id, so existing decisions are untouched.

export const TIER_LABELS = { 1: 'נפוץ מאוד', 2: 'נפוץ', 3: 'בינוני', 4: 'נדיר' }
export const GENDER_LABELS = { M: 'בן', U: 'ניטרלי' }

let cache = null

export async function loadNames() {
  if (cache) return cache
  const res = await fetch('./names.json', { cache: 'no-store' })
  if (!res.ok) throw new Error('לא הצלחנו לטעון את מאגר השמות')
  const data = await res.json()
  cache = data.names
  return cache
}

export function filterPool(names, swipes, filters) {
  const tiers = filters?.tiers?.length ? filters.tiers : [1, 2, 3, 4]
  const gender = filters?.gender || 'all'
  return names.filter((n) => {
    if (swipes[n.id]) return false
    if (!tiers.includes(n.popularityTier)) return false
    if (gender !== 'all' && n.gender !== gender) return false
    return true
  })
}

export function totalInFilter(names, filters) {
  const tiers = filters?.tiers?.length ? filters.tiers : [1, 2, 3, 4]
  const gender = filters?.gender || 'all'
  return names.filter((n) => tiers.includes(n.popularityTier) && (gender === 'all' || n.gender === gender)).length
}
