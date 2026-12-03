// How well a first name pairs with the family name, computed from the data we
// already have. The internal score is a weighted sum of string signals; what
// the UI shows is a 3-level verbal verdict plus a one-line reason, never a
// fake-precise number. Signals: identity, rhyme, junction consonant clash,
// alliteration (neutral tag), length balance, and a conservative syllable
// check (unpointed Hebrew makes syllable counts guessy, so rhythm only fires
// on the confident 1+1 case).

import { normalizeName } from './names.js'

// Final forms are the same letter: דן/נחום is a junction clash even though
// ן !== נ in the raw string.
const SOFIT = { 'ך': 'כ', 'ם': 'מ', 'ן': 'נ', 'ף': 'פ', 'ץ': 'צ' }
function normFit(s) {
  return [...normalizeName(s || '')].map((c) => SOFIT[c] || c).join('')
}

const SIBILANTS = new Set(['ס', 'ש', 'צ', 'ז'])
const VOWEL_LETTERS = new Set(['א', 'ה', 'ו', 'י'])

// Rough syllable estimate for an unpointed Hebrew word: one nucleus per mater
// lectionis (א/ה/ו/י), doubled carriers count once, vowel-less spellings read
// as one syllable. Underestimates on ktiv hasar (סולטן reads 1, really 2) -
// fine, because the only consumer is the conservative 1+1 check below.
function estimateSyllables(word) {
  const letters = [...word]
  let nuclei = 0
  for (let i = 0; i < letters.length; i++) {
    if (VOWEL_LETTERS.has(letters[i])) {
      if (i > 0 && letters[i - 1] === letters[i]) continue
      nuclei++
    }
  }
  return nuclei === 0 ? 1 : nuclei
}

export function fitVerdict(firstEntry, familyRaw) {
  const family = normFit(familyRaw)
  if (!family) return null
  const first = normFit(firstEntry.name)
  if (!first) return null

  let score = 100
  let reason = ''
  let tag = ''

  if (first === family) {
    score -= 45
    reason = 'אותו שם פעמיים'
  }

  // Rhyming endings read comic: last two letters identical (מאיר/פאיר).
  if (first !== family && first.length >= 2 && family.length >= 2 && first.slice(-2) === family.slice(-2)) {
    score -= 25
    reason = reason || 'חריזה בסיומות'
  }

  // Junction clash: the last letter of the first name meets the same letter
  // opening the family name (דן נחום), or two sibilants collide.
  const lastF = first.slice(-1)
  const firstB = family.slice(0, 1)
  if (lastF && lastF === firstB) {
    score -= 20
    reason = reason || `האות ${lastF} חוזרת על עצמה בחיבור`
  } else if (SIBILANTS.has(lastF) && SIBILANTS.has(firstB)) {
    score -= 12
    reason = reason || 'עיצורים שורקים נצמדים בחיבור'
  }

  // Alliteration is a taste, not a flaw: neutral tag, no score change.
  if (first.slice(0, 1) === firstB) tag = 'אליטרציה — יש שאוהבים'

  if (Math.abs(first.length - family.length) >= 5) {
    score -= 8
    reason = reason || 'פער אורכים גדול'
  }

  // Rhythm, only the confident flat case: one syllable + one short family name.
  const famSyl = estimateSyllables(family)
  if (firstEntry.syl === 1 && famSyl === 1 && family.length <= 3) {
    score -= 20
    reason = reason || 'הברה אחת + הברה אחת נשמע נתק'
  }

  const label = score >= 85 ? 'זורם במיוחד' : score >= 65 ? 'נשמע טוב' : 'עלול להיתקע'
  const cls = score >= 85 ? 'good' : score >= 65 ? 'mid' : 'bad'
  return { score, label, cls, reason: reason || tag || 'איזון טוב של צליל ואורך' }
}
