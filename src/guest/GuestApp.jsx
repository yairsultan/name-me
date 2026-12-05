import LegalLinks from '../components/LegalLinks.jsx'
import React, { useEffect, useMemo, useRef, useState } from 'react'
import { loadNames, orderPool, normalizeName, TIER_LABELS, GENDER_LABELS, GENDER_ORDER } from '../names.js'
import { GuestStore } from './guestStore.js'
import { listenFamily, guestPick, guestUnpick } from '../familyData.js'
import FamilyTable from './FamilyTable.jsx'
import Tour, { GUEST_TOUR } from '../components/Tour.jsx'

const AVATARS = ['🦊', '🐼', '🐯', '🦁', '🐨', '🐸', '🦄', '🐙', '🦉', '🐻', '🐰', '🐥']
const MAX_PICKS = 10

export default function GuestApp({ code }) {
  const [phase, setPhase] = useState('loading') // loading | invalid | parent | join | deck | blocked
  const [store, setStore] = useState(null)
  const [names, setNames] = useState([])
  const [link, setLink] = useState(null)
  const [me, setMe] = useState(null)
  const [guests, setGuests] = useState([])
  const [picks, setPicks] = useState([])
  const [view, setView] = useState('deck') // deck | table
  const [name, setName] = useState('')
  const [avatar, setAvatar] = useState(AVATARS[0])
  const [genders, setGenders] = useState(GENDER_ORDER)
  const [passed, setPassed] = useState(() => { try { return JSON.parse(localStorage.getItem(`yesh-shem:gpass:${code}`)) || [] } catch { return [] } })
  const [leaving, setLeaving] = useState(null)
  const [toast, setToast] = useState('')
  const [err, setErr] = useState('')
  const [showAdd, setShowAdd] = useState(false)
  const [tour, setTour] = useState(false)
  const [also, setAlso] = useState('')
  const seenPicks = useRef(null)
  const [q, setQ] = useState('')
  const busy = useRef(false)

  useEffect(() => {
    (async () => {
      try {
        const [cfgRes, all] = await Promise.all([fetch('./firebase-config.json', { cache: 'no-store' }), loadNames()])
        setNames(all)
        const st = new GuestStore(await cfgRes.json(), code)
        await st.init()
        setStore(st)
        const l = await st.getLink().catch(() => null)
        if (!l || l.active === false) return setPhase('invalid')
        setLink(l)
        if ((l.parentUids || []).includes(st.uid)) return setPhase('parent')
        const g = await st.getMe().catch(() => null)
        if (g) { setMe(g); setPhase(g.blocked ? 'blocked' : 'deck') } else setPhase('join')
      } catch (e) { console.error(e); setPhase('invalid') }
    })()
  }, [code])

  useEffect(() => {
    if (!store || !me) return
    return listenFamily(store.db, code, (g) => { setGuests(g); const mine = g.find((x) => x.uid === store.uid); if (mine) { setMe(mine); if (mine.blocked) setPhase('blocked'); else setPhase((p) => (p === 'blocked' ? 'deck' : p)) } }, setPicks)
  }, [store, !!me])

  const namesById = useMemo(() => Object.fromEntries(names.map((n) => [n.id, n])), [names])

  // First-join tour (flag lives on the guest doc).
  useEffect(() => { if (phase === 'deck' && me && me.tourSeen === false && view === 'deck') setTour(true) }, [phase, me?.tourSeen, view])

  // Other guests picking the same name: soft toast for the earlier picker.
  useEffect(() => {
    if (!store) return
    const prev = seenPicks.current
    seenPicks.current = new Set(picks.map((p) => p.id))
    if (!prev) return
    const mine = new Set(picks.filter((p) => p.uid === store.uid).map((p) => p.nameId))
    const fresh = picks.filter((p) => !prev.has(p.id) && p.uid !== store.uid && mine.has(p.nameId))
    if (fresh.length) {
      const g = guests.find((x) => x.uid === fresh[0].uid)
      flash(`${g?.name || 'מישהו'} גם בחר/ה את ${namesById[fresh[0].nameId]?.name || fresh[0].nameId}`)
    }
  }, [picks])

  const myPicks = useMemo(() => new Set(picks.filter((p) => p.uid === store?.uid).map((p) => p.nameId)), [picks, store])
  const pool = useMemo(() => {
    if (!store) return []
    const ps = new Set(passed)
    const base = names.filter((n) => !n.custom && !n.hidden && genders.includes(n.gender) && !myPicks.has(n.id) && !ps.has(n.id))
    return orderPool(base, 'random', `${code}|${store.uid}`, {})
  }, [names, genders, myPicks, passed, store, code])
  const current = pool[0]
  const back = pool[1]
  const normalUsed = (me?.pickCount || 0) - (me?.starName ? 1 : 0)
  const picksLeft = MAX_PICKS - normalUsed
  const starAvailable = !me?.starName

  function flash(t) { setToast(t); setTimeout(() => setToast(''), 2000) }

  async function join() {
    const n = name.trim()
    if (n.length < 1) return setErr('איך קוראים לכם?')
    setErr('')
    try { await store.join(n, avatar); setMe(await store.getMe()); setPhase('deck') } catch (e) { console.error(e); setErr('לא הצלחנו להצטרף, נסו שוב') }
  }

  function decide(kind) {
    if (!current || leaving || busy.current) return
    if (kind === 'like' && picksLeft <= 0) return flash('הגעתם ל-10 המלצות. אפשר למחוק אחת בשולחן 🥂')
    if (kind === 'star' && !starAvailable) return
    busy.current = true
    const entry = current
    setLeaving(kind === 'pass' ? 'left' : 'right')
    setTimeout(async () => {
      if (kind === 'pass') {
        const next = [...passed, entry.id]
        setPassed(next); localStorage.setItem(`yesh-shem:gpass:${code}`, JSON.stringify(next))
      } else {
        try {
          const others = picks.filter((p) => p.nameId === entry.id && p.uid !== store.uid).map((p) => guests.find((g) => g.uid === p.uid)?.name).filter(Boolean)
          await guestPick(store.db, code, store.uid, me, entry.id, kind === 'star')
          if (others.length) { setAlso(`גם ${others.join(' ו')} בחר/ה את ${entry.name}! 🥂`); setTimeout(() => setAlso(''), 2800) }
        } catch (e) { console.error(e); flash('לא הצלחנו לשמור, נסו שוב') }
      }
      setLeaving(null); busy.current = false
    }, 240)
  }

  const MAX_CUSTOM = 3
  const customLeft = MAX_CUSTOM - (me?.customCount || 0)
  const qn = normalizeName(q)
  const matchesQ = qn.length >= 1 ? names.filter((n) => !n.custom && !n.hidden && normalizeName(n.name).includes(qn) && !myPicks.has(n.id)).slice(0, 6) : []
  const exact = names.find((n) => !n.custom && normalizeName(n.name) === qn)
  const validNew = /^[\u05D0-\u05EA]{2,20}$/.test(qn) && !exact && !myPicks.has(qn)

  async function addFromSheet(nameId, custom) {
    if (picksLeft <= 0) return flash('הגעתם ל-10 המלצות. אפשר למחוק אחת בשולחן 🥂')
    try {
      const others = picks.filter((p) => p.nameId === nameId && p.uid !== store.uid).map((p) => guests.find((g) => g.uid === p.uid)?.name).filter(Boolean)
      await guestPick(store.db, code, store.uid, me, nameId, false, custom); setShowAdd(false); setQ('')
      if (others.length) { setAlso(`גם ${others.join(' ו')} בחר/ה את ${namesById[nameId]?.name || nameId}! 🥂`); setTimeout(() => setAlso(''), 2800) } else flash('נוסף להמלצות שלכם')
    } catch (e) { console.error(e); flash('לא הצלחנו לשמור, נסו שוב') }
  }

  const tableOps = {
    deletePick: (g, p) => guestUnpick(store.db, code, store.uid, me, p.nameId),
  }

  if (phase === 'loading') return <div className="app"><div className="center-spin">טוען…</div></div>
  if (phase === 'invalid') return <div className="app"><div className="empty"><div className="big">🥂</div><div style={{ fontWeight: 700, fontSize: 18, color: 'var(--ink)' }}>הקישור לא פעיל</div><div style={{ marginTop: 6 }}>בקשו מההורים קישור חדש.</div></div></div>
  if (phase === 'parent') return <div className="app"><div className="empty"><div className="big">👋</div><div style={{ fontWeight: 700, fontSize: 18, color: 'var(--ink)' }}>זה הקישור שלכם להזמנה</div><div style={{ marginTop: 6 }}>את הקישור שולחים לבני המשפחה. הם יראו כאן את דף ההצטרפות.</div></div></div>
  if (phase === 'blocked') return <div className="app"><div className="empty"><div className="big">🙈</div><div>ההורים השהו את ההמלצות שלכם.</div></div></div>

  if (phase === 'join') {
    const who = (link?.parentNames || []).join(' ו') || 'ההורים'
    return (
      <div className="app">
        <header className="appbar"><div className="logo" dir="ltr">NameMe</div></header>
        <div className="panel" style={{ margin: '12px 20px' }}>
          <div className="big" style={{ fontSize: 40, textAlign: 'center' }}>🥂</div>
          <h2 style={{ textAlign: 'center', margin: '6px 0' }}>{who} מזמינים אתכם</h2>
          <div className="sub" style={{ textAlign: 'center', lineHeight: 1.7 }}>מחליקים על שמות ומציעים עד {MAX_PICKS} שמות אהובים. אי אפשר לראות מה ההורים בחרו.</div>
          <input className="input" placeholder="איך קוראים לכם?" maxLength={30} value={name} onChange={(e) => setName(e.target.value)} />
          <div className="avgrid">{AVATARS.map((a) => <button key={a} className={`avopt ${avatar === a ? 'on' : ''}`} aria-pressed={avatar === a} onClick={() => setAvatar(a)}>{a}</button>)}</div>
          {err && <div className="err">{err}</div>}
          <button className="cta" style={{ width: '100%', margin: '12px 0 0' }} onClick={join}>בואו נתחיל</button>
          <LegalLinks />
        </div>
      </div>
    )
  }

  if (view === 'table') {
    return (
      <div className="app">
        <FamilyTable guests={guests} picks={picks} names={namesById} meUid={store.uid} isParent={false} ops={tableOps} onBack={() => setView('deck')} />
      </div>
    )
  }

  return (
    <div className="app">
      <header className="appbar">
        <div className="logo" dir="ltr">NameMe</div>
        <div className="appbtns">
          <button className="iconbtn fam" aria-label="השולחן המשפחתי" onClick={() => setView('table')}>🥂</button>
          <div className="count">נשארו {Math.max(0, picksLeft)}</div>
        </div>
      </header>
      <div className="toprow guesttop">
        <button className="addp" onClick={() => setShowAdd(true)}>＋ הוספת שם</button>
        <div className="gchips">
          {GENDER_ORDER.map((g) => (
            <button key={g} className={`gchip ${genders.includes(g) ? 'on' : ''}`} aria-pressed={genders.includes(g)} onClick={() => setGenders((s) => (s.includes(g) ? (s.length > 1 ? s.filter((x) => x !== g) : s) : [...s, g]))}>{GENDER_LABELS[g]}</button>
          ))}
        </div>
      </div>
      <div className="deck">
        {pool.length > 2 && <div className="backcard b1" />}
        {back && <div className={`backcard b2 g-${back.gender}`}><div className="bigname">{back.name}</div></div>}
        {current ? (
          <div key={current.id} className={`namecard g-${current.gender} ${leaving ? `fly-${leaving}` : ''}`}>
            <div className="bigname">{current.name}</div>
            <div className="tagrow"><span>{TIER_LABELS[current.popularityTier]}</span></div>
          </div>
        ) : (
          <div className="empty"><div className="big">🎉</div><div style={{ fontWeight: 700, fontSize: 18, color: 'var(--ink)' }}>סיימתם את השמות!</div><div>אפשר לראות את ההמלצות של כולם בשולחן 🥂</div></div>
        )}
      </div>
      <div className="actions">
        <button className="abtn like" aria-label="אהבתי" onClick={() => decide('like')} disabled={!current || picksLeft <= 0}>♥</button>
        <button className="abtn star" aria-label="הכוכב שלי" onClick={() => decide('star')} disabled={!current || !starAvailable}>
          <svg width="34" height="34" viewBox="0 0 24 24" fill="#fff"><path d="M12 2.8l2.8 5.9 6.4.8-4.7 4.4 1.2 6.4L12 17.2 6.3 20.3l1.2-6.4L2.8 9.5l6.4-.8z" /></svg>
          <span className="starleft">{starAvailable ? 1 : 0}</span>
        </button>
        <button className="abtn pass" aria-label="דלג" onClick={() => decide('pass')} disabled={!current}>✕</button>
      </div>
      {toast && <div className="toast">{toast}</div>}
      {also && <div className="alsopop">{also}</div>}
      {tour && <Tour steps={GUEST_TOUR} onDone={() => { setTour(false); store.markTourSeen().catch(console.error) }} />}
      {showAdd && (
        <>
          <div className="sheet-back" onClick={() => setShowAdd(false)} />
          <div className="sheet" role="dialog" aria-modal="true">
            <div className="grab" />
            <h2>הוספת שם</h2>
            <div className="sub">מחפשים שם קיים או מקלידים שם חדש. נחשב כאחד מ-{MAX_PICKS} ההמלצות שלכם.</div>
            <input className="input" autoFocus placeholder="הקלידו שם" maxLength={20} value={q} onChange={(e) => setQ(e.target.value)} />
            {matchesQ.map((n) => (
              <button key={n.id} className="res" onClick={() => addFromSheet(n.id, false)}><span>{n.name}</span><small>קיים במאגר · ＋ להמליץ</small></button>
            ))}
            {validNew && customLeft > 0 && (
              <button className="res new" onClick={() => addFromSheet(qn, true)}><span>＋ להוסיף את "{qn}" כשם חדש</span><small>נשארו {customLeft} שמות חדשים</small></button>
            )}
            {validNew && customLeft <= 0 && <div className="sub" style={{ marginTop: 10 }}>אפשר להוסיף עד {MAX_CUSTOM} שמות חדשים. אפשר עדיין להמליץ על שמות מהמאגר.</div>}
            {qn.length > 0 && !validNew && matchesQ.length === 0 && !exact && <div className="sub" style={{ marginTop: 10 }}>שם חדש: 2 עד 20 אותיות בעברית.</div>}
            <div className="snote">שם חדש מופיע אצל ההורים ובשולחן המשפחה עם תג "הוצע". ההורים יכולים למחוק אותו.</div>
          </div>
        </>
      )}
    </div>
  )
}
