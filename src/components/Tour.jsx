import React, { useEffect, useLayoutEffect, useState } from 'react'

// Small guided tour: dim screen, optional spotlight on a target, a card with
// step text. steps: [{ target?: css selector, title, text }]
export default function Tour({ steps, onDone }) {
  const [i, setI] = useState(0)
  const [rect, setRect] = useState(null)
  const step = steps[i]

  useLayoutEffect(() => {
    const el = step.target ? document.querySelector(step.target) : null
    setRect(el ? el.getBoundingClientRect() : null)
  }, [i, step.target])
  useEffect(() => {
    const on = () => {
      const el = step.target ? document.querySelector(step.target) : null
      setRect(el ? el.getBoundingClientRect() : null)
    }
    window.addEventListener('resize', on)
    return () => window.removeEventListener('resize', on)
  }, [step.target])

  const last = i === steps.length - 1
  const pad = 8
  return (
    <div className="tour">
      {rect ? (
        <div className="tourhole" style={{ top: rect.top - pad, left: rect.left - pad, width: rect.width + pad * 2, height: rect.height + pad * 2 }} />
      ) : <div className="tourdim" />}
      <div className={`tourcard ${rect && rect.top > 400 ? 'top' : ''}`}>
        <div className="tourstep">{i + 1} / {steps.length}</div>
        <div className="tourtitle">{step.title}</div>
        <div className="tourtext">{step.text}</div>
        <div className="tourbtns">
          <button className="cta" style={{ margin: 0, flex: 1 }} onClick={() => (last ? onDone() : setI(i + 1))}>{last ? 'הבנתי' : 'הבא'}</button>
          {!last && <button className="cta secondary" style={{ margin: 0 }} onClick={onDone}>דלג</button>}
        </div>
      </div>
    </div>
  )
}

export const GUEST_TOUR = [
  { target: '.abtn.like', title: 'מסמנים ♥ על שם שאהבתם', text: 'אפשר להמליץ על עד 10 שמות. ההורים רואים מי המליץ על מה.' },
  { target: '.abtn.star', title: 'הכוכב שלכם ⭐', text: 'יש לכם כוכב אחד. תנו אותו לשם האהוב עליכם מכולם.' },
  { target: '.iconbtn.fam', title: 'השולחן המשפחתי 🥂', text: 'כאן רואים אילו שמות בני המשפחה המליצו. מה ההורים בחרו נשאר סוד.' },
]
export const PARENT_TOUR = [
  { target: '.iconbtn.fam', title: 'מזמינים את המשפחה 🥂', text: 'מכאן יוצרים קישור שבו סבתא, דודים וחברים ממליצים על שמות.' },
  { title: 'הם לא רואים מה בחרתם', text: 'הקישור נפרד מקוד החדר. האורחים רק ממליצים, ולכם יש שליטה: אפשר למחוק המלצות ולבטל את הקישור.' },
  { title: 'שולחים בוואטסאפ', text: 'אחרי שיצרתם קישור, שולחים אותו בוואטסאפ. כל ההמלצות מופיעות כאן באותו 🥂, עם הפודיום של השמות הכי מומלצים.' },
]
