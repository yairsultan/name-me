import React, { useEffect, useState } from 'react'
import { doc, onSnapshot, updateDoc } from 'firebase/firestore'
import RevealView from './RevealView.jsx'
import { revealUrl, revealWhatsappUrl, setClosed } from './revealData.js'
import { IconWhatsApp } from '../components/icons.jsx'

// Parents' entry (from settings): create the event, then use the same screen
// as the guests plus share / close / delete.
export default function RevealParent({ store, room, onBack }) {
  const code = room?.revealCode || ''
  const [ev, setEv] = useState(code ? undefined : null)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const [copied, setCopied] = useState(false)
  const [confirmDel, setConfirmDel] = useState(false)

  useEffect(() => {
    if (!code) { setEv(null); return }
    return onSnapshot(doc(store.db, 'reveals', code), (d) => setEv(d.exists() ? d.data() : null), () => setEv(null))
  }, [store, code])

  // Partner joined the room after the event was made: add them to the event.
  useEffect(() => {
    const roomUids = room?.parentUids || []
    if (!ev || !(ev.parentUids || []).includes(store.uid)) return
    if (roomUids.some((u) => !ev.parentUids.includes(u))) updateDoc(doc(store.db, 'reveals', code), { parentUids: roomUids }).catch(console.error)
  }, [ev, room?.parentUids, code, store])

  const run = async (fn) => { setBusy(true); setErr(''); try { await fn() } catch (e) { console.error(e); setErr('משהו השתבש, נסו שוב') } setBusy(false) }

  if (!code || ev === null) {
    return (
      <div className="ftable rv">
        <div className="fhead"><button className="iconbtn" aria-label="חזרה" onClick={onBack}>›</button><div className="ftitle">מסיבת חשיפת מגדר 🎉</div></div>
        <div className="rv-hero">🎈</div>
        <div className="rv-card">
          <div className="rv-h2" style={{ textAlign: 'center' }}>אירוע חשיפה משלכם</div>
          <div className="rv-sub">קרובים וחברים נכנסים בקישור עם שם בלבד, מנחשים בן או בת, מציעים שמות ונותנים לבבות. יש טבלת דירוג חיה.</div>
          <div className="rv-sub" style={{ marginTop: 10 }}>• האירוע נפרד לגמרי ממה שבחרתם באפליקציה, ואנחנו לא שומרים את המגדר האמיתי של התינוק.<br />• כל מי שנכנס לקישור רואה את כל הניחושים והשמות.</div>
        </div>
        {err && <div className="rv-err">{err}</div>}
        <button className="cta" disabled={busy} onClick={() => run(() => store.createReveal())}>{busy ? 'יוצרים…' : 'יצירת האירוע'}</button>
      </div>
    )
  }
  if (ev === undefined) return <div className="ftable rv"><div className="empty">טוענים…</div></div>

  const manage = (
    <>
      <div className="rv-card">
        <div className="rv-h2">{ev.closed ? 'האירוע סגור' : 'האירוע פתוח ✅'}</div>
        <div className="rv-in ltr" dir="ltr" style={{ fontSize: 13 }}>{revealUrl(code)}</div>
      </div>
      <a className="cta wa" href={revealWhatsappUrl(code, ev.parentNames)} target="_blank" rel="noreferrer"><IconWhatsApp size={18} /> שיתוף בוואטסאפ</a>
      <button className="cta secondary" onClick={async () => { try { await navigator.clipboard.writeText(revealUrl(code)) } catch { /* ignore */ } setCopied(true); setTimeout(() => setCopied(false), 2000) }}>{copied ? 'הקישור הועתק ✓' : 'העתקת הקישור'}</button>
      <button className="cta secondary" disabled={busy} onClick={() => run(() => setClosed(store.db, code, !ev.closed))}>{ev.closed ? 'פתיחה מחדש' : 'סגירת האירוע (צפייה בלבד)'}</button>
      {!confirmDel
        ? <button className="cta danger" onClick={() => setConfirmDel(true)}>מחיקת האירוע וכל הנתונים שלו</button>
        : <button className="cta danger on" disabled={busy} onClick={() => run(async () => { await store.deleteReveal(code); onBack() })}>{busy ? 'מוחקים…' : 'בטוחים? לחצו שוב כדי למחוק'}</button>}
      <div className="rv-hint" style={{ textAlign: 'center' }}>בדירוג יש ✕ ליד כל הצעה, כדי להסיר הצעה. האירוע נמחק גם כשמוחקים את החדר.</div>
      {err && <div className="rv-err">{err}</div>}
    </>
  )
  const myName = store.myName || (room?.parents || {})[store.uid]?.name || ''
  return <RevealView db={store.db} code={code} ev={ev} defaultName={myName} onBack={onBack} manage={manage} />
}
