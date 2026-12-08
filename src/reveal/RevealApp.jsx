import React, { useEffect, useState } from 'react'
import { doc, onSnapshot } from 'firebase/firestore'
import { GuestStore } from '../guest/guestStore.js'
import RevealView from './RevealView.jsx'
import LegalLinks from '../components/LegalLinks.jsx'

// Standalone page for ?reveal=<code>. Anonymous sign-in, nothing else is read.
export default function RevealApp({ code }) {
  const [st, setSt] = useState(null)
  const [ev, setEv] = useState(undefined) // undefined loading | null gone
  useEffect(() => {
    let off = () => {}
    ;(async () => {
      try {
        const cfg = await (await fetch('./firebase-config.json', { cache: 'no-store' })).json()
        const s = new GuestStore(cfg, code); await s.init(); setSt(s)
        off = onSnapshot(doc(s.db, 'reveals', code), (d) => setEv(d.exists() ? d.data() : null), () => setEv(null))
      } catch (e) { console.error(e); setEv(null) }
    })()
    return () => off()
  }, [code])
  if (ev === undefined) return <div className="app"><div className="empty">טוענים…</div></div>
  if (ev === null) return <div className="app"><div className="empty"><div className="big">🎈</div><div style={{ fontWeight: 700, fontSize: 18, color: 'var(--ink)' }}>האירוע לא פעיל</div><div style={{ marginTop: 6 }}>בקשו מההורים קישור חדש.</div></div></div>
  return <div className="app"><RevealView db={st.db} code={code} ev={ev} /><LegalLinks /></div>
}
