// Synthetic-parent harness: node scripts/sim.mjs
// Simulates parents with a hidden taste swiping through the adaptive order and
// reports like-rate by card window versus a random-order baseline.
import fs from 'fs'
import { adaptiveOrder, decodeVectors, PARAMS } from '../src/adaptive.js'

const names = JSON.parse(fs.readFileSync('public/names.json', 'utf8')).names
const vecs = decodeVectors(JSON.parse(fs.readFileSync('public/name-vectors.json', 'utf8')))
const pool0 = names.filter((n) => n.gender !== 'F') // default filter: boys + unisex
const BIBLE = new Set('דוד יעקב יוסף משה אהרן שמואל יהונתן דניאל אליהו אברהם יצחק נתן גדעון שלמה בנימין אלישע יהושע עמוס אוריאל עזרא יונה אלעזר רפאל גבריאל מיכאל נחמיה מנחם זכריה יואל אדם שמשון עמרם יהודה לוי ראובן שמעון אשר דן נפתלי גד זבולון ישכר חנוך נח'.split(' '))
const TASTES = {
  'ending -אל': (n) => n.name.endsWith('אל'),
  'rare names (tier 4)': (n) => n.popularityTier === 4,
  'starts with ע/א + short': (n) => 'עא'.includes(n.name[0]) && n.name.length <= 3,
  'biblical list': (n) => BIBLE.has(n.name),
  'ends -י / -ן': (n) => /[יןם]$/.test(n.name) && n.popularityTier <= 2,
  'random clicker (no taste)': () => false,
}
function rng(seed) { let s = seed >>> 0; return () => ((s = Math.imul(s ^ (s >>> 15), 2246122519) + 0x6d2b79f5 >>> 0) / 4294967296) }

function run(taste, seed, adaptive, p) {
  const r = rng(seed * 7919 + 1)
  const swipes = {}; const likes = []; let pool = pool0
  const clicker = taste === TASTES['random clicker (no taste)']
  const pinned = []
  for (let i = 0; i < 60; i++) {
    const ordered = adaptive ? adaptiveOrder(pool.filter((n) => !swipes[n.id]), swipes, vecs, 'sim' + seed, p) : pool.filter((n) => !swipes[n.id]).map((n) => [rng(seed * 31 + n.id.length * 977 + [...n.id].reduce((h, c) => (h * 33 + c.charCodeAt(0)) | 0, 7))(), n]).sort((a, b) => a[0] - b[0]).map((x) => x[1])
    const n = ordered[0]
    const pLike = clicker ? 0.5 : taste(n) ? 0.85 : 0.08
    const like = r() < pLike
    swipes[n.id] = { decision: like ? 'like' : 'pass', at: i }
    likes.push(like ? 1 : 0)
  }
  return likes
}
const rate = (a, from, to) => a.slice(from, to).reduce((x, y) => x + y, 0) / (to - from)
const wins = [[0, 10], [10, 30], [30, 60]]
export function evaluate(p = PARAMS, seeds = 40) {
  const out = {}
  for (const [label, taste] of Object.entries(TASTES)) {
    const A = [], B = []
    for (let s = 1; s <= seeds; s++) { A.push(run(taste, s, true, p)); B.push(run(taste, s, false, p)) }
    out[label] = wins.map(([f, t]) => [B.reduce((x, l) => x + rate(l, f, t), 0) / seeds, A.reduce((x, l) => x + rate(l, f, t), 0) / seeds])
  }
  return out
}
if (process.argv[1].endsWith('sim.mjs') && process.argv[2] !== 'sweep') {
  const res = evaluate()
  console.log('like-rate: random -> adaptive  (cards 1-10 | 11-30 | 31-60), 40 simulated parents each')
  for (const [k, v] of Object.entries(res)) console.log(k.padEnd(28), v.map(([b, a]) => `${(b * 100).toFixed(0)}% -> ${(a * 100).toFixed(0)}% (x${(a / b).toFixed(2)})`).join(' | '))
}

if (process.argv[2] === 'sweep') {
  for (const g of [2, 3.2, 5]) for (const e of [0.1, 0.18, 0.3]) {
    const res = evaluate({ ...PARAMS, tasteGain: g, exploreShare: e }, 25)
    const tasted = Object.entries(res).filter(([k]) => !k.startsWith('random'))
    const lift = tasted.map(([, v]) => v[1][1] / v[1][0])
    const late = tasted.map(([, v]) => v[2][1] / v[2][0])
    console.log('gain', g, 'explore', e, 'mean lift 11-30:', (lift.reduce((a, b) => a + b) / lift.length).toFixed(2), '31-60:', (late.reduce((a, b) => a + b) / late.length).toFixed(2))
  }
}
