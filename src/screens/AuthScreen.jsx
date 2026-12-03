import React, { useState } from 'react'
import { HeartPlain, IconGoogle } from '../components/icons.jsx'

const ERRS = {
  'auth/popup-closed-by-user': 'חלון ההתחברות נסגר לפני שהושלמה - נסו שוב',
  'auth/cancelled-popup-request': '',
  'auth/unauthorized-domain': 'הדומיין של האתר עוד לא אושר ב-Firebase',
  'auth/network-request-failed': 'בעיית רשת - בדקו את החיבור',
  'auth/too-many-requests': 'יותר מדי נסיונות. נסו שוב עוד כמה דקות',
}

export default function AuthScreen({ store, onDone }) {
  const [err, setErr] = useState(store.authError ? (ERRS[store.authError.code] || 'ההתחברות לא הושלמה, נסו שוב') : '')
  const [busy, setBusy] = useState(false)

  async function submit() {
    setBusy(true); setErr('')
    try {
      await store.signInWithGoogle()
      // With the redirect fallback the page navigates away; onDone only matters
      // when the popup completed inline.
      if (store.authenticated) onDone()
      else setBusy(false)
    } catch (e) {
      const msg = ERRS[e.code]
      if (msg) setErr(msg)
      else if (msg === undefined) setErr('ההתחברות לא הושלמה, נסו שוב')
      setBusy(false)
    }
  }

  return (
    <div className="onboard">
      <div className="hero">
        <div className="heromark"><HeartPlain size={38} color="#FAF4EC" /></div>
        <div className="herotitle">יש <em>שם!</em></div>
        <div className="herosub">
          מחליקים ימינה על שמות שאוהבים.<br />
          כששני ההורים אוהבים את אותו שם - <b>יש שם!</b>
        </div>
      </div>

      <div className="panel">
        <h3>מתחברים כדי לשמור את ההתקדמות</h3>
        <button className="googlebtn" disabled={busy} onClick={submit}>
          <IconGoogle />
          {busy ? 'מתחבר…' : 'התחברות עם גוגל'}
        </button>
        <div className="fine">החשבון משמש רק לשמירת ההתקדמות שלכם ולחיבור בין שני הטלפונים.</div>
      </div>

      {err && <div className="err">{err}</div>}
      <div className="ctasub">כל הורה גולל מהטלפון שלו.<br />ההעדפות נשארות פרטיות - רואים רק התאמות משותפות.</div>
    </div>
  )
}
