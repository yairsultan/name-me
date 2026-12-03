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

export default function Matches({ matches }) {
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
              <div className="heart"><HeartPlain /></div>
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
