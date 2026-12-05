import React, { useMemo, useState } from 'react'
import { tallyPicks } from '../familyData.js'

const nm = (names, id) => names[id]?.name || id

function Avatar({ g, star }) {
  return (
    <span className="fav" title={g.name}>
      {g.avatar}
      {star && <b className="favstar">★</b>}
    </span>
  )
}

// Shared by guests and parents. Parents get delete / block controls.
export default function FamilyTable({ guests, picks, names, meUid, isParent, ops, onBack, onInvite }) {
  const [open, setOpen] = useState(null) // nameId
  const [manage, setManage] = useState(false)
  const [confirm, setConfirm] = useState(null) // {text, run}
  const tally = useMemo(() => tallyPicks(picks, guests), [picks, guests])
  const byId = names
  const podium = tally.slice(0, 3)
  const rest = tally.slice(3)
  const stars = guests.filter((g) => g.starName)
  const sel = open && tally.find((t) => t.nameId === open)

  const row = (t) => (
    <button key={t.nameId} className="frow" onClick={() => setOpen(t.nameId)}>
      <span className="fname">{nm(byId, t.nameId)}{t.custom && <span className="fcust">הוצע</span>}</span>
      <span className="favs">{t.recs.map((r) => <Avatar key={r.guest.uid} g={r.guest} star={r.pick.starred} />)}</span>
    </button>
  )

  return (
    <div className="ftable">
      <div className="fhead">
        <button className="iconbtn" aria-label="חזרה" onClick={onBack}>›</button>
        <div className="ftitle">שולחן המשפחה 🥂</div>
        {isParent && <button className="iconbtn" aria-label="ניהול הקישור" onClick={onInvite}>🔗</button>}
      </div>

      {tally.length === 0 ? (
        <div className="empty"><div className="big">🥂</div><div style={{ fontWeight: 700, fontSize: 18, color: 'var(--ink)' }}>עוד אין המלצות</div><div>כשבני המשפחה יבחרו שמות, הם יופיעו כאן.</div></div>
      ) : (
        <>
          <div className="podium">
            {[1, 0, 2].map((i) => podium[i] && (
              <button key={i} className={`pod p${i + 1}`} onClick={() => setOpen(podium[i].nameId)}>
                <span className="pmedal">{['🥇', '🥈', '🥉'][i]}</span>
                <span className="pname">{nm(byId, podium[i].nameId)}</span>
                <span className="pcount">{podium[i].recs.length === 1 ? 'המלצה אחת' : `${podium[i].recs.length} המלצות`}</span>
              </button>
            ))}
          </div>
          {rest.length > 0 && <div className="flist">{rest.map(row)}</div>}
          {podium.length > 0 && rest.length === 0 && <div className="flist">{podium.map(row)}</div>}
        </>
      )}

      {stars.length > 0 && (
        <div className="fstars">
          <div className="fsec">⭐ המועדפים של כל אחד</div>
          {stars.map((g) => (
            <div key={g.uid} className="frow static"><span className="fname">{nm(byId, g.starName)}</span><Avatar g={g} /></div>
          ))}
        </div>
      )}

      {isParent && guests.length > 0 && (
        <button className="cta secondary fmanage" onClick={() => setManage(true)}>ניהול אורחים</button>
      )}

      {sel && (
        <>
          <div className="sheet-back" onClick={() => setOpen(null)} />
          <div className="sheet" role="dialog" aria-modal="true">
            <div className="grab" />
            <h2>{nm(byId, sel.nameId)}{sel.custom && <span className="fcust">שם חדש</span>}</h2>
            <div className="sub">המליצו על השם:</div>
            {sel.recs.map((r) => (
              <div key={r.guest.uid} className="frow static">
                <Avatar g={r.guest} star={r.pick.starred} />
                <span className="fname" style={{ flex: 1 }}>{r.guest.name}</span>
                {(isParent || r.guest.uid === meUid) && (
                  <button className="ftrash" aria-label="מחיקה" onClick={() => setConfirm({ text: `למחוק את ההמלצה של ${r.guest.name} על ${nm(byId, sel.nameId)}?`, run: () => ops.deletePick(r.guest, r.pick) })}>🗑</button>
                )}
              </div>
            ))}
            {isParent && ops.addToDeck && (
              <button className="cta" style={{ margin: '14px 0 0', width: '100%' }} onClick={async () => { await ops.addToDeck(sel.nameId); setOpen(null) }}>הוספה לשמות שלנו ♥</button>
            )}
          </div>
        </>
      )}

      {manage && (
        <>
          <div className="sheet-back" onClick={() => setManage(false)} />
          <div className="sheet sheet-scroll" role="dialog" aria-modal="true">
            <div className="grab" />
            <h2>ניהול אורחים</h2>
            {guests.map((g) => (
              <div key={g.uid} className="gmrow">
                <div className="frow static" style={{ borderBottom: 'none' }}><Avatar g={g} /><span className="fname" style={{ flex: 1 }}>{g.name}{g.blocked ? ' (חסום)' : ''}</span><span className="sub" style={{ margin: 0 }}>{g.pickCount || 0} המלצות</span></div>
                <div className="gmbtns">
                  <button onClick={() => setConfirm({ text: `למחוק את כל ההמלצות של ${g.name}?`, run: () => ops.deleteGuestPicks(g) })}>מחיקת ההמלצות</button>
                  <button onClick={() => ops.block(g, !g.blocked)}>{g.blocked ? 'ביטול חסימה' : 'חסימה'}</button>
                  <button onClick={() => setConfirm({ text: `להסיר את ${g.name} לגמרי?`, run: () => ops.removeGuest(g) })}>הסרה</button>
                </div>
              </div>
            ))}
          </div>
        </>
      )}

      {confirm && (
        <>
          <div className="sheet-back" style={{ zIndex: 60 }} onClick={() => setConfirm(null)} />
          <div className="sheet" role="dialog" aria-modal="true" style={{ zIndex: 61 }}>
            <h2 style={{ fontSize: 18 }}>{confirm.text}</h2>
            <button className="cta" style={{ margin: '12px 0 0', width: '100%' }} onClick={async () => { const c = confirm; setConfirm(null); await c.run().catch(console.error) }}>כן, למחוק</button>
            <button className="cta secondary" style={{ margin: '10px 0 0', width: '100%' }} onClick={() => setConfirm(null)}>ביטול</button>
          </div>
        </>
      )}
    </div>
  )
}
