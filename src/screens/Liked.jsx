import React, { useEffect, useMemo, useState } from 'react'
import { SHOW_MEANINGS, TIER_LABELS, GENDER_LABELS } from '../names.js'
import { fitVerdict } from '../fit.js'
import { HeartPlain } from '../components/icons.jsx'
import { timeAgo } from './Matches.jsx'

export default function Liked({ store, names, room }) {
  const [swipes, setSwipes] = useState(null)
  const [fam, setFam] = useState('')

  useEffect(() => {
    store.getSwipes().then(setSwipes)
  }, [store])

  // Family name lives on the room doc so both parents see the same check.
  const savedFam = room?.familyName || ''
  useEffect(() => { setFam(savedFam) }, [savedFam])
  const famDirty = fam.trim() !== savedFam

  async function saveFamily() {
    const v = fam.trim()
    setFam(v)
    try { await store.setFamilyName(v) } catch (e) { console.error('family name save failed', e) }
  }

  const liked = useMemo(() => {
    if (!swipes) return []
    const byId = Object.fromEntries(names.map((n) => [n.id, n]))
    return Object.entries(swipes)
      .filter(([, s]) => s.decision === 'like')
      .map(([nameId, s]) => ({ nameId, at: s.at, name: byId[nameId] }))
      .filter((l) => l.name)
      .sort((a, b) => b.at - a.at)
  }, [swipes, names])

  async function unlike(nameId) {
    // Minimal undo: the like flips to a pass, so the name leaves this list and
    // stays swiped (it does not jump back into the deck).
    setSwipes((s) => ({ ...s, [nameId]: { decision: 'pass', at: Date.now() } }))
    try { await store.swipe(nameId, 'pass') } catch (e) { console.error('unlike failed', e) }
  }

  if (!swipes) return <div className="center-spin">טוען…</div>

  return (
    <>
      <div className="mtitle">השמות שאהבתי</div>
      <div className="mcount">{liked.length > 0 ? `${liked.length} שמות שאהבתם עד כה` : 'שמות שתאהבו יופיעו כאן'}</div>
      <div className="fitrow">
        <input
          className="input"
          placeholder="שם המשפחה — לבדיקת התאמה"
          value={fam}
          onChange={(e) => setFam(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter') saveFamily() }}
          onBlur={() => { if (famDirty) saveFamily() }}
        />
        {famDirty && <button className="fitsave" onClick={saveFamily}>שמירה</button>}
      </div>
      {liked.length === 0 ? (
        <div className="empty">
          <div className="big"><HeartPlain size={44} /></div>
          <div style={{ fontWeight: 700, fontSize: 17, color: 'var(--ink)' }}>עוד לא אהבתם שמות</div>
          <div>החליקו ימינה על שם שאהבתם והוא יחכה לכם כאן</div>
        </div>
      ) : (
        <div className="mlist">
          {liked.map((l) => (
            <div className="mrow" key={l.nameId}>
              <div className="heart"><HeartPlain /></div>
              <div>
                <div className="nm">{l.name.name}</div>
                {SHOW_MEANINGS && l.name.about?.m && <div className="mm" style={{ color: 'var(--ink)' }}>{l.name.about.m}</div>}
                <div className="mm">{l.name.custom ? `${GENDER_LABELS[l.name.gender]} · נוסף ידנית` : `${GENDER_LABELS[l.name.gender]} · ${TIER_LABELS[l.name.popularityTier]} · #${l.name.popularityRank}`}</div>
                {savedFam && (() => {
                  const v = fitVerdict({ name: l.name.name, syl: l.name.syl }, savedFam)
                  return v && <div className="mm fitline"><span className={`fitdot ${v.cls}`} />{v.label} · {v.reason}</div>
                })()}
              </div>
              <div className="when">
                {timeAgo(l.at)}
                <button className="unlike" title="הסרה מהרשימה" onClick={() => unlike(l.nameId)}>✕</button>
              </div>
            </div>
          ))}
        </div>
      )}
    </>
  )
}
