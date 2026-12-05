import LegalLinks from '../components/LegalLinks.jsx'
import React, { useState } from 'react'
import { HeartPlain, IconWhatsApp } from '../components/icons.jsx'
import { inviteText, whatsappShareUrl } from '../invite.js'

export default function Onboarding({ store, onDone, initialCode }) {
  const [name, setName] = useState('')
  const [mode, setMode] = useState(initialCode ? 'join' : 'choose') // choose | created | join
  const [code, setCode] = useState('')
  const [joinCode, setJoinCode] = useState(initialCode || '')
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
        <div className="heromark"><HeartPlain size={38} color="#FFFFFF" /></div>
        <div className="herotitle" dir="ltr">Name<em>Me</em></div>
        <div className="herosub">
          מחליקים ימינה על שמות שאוהבים.<br />
          כששני ההורים אוהבים את אותו שם - <bdi><b>NameMe</b></bdi>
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
          <div className="codebox">
            <span className="bigcode">{code}</span>
          </div>
          <div className="invbtns">
            <button
              className="invbtn"
              onClick={() => navigator.clipboard?.writeText(inviteText(code))}
            >העתקת הזמנה ⧉</button>
            <a className="invbtn wa" href={whatsappShareUrl(code)} target="_blank" rel="noreferrer">
              <IconWhatsApp size={15} /> שיתוף בוואטסאפ
            </a>
          </div>
          <div className="fine">שולחים בוואטסאפ - הקישור כבר מכיל את הקוד. אפשר להתחיל לגלול כבר עכשיו.</div>
          <button className="cta" style={{ margin: '14px 0 0', width: '100%' }} onClick={onDone}>מתחילים לגלול</button>
        </div>
      )}

      {mode === 'join' && (
        <div className="panel">
          <h3>הזינו את קוד הזוג:</h3>
          <input
            className="input code"
            placeholder="ABC-1234"
            value={joinCode}
            onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
            maxLength={8}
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
      <LegalLinks />
    </div>
  )
}
