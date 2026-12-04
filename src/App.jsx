import React, { useEffect, useMemo, useRef, useState } from 'react'
import { createStore } from './store.js'
import { loadNames, customToName } from './names.js'
import Onboarding from './screens/Onboarding.jsx'
import AuthScreen from './screens/AuthScreen.jsx'
import Admin from './screens/Admin.jsx'

const ADMIN_EMAIL = 'yair.sultanv@gmail.com'
import Deck from './screens/Deck.jsx'
import Matches from './screens/Matches.jsx'
import Liked from './screens/Liked.jsx'
import MatchOverlay from './components/MatchOverlay.jsx'
import { IconDeck, IconHeart, IconStar, IconLeave, IconWhatsApp } from './components/icons.jsx'
import { whatsappShareUrl } from './invite.js'

export default function App() {
  const [store, setStore] = useState(null)
  const [names, setNames] = useState(null)
  const [fatal, setFatal] = useState(null)
  const [authed, setAuthed] = useState(false)
  const [tab, setTab] = useState('deck') // deck | matches | admin
  const [session, setSession] = useState(null)
  const [room, setRoom] = useState(null)
  // Join link from a WhatsApp invite (?code=GX-3450): pre-fills the join form.
  const [initialCode] = useState(() => new URLSearchParams(window.location.search).get('code')?.toUpperCase() || '')
  const [matches, setMatches] = useState([])
  const [celebration, setCelebration] = useState(null)
  const [confirmLeave, setConfirmLeave] = useState(false)
  const [deckCount, setDeckCount] = useState('')
  const [codeCopied, setCodeCopied] = useState(false)
  const seenMatchIds = useRef(new Set())
  const matchesReady = useRef(false)

  useEffect(() => {
    Promise.all([createStore(), loadNames()])
      .then(([s, n]) => {
        setStore(s)
        setNames(n)
        setAuthed(s.mode === 'local' || !!s.authenticated)
        setSession(s.session)
      })
      .catch((e) => setFatal(e.message || String(e)))
  }, [])

  useEffect(() => {
    if (!store || !session) return
    const offMatches = store.onMatches((list) => {
      setMatches(list)
      if (!matchesReady.current) {
        list.forEach((m) => seenMatchIds.current.add(m.nameId))
        matchesReady.current = true
        return
      }
      const fresh = list.find((m) => !seenMatchIds.current.has(m.nameId))
      if (fresh) {
        seenMatchIds.current.add(fresh.nameId)
        setCelebration(fresh)
      }
    })
    const offRoom = store.onRoom((r) => setRoom(r))
    return () => { offMatches(); offRoom() }
  }, [store, session])

  // CBS pool plus names the parents typed in (synced through the room doc).
  const allNames = useMemo(() => {
    if (!names) return null
    const extra = (room?.customNames || []).map(customToName)
    return extra.length ? [...names, ...extra] : names
  }, [names, room])

  const matchNames = useMemo(() => {
    if (!allNames) return []
    const byId = Object.fromEntries(allNames.map((n) => [n.id, n]))
    return matches.map((m) => ({ ...m, name: byId[m.nameId] })).filter((m) => m.name)
  }, [matches, allNames])

  if (fatal) return <div className="app"><div className="empty"><div className="big">😕</div><div>{fatal}</div></div></div>
  if (!store || !names) return <div className="app"><div className="center-spin">טוען…</div></div>

  if (store.mode === 'firebase' && !authed) {
    return (
      <div className="app">
        <AuthScreen
          store={store}
          onDone={() => { setAuthed(true); setSession(store.session) }}
        />
      </div>
    )
  }

  if (!session) {
    return (
      <div className="app">
        <Onboarding
          store={store}
          initialCode={initialCode}
          onDone={() => setSession(store.session)}
        />
      </div>
    )
  }

  const celebrationName = celebration && allNames.find((n) => n.id === celebration.nameId)
  const isAdmin = store.mode === 'firebase' && store.authEmail === ADMIN_EMAIL

  if (tab === 'admin' && isAdmin) {
    return (
      <div className="app">
        <header className="appbar">
          <div className="logo" dir="ltr">NameMe</div>
        </header>
        <Admin store={store} names={names} onBack={() => setTab('deck')} />
      </div>
    )
  }

  return (
    <div className="app">
      <header className="appbar">
        <div className="logo" dir="ltr">NameMe</div>
        <div className="appbtns">
          {room?.parentNames?.length > 0 && (
            <div className="couple" title="בני הזוג בחדר">{room.parentNames.join(' & ')}</div>
          )}
          {isAdmin && (
            <button className="iconbtn" title="ניהול" onClick={() => setTab('admin')}>⚙</button>
          )}
          <button className="iconbtn ghost" title="יציאה מהזוג" onClick={() => setConfirmLeave(true)}><IconLeave /></button>
          {tab === 'deck' && deckCount && <div className="count">{deckCount}</div>}
        </div>
      </header>

      {store.mode === 'local' && (
        <div className="demobanner">מצב הדגמה (מכשיר אחד) - אחרי חיבור Firebase תוכלו לגלול כזוג משני טלפונים</div>
      )}
      {store.mode === 'firebase' && !store.partnerJoined && (
        <div className="waiting">
          ממתינים שבן/בת הזוג יצטרפו עם הקוד <b>{store.roomCode}</b> - אפשר כבר להתחיל לגלול
          <a className="waitshare" href={whatsappShareUrl(store.roomCode)} target="_blank" rel="noreferrer">
            <IconWhatsApp size={13} /> שיתוף ההזמנה
          </a>
        </div>
      )}

      {tab === 'deck' ? (
        <Deck
          store={store}
          names={allNames}
          room={room}
          session={session}
          onCount={setDeckCount}
        />
      ) : tab === 'liked' ? (
        <Liked store={store} names={allNames} room={room} />
      ) : (
        <Matches matches={matchNames} store={store} />
      )}

      <nav className="bnav">
        <button className={`ni ${tab === 'deck' ? 'on' : ''}`} onClick={() => setTab('deck')}>
          <IconDeck />שמות
        </button>
        <button className={`ni ${tab === 'matches' ? 'on' : ''}`} onClick={() => setTab('matches')}>
          <IconHeart />התאמות
          {matches.length > 0 && <span className="badge">{matches.length}</span>}
        </button>
        <button className={`ni ${tab === 'liked' ? 'on' : ''}`} onClick={() => setTab('liked')}>
          <IconStar />אהבתי
        </button>
      </nav>

      {celebration && celebrationName && (
        <MatchOverlay
          name={celebrationName}
          starredBy={celebration.starredBy || []}
          partnerName={store.partnerName}
          onClose={() => setCelebration(null)}
          onGoMatches={() => { setCelebration(null); setTab('matches') }}
        />
      )}
      {confirmLeave && (
        <>
          <div className="sheet-back" onClick={() => { setConfirmLeave(false); setCodeCopied(false) }} />
          <div className="sheet">
            <h2>יוצאים מהזוג?</h2>
            <div className="sub" style={{ fontSize: 14, lineHeight: 1.7, color: 'var(--ink)' }}>
              ההתקדמות שלכם נשמרת - כל ההחלקות וההתאמות יחכו לכם כאן.
              כדי לחזור, פשוט נכנסים שוב עם קוד החדר:
            </div>
            <button
              className="leavecode"
              onClick={async () => {
                try { await navigator.clipboard.writeText(store.roomCode || '') } catch { /* clipboard blocked - the code is still on screen */ }
                setCodeCopied(true)
              }}
            >{store.roomCode}</button>
            <div className="leavehint">{codeCopied ? 'הקוד הועתק ✓' : 'הקישו על הקוד להעתקה'}</div>
            <button className="cta" style={{ margin: '6px 0 0', width: '100%' }} onClick={() => { setConfirmLeave(false); setCodeCopied(false) }}>נשארים</button>
            <button
              className="cta secondary"
              style={{ margin: '10px 0 0', width: '100%' }}
              onClick={async () => { await store.leave(); setConfirmLeave(false); setCodeCopied(false); setSession(null); setTab('deck') }}
            >יוצאים</button>
          </div>
        </>
      )}
    </div>
  )
}
