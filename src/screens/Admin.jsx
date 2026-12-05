import React, { useEffect, useState } from 'react'

// Counts only: no names, swipes or matches are loaded here.
export default function Admin({ store, onBack }) {
  const [st, setSt] = useState(null)
  const [err, setErr] = useState('')

  useEffect(() => {
    store.adminStats().then(setSt).catch((e) => setErr(e.message || String(e)))
  }, [store])

  const row = (label, v) => <div className="adminroom-head" key={label}><span>{label}</span><b>{v}</b></div>

  return (
    <div className="admin">
      <div className="panel">
        <h3>ניהול - סטטיסטיקה</h3>
        {err && <div className="err">{err}</div>}
        {!st && !err && <div className="fine">טוען…</div>}
        {st && (
          <div className="adminroom">
            {row('חדרים', st.rooms)}
            {row('זוגות שהתחברו (2 הורים)', st.couples)}
            {row('חדרים עם קישור משפחה', st.withFamily)}
            {row('קישורי משפחה', st.links)}
            {row('חדר אחרון נוצר', st.newest ? new Date(st.newest).toLocaleDateString('he-IL') : '-')}
          </div>
        )}
        <button className="cta secondary" style={{ margin: '14px 0 0', width: '100%' }} onClick={onBack}>חזרה</button>
      </div>
    </div>
  )
}
