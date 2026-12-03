import React, { useEffect, useMemo, useState } from 'react'

export default function Admin({ store, names, onBack }) {
  const [rooms, setRooms] = useState(null)
  const [err, setErr] = useState('')

  useEffect(() => {
    store.adminListRooms()
      .then(setRooms)
      .catch((e) => setErr(e.message || String(e)))
  }, [store])

  const byId = useMemo(() => Object.fromEntries((names || []).map((n) => [n.id, n])), [names])
  const label = (nameId) => byId[nameId]?.name || nameId

  return (
    <div className="admin">
      <div className="panel">
        <h3>ניהול - חדרים פעילים</h3>
        {err && <div className="err">{err}</div>}
        {!rooms && !err && <div className="fine">טוען…</div>}
        {rooms && rooms.length === 0 && <div className="fine">עוד אין חדרים.</div>}
        {rooms && rooms.map((r) => (
          <div className="adminroom" key={r.code}>
            <div className="adminroom-head">
              <span className="code">{r.code}</span>
              <span className="fine">{r.parents.join(' + ') || 'בלי שמות'}</span>
            </div>
            {r.matches.length > 0 && (
              <div className="admingroup">
                <b>התאמות ({r.matches.length}):</b> {r.matches.map(label).join(', ')}
              </div>
            )}
            {r.likes.length > 0 && (
              <div className="admingroup">
                <b>אהבו ({r.likes.length}):</b> {[...new Set(r.likes.map((l) => label(l.nameId)))].join(', ')}
              </div>
            )}
            {r.matches.length === 0 && r.likes.length === 0 && (
              <div className="admingroup fine">עוד אין החלקות.</div>
            )}
            <div className="fine">{r.passes} דילוגים</div>
          </div>
        ))}
        <button className="cta secondary" style={{ margin: '14px 0 0', width: '100%' }} onClick={onBack}>חזרה</button>
      </div>
    </div>
  )
}
