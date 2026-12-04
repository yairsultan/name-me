import React from 'react'
import { TIER_LABELS } from '../names.js'

export default function MatchOverlay({ name, starredBy = [], partnerName, onClose, onGoMatches }) {
  return (
    <div className="overlay" role="dialog" aria-label="יש התאמה">
      <span className="sparkle" style={{ top: '10%', right: '14%' }}>✦</span>
      <span className="sparkle" style={{ top: '18%', left: '12%', animationDelay: '.4s' }}>●</span>
      <span className="sparkle" style={{ top: '68%', right: '9%', animationDelay: '.8s' }}>✦</span>
      <span className="sparkle" style={{ top: '58%', left: '9%', animationDelay: '.2s' }}>●</span>
      <span className="sparkle" style={{ top: '36%', right: '6%', fontSize: 12, animationDelay: '.6s' }}>✦</span>
      <span className="sparkle" style={{ top: '82%', left: '22%', fontSize: 12, animationDelay: '1s' }}>✦</span>

      <div className="match-title">יש התאמה!</div>
      <div className="match-sub">שניכם אהבתם את השם</div>
      {starredBy.length > 0 && <div className="match-star">{starredBy.length === 2 ? '★★ סופר לייק משניכם' : '★ מישהו שם עליו סופר לייק'}</div>}
      <div className="matchname">
        <div className="n">{name.name}</div>
        <div className="m">{TIER_LABELS[name.popularityTier]} · מקום #{name.popularityRank}</div>
      </div>
      <div className="matchbtns">
        <button className="mbtn" onClick={onGoMatches}>לרשימת ההתאמות</button>
        <button className="mbtn ghost" onClick={onClose}>להמשיך לגלול שמות</button>
      </div>
    </div>
  )
}
