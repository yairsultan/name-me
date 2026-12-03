import React, { useState } from 'react'
import { HeartPlain } from '../components/icons.jsx'

export default function Onboarding({ store, onDone }) {
  const [name, setName] = useState('')
  const [mode, setMode] = useState('choose') // choose | created | join
  const [code, setCode] = useState('')
  const [joinCode, setJoinCode] = useState('')
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)

  async function handleCreate() {
    if (!name.trim()) { setErr('איך קוראים לכם?'); return }
    setBusy(true); setErr('')
    try {
      const c = await store.createRoom(name.trim())
      setCode(c)
      setMode('created')
    } catch (e) { setErr(e.message) }
    setBusy(false)
  }

  async function handleJoin() {
    if (!name.trim()) { setErr('איך קוראים לכם?'); return }
    if (!joinCode.trim()) { setErr('הזינו את הקוד שקיבלתם'); return }
    setBusy(true); setErr('')
    try {
      await store.joinRoom(joinCode, name.trim())
      onDone()
    } catch (e) { setErr(e.message); setBusy(false) }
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
        <h3>קודם כל, איך קוראים לכם?</h3>
        <input
          className="input"
          placeholder="השם שלכם"
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
        {store.mode === 'local' && (
          <div className="fine">מצב הדגמה: הנתונים נשמרים רק במכשיר הזה, בלי חיבור זוג.</div>
        )}
      </div>

      {mode === 'choose' && store.mode === 'firebase' && (
        <>
          <button className="cta" disabled={busy} onClick={handleCreate}>יצירת זוג חדש</button>
          <div className="orline">או</div>
          <button className="cta secondary" disabled={busy} onClick={() => setMode('join')}>הצטרפות עם קוד</button>
        </>
      )}

      {mode === 'choose' && store.mode === 'local' && (
        <button className="cta" disabled={busy} onClick={handleCreate}>מתחילים לגלול</button>
      )}

      {mode === 'created' && (
        <div className="panel">
          <h3>הזמינו את בן/בת הזוג:</h3>
          <div className="codeline">
            <span className="code">{code}</span>
            <button
              className="copybtn"
              onClick={() => navigator.clipboard?.writeText(`בואו נבחר שם לתינוק ביחד! כנסו ליש שם! והזינו את הקוד: ${code}`)}
            >העתקת הזמנה ⧉</button>
          </div>
          <div className="fine">שלחו את הקוד בוואטסאפ. אפשר להתחיל לגלול כבר עכשיו.</div>
          <button className="cta" style={{ margin: '14px 0 0', width: '100%' }} onClick={onDone}>מתחילים לגלול</button>
        </div>
      )}

      {mode === 'join' && (
        <div className="panel">
          <h3>הזינו את קוד הזוג:</h3>
          <input
            className="input code"
            placeholder="AB-1234"
            value={joinCode}
            onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
            maxLength={7}
            dir="ltr"
          />
          <button className="cta" style={{ margin: '14px 0 0', width: '100%' }} disabled={busy} onClick={handleJoin}>
            {busy ? 'מתחבר…' : 'הצטרפות'}
          </button>
          <button className="cta secondary" style={{ margin: '10px 0 0', width: '100%' }} onClick={() => setMode('choose')}>חזרה</button>
        </div>
      )}

      {err && <div className="err">{err}</div>}
      <div className="ctasub">כל הורה גולל מהטלפון שלו.<br />ההעדפות נשארות פרטיות - רואים רק התאמות משותפות.</div>
    </div>
  )
}
