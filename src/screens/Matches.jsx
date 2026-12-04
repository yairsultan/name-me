import React from 'react'
import { SHOW_MEANINGS, TIER_LABELS, GENDER_LABELS } from '../names.js'
import { HeartPlain } from '../components/icons.jsx'
import { fitVerdict } from '../fit.js'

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

// Hearts: value may be fractional (an average); 0.5 steps render as half hearts.
function Hearts({ value = 0, onPick, size = 22 }) {
  return (
    <span className="hearts" dir="ltr">
      {[1, 2, 3, 4, 5].map((i) => {
        const fill = Math.max(0, Math.min(1, value - (i - 1)))
        const Tag = onPick ? 'button' : 'span'
        return (
          <Tag key={i} className="hrt" onClick={onPick ? () => onPick(i) : undefined} aria-label={onPick ? `${i} לבבות` : undefined}>
            <svg width={size} height={size} viewBox="0 0 24 24">
              <defs><clipPath id={`h${size}-${i}-${String(fill).replace('.', '_')}`}><rect x="0" y="0" width={24 * fill} height="24" /></clipPath></defs>
              <path d="M12 21C5.5 15.5 2 11.8 2 7.9 2 4.9 4.4 2.7 7.2 2.7c1.8 0 3.500 1 4.800 2.700 1.300-1.700 3-2.700 4.800-2.700C19.600 2.700 22 4.900 22 7.900c0 3.900-3.500 7.600-10 13.100z" fill="none" stroke="#F4A6C0" strokeWidth="1.6" strokeLinejoin="round" />
              <path clipPath={`url(#h${size}-${i}-${String(fill).replace('.', '_')})`} d="M12 21C5.5 15.500 2 11.800 2 7.900 2 4.900 4.400 2.700 7.200 2.700c1.800 0 3.500 1 4.800 2.700 1.300-1.700 3-2.700 4.800-2.700C19.600 2.700 22 4.900 22 7.900c0 3.900-3.500 7.600-10 13.100z" fill="#F4A6C0" />
            </svg>
          </Tag>
        )
      })}
    </span>
  )
}

function lovedScore(m) {
  const vals = Object.values(m.ratings || {})
  return vals.length ? vals.reduce((a, b) => a + b, 0) / vals.length : 0
}

export default function Matches({ matches: raw, store, familyName }) {
  const myUid = store?.uid
  // Order: both-starred first, then most loved (average of the ratings given),
  // unrated sink to the bottom, then the better fit with the family name,
  // ties by newest.
  const fit = (m) => fitVerdict({ name: m.name.name, syl: m.name.syl }, familyName)?.score ?? 0
  const matches = [...raw].sort((a, b) =>
    ((b.starredBy?.length === 2) - (a.starredBy?.length === 2)) || (lovedScore(b) - lovedScore(a)) || (fit(b) - fit(a)) || b.at - a.at)
  return (
    <>
      <div className="mtitle">ההתאמות שלנו</div>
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
              {myUid && (() => {
                const mine = m.ratings?.[myUid] || 0
                const partnerVals = Object.entries(m.ratings || {}).filter(([u]) => u !== myUid).map(([, v]) => v)
                const partner = partnerVals[0] || 0
                return (
                  <div className="rate">
                    <div className="rrow"><span>הדירוג שלי</span><Hearts value={mine} onPick={(n) => store.setRating(m.nameId, n)} /></div>
                    <div className="rrow"><span>בן/בת הזוג</span>{partner ? <Hearts value={partner} size={16} /> : <em>עוד לא דירג/ה</em>}</div>
                    {mine > 0 && partner > 0 && <div className="rrow avg"><span>ממוצע</span><Hearts value={(mine + partner) / 2} size={16} /></div>}
                  </div>
                )
              })()}
            </div>
          ))}
        </div>
      )}
    </>
  )
}
