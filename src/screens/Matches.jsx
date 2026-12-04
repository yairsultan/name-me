import React from 'react'
import { SHOW_MEANINGS, TIER_LABELS, GENDER_LABELS } from '../names.js'
import { HeartPlain } from '../components/icons.jsx'

export function timeAgo(ts) {
  const diff = Date.now() - ts
  const mins = Math.floor(diff / 60000)
  if (mins < 1) return 'הרגע'
  if (mins < 60) return `לפני ${mins} דקות`
  const hours = Math.floor(mins / 60)
  if (hours < 24) return hours === 1 ? 'לפני שעה' : `לפני ${hours} שעות`
  const days = Math.floor(hours / 24)
  if (days === 1) return 'אתמול'
  return `לפני ${days} ימים`
}

function StarMark({ double }) {
  return (
    <span className="starmark" title={double ? 'סופר לייק משניכם' : 'סופר לייק'}>
      <svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor"><path d="M12 2.8l2.8 5.9 6.4.8-4.7 4.4 1.2 6.4L12 17.2 6.3 20.3l1.2-6.4L2.8 9.5l6.4-.8z" /></svg>
      {double && <b>2</b>}
    </span>
  )
}

export default function Matches({ matches: raw }) {
  // Names both parents starred go to the top; otherwise newest first.
  const matches = [...raw].sort((a, b) => ((b.starredBy?.length === 2) - (a.starredBy?.length === 2)) || b.at - a.at)
  return (
    <>
      <div className="mtitle">יש שם! ההתאמות שלנו</div>
      <div className="mcount">{matches.length > 0 ? `${matches.length} שמות ששניכם אהבתם` : 'כששניכם תאהבו את אותו שם, הוא יופיע כאן'}</div>
      {matches.length === 0 ? (
        <div className="empty">
          <div className="big"><HeartPlain size={44} /></div>
          <div style={{ fontWeight: 700, fontSize: 17, color: 'var(--ink)' }}>עוד אין התאמות</div>
          <div>גללו, אהבו, ותראו על מה שניכם מסכימים</div>
        </div>
      ) : (
        <div className="mlist">
          {matches.map((m, i) => (
            <div className="mrow" key={m.nameId}>
              <div className="heart">{m.starredBy?.length > 0 ? <StarMark double={m.starredBy.length === 2} /> : <HeartPlain />}</div>
              <div>
                <div className="nm">
                  {m.name.name}{' '}
                  {Date.now() - m.at < 24 * 3600 * 1000 && <span className="newbadge">חדש</span>}
                </div>
                {SHOW_MEANINGS && m.name.about?.m && <div className="mm" style={{ color: 'var(--ink)' }}>{m.name.about.m}</div>}
                <div className="mm">{m.name.custom ? `${GENDER_LABELS[m.name.gender]} · נוסף ידנית` : `${GENDER_LABELS[m.name.gender]} · ${TIER_LABELS[m.name.popularityTier]} · #${m.name.popularityRank}`}</div>
              </div>
              <div className="when">{timeAgo(m.at)}</div>
            </div>
          ))}
        </div>
      )}
    </>
  )
}
