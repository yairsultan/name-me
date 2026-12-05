import React, { useState } from 'react'
import { IconWhatsApp } from './icons.jsx'
import { familyUrl, familyWhatsappUrl } from '../family.js'

// Parents' sheet: create / share / cancel the family link. The disclosure is
// always visible so parents know exactly what guests can and cannot do.
export default function FamilyInvite({ store, link, parentNames, onClose }) {
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const [copied, setCopied] = useState(false)
  const [confirmCancel, setConfirmCancel] = useState(false)
  const active = link && link.active !== false
  const revoked = link && link.active === false

  const run = async (fn) => {
    setBusy(true); setErr('')
    try { await fn() } catch (e) { console.error(e); setErr('משהו השתבש, נסו שוב') }
    setBusy(false)
  }

  return (
    <>
      <div className="sheet-back" onClick={onClose} />
      <div className="sheet sheet-scroll famsheet" role="dialog" aria-modal="true">
        <div className="grab" />
        <h2>הזמנת המשפחה 🍽️</h2>
        <div className="famlist">
          <div>✅ נכנסים כ<b>אורחים</b>, לא כהורים</div>
          <div>🔒 <b>לא רואים</b> אילו שמות אתם בחרתם</div>
          <div>🥂 רק <b>ממליצים</b> שמות ורואים המלצות של בני משפחה</div>
          <div>👀 אתם רואים מי המליץ על מה, ויכולים למחוק המלצות</div>
        </div>
        {!active && (
          <>
            {revoked && <div className="famnote">הקישור הקודם בוטל. אפשר ליצור קישור חדש.</div>}
            <button className="cta" style={{ margin: '14px 0 0', width: '100%' }} disabled={busy}
              onClick={() => run(() => store.createFamilyLink(link?.code))}>
              {busy ? 'יוצרים…' : 'יצירת קישור להזמנה'}
            </button>
          </>
        )}
        {active && (
          <>
            <a className="cta wa" style={{ margin: '14px 0 0', width: '100%' }} href={familyWhatsappUrl(link.code, parentNames)} target="_blank" rel="noreferrer">
              <IconWhatsApp size={18} /> שיתוף בוואטסאפ
            </a>
            <div className="famrow">
              <button className="chipbtn" onClick={async () => {
                try { await navigator.clipboard.writeText(familyUrl(link.code)) } catch { /* ignore */ }
                setCopied(true)
              }}>{copied ? 'הקישור הועתק ✓' : 'העתקת קישור'}</button>
              {!confirmCancel
                ? <button className="chipbtn danger" onClick={() => setConfirmCancel(true)}>ביטול הקישור</button>
                : <button className="chipbtn danger on" disabled={busy} onClick={() => run(async () => { await store.revokeFamilyLink(link.code); setConfirmCancel(false) })}>בטוחים? לחצו לביטול</button>}
            </div>
          </>
        )}
        {err && <div className="famnote" style={{ color: '#B5546F' }}>{err}</div>}
        <div className="snote">הקישור שונה מקוד החדר שלכם. אפשר לבטל בכל רגע.</div>
      </div>
    </>
  )
}
