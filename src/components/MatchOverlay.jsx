import React from 'react'
import { TIER_LABELS } from '../names.js'

export default function MatchOverlay({ name, starredBy = [], partnerName, onClose, onGoMatches }) {
  return (
    <div className="overlay" role="dialog" aria-label="יש התאמה">
      <span className="sparkle big" style={{ top: '9%', right: '50%', marginRight: -26, fontSize: 52, animationDelay: '.2s' }}>♥</span>
      <span className="sparkle" style={{ top: '14%', right: '12%', fontSize: 30 }}>♥</span>
      <span className="sparkle" style={{ top: '20%', left: '10%', fontSize: 38, animationDelay: '.4s' }}>♥</span>
      <span className="sparkle" style={{ top: '32%', right: '7%', fontSize: 20, animationDelay: '.6s' }}>♥</span>
      <span className="sparkle" style={{ top: '38%', left: '6%', fontSize: 24, animationDelay: '.8s' }}>♥</span>
      <span className="sparkle" style={{ top: '6%', left: '26%', fontSize: 18, animationDelay: '1s' }}>♥</span>
      <span className="sparkle" style={{ top: '7%', right: '22%', fontSize: 16, animationDelay: '.3s' }}>♥</span>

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
