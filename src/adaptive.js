// Adaptive "מותאם לי" order. Pure functions, no I/O, shared by the app and
// the synthetic test harness (scripts/sim.mjs).
//
// Each name has a vector (public/name-vectors.json). A parent's taste vector is
// the recency-weighted sum of liked vectors minus a smaller multiple of
// rejected vectors. Unseen names are ranked by similarity to that taste plus a
// fixed per-name noise term, so the order is stable between swipes, and a
// slice of names ignores taste entirely (exploration).

export const PARAMS = {
  rejectWeight: 0.6, // a pass says less than a like
  decay: 0.97, // per swipe, newer swipes count more
  rampSwipes: 20, // taste strength reaches 1 after this many swipes
  tasteGain: 3.2, // how strongly standardised similarity beats the noise
  exploreShare: 0.15, // names that ignore taste (kept always)
}

function hash01(str) {
  let h = 2166136261
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619) }
  h ^= h >>> 15; h = Math.imul(h, 2246822519); h ^= h >>> 13
  return ((h >>> 0) + 0.5) / 4294967296
}
const gumbel = (u) => -Math.log(-Math.log(u))

// vecs: Map id -> Float32Array (unit length). swipes: {id: {decision, at}}.
export function tasteVector(swipes, vecs, p = PARAMS) {
  const hist = Object.entries(swipes)
    .filter(([id]) => vecs.has(id))
    .sort((a, b) => (a[1].at || 0) - (b[1].at || 0))
  if (!hist.length) return { taste: null, n: 0 }
  const dim = vecs.get(hist[0][0]).length
  const taste = new Float32Array(dim)
  hist.forEach(([id, s], i) => {
    const w = Math.pow(p.decay, hist.length - 1 - i) * (s.decision === 'like' ? 1 : -p.rejectWeight)
    const v = vecs.get(id)
    for (let k = 0; k < dim; k++) taste[k] += w * v[k]
  })
  return { taste, n: hist.length }
}

// Returns pool (array of names with .id) sorted for display. Names without a
// vector (custom ones) are left to the caller.
export function adaptiveOrder(pool, swipes, vecs, seed, p = PARAMS) {
  const { taste, n } = tasteVector(swipes, vecs, p)
  const strength = Math.min(1, n / p.rampSwipes)
  let norm = 0
  if (taste) { for (const x of taste) norm += x * x; norm = Math.sqrt(norm) }
  const sims = pool.map((nm) => {
    const v = vecs.get(nm.id)
    if (!taste || !v || !norm) return 0
    let d = 0
    for (let k = 0; k < v.length; k++) d += taste[k] * v[k]
    return d / norm
  })
  const mean = sims.reduce((a, b) => a + b, 0) / (sims.length || 1)
  const sd = Math.sqrt(sims.reduce((a, b) => a + (b - mean) ** 2, 0) / (sims.length || 1)) || 1
  const keyed = pool.map((nm, i) => {
    const explore = hash01(seed + '|x|' + nm.id) < p.exploreShare
    const z = explore ? 0 : (sims[i] - mean) / sd
    return { nm, key: p.tasteGain * strength * z + gumbel(hash01(seed + '|g|' + nm.id)) }
  })
  keyed.sort((a, b) => b.key - a.key)
  return keyed.map((k) => k.nm)
}

export function decodeVectors(json) {
  const m = new Map()
  json.ids.forEach((id, i) => m.set(id, Float32Array.from(json.v[i], (x) => x / 127)))
  return m
}
