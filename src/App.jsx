import React, { useEffect, useMemo, useRef, useState } from 'react'
import { createStore } from './store.js'
import { loadNames } from './names.js'
import Onboarding from './screens/Onboarding.jsx'
import AuthScreen from './screens/AuthScreen.jsx'
import Admin from './screens/Admin.jsx'

const ADMIN_EMAIL = 'yair.sultanv@gmail.com'
import Deck from './screens/Deck.jsx'
import Matches from './screens/Matches.jsx'
import MatchOverlay from './components/MatchOverlay.jsx'
import { IconDeck, IconHeart, IconStar } from './components/icons.jsx'

export default function App() {
  const [store, setStore] = useState(null)
  const [names, setNames] = useState(null)
  const [fatal, setFatal] = useState(null)
  const [authed, setAuthed] = useState(false)
  const [tab, setTab] = useState('deck') // deck | matches | admin
  const [session, setSession] = useState(null)
  const [room, setRoom] = useState(null)
  const [matches, setMatches] = useState([])
  const [celebration, setCelebration] = useState(null)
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

  const matchNames = useMemo(() => {
    if (!names) return []
    const byId = Object.fromEntries(names.map((n) => [n.id, n]))
    return matches.map((m) => ({ ...m, name: byId[m.nameId] })).filter((m) => m.name)
  }, [matches, names])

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
          onDone={() => setSession(store.session)}
        />
      </div>
    )
  }

  const celebrationName = celebration && names.find((n) => n.id === celebration.nameId)
  const isAdmin = store.mode === 'firebase' && store.authEmail === ADMIN_EMAIL

  if (tab === 'admin' && isAdmin) {
    return (
      <div className="app">
        <header className="appbar">
          <div className="logo">יש שם!</div>
        </header>
        <Admin store={store} names={names} onBack={() => setTab('deck')} />
      </div>
    )
  }

  return (
    <div className="app">
      <header className="appbar">
        <div className="logo">יש שם!</div>
        {room?.parentNames?.length > 0 && (
          <div className="couple" title="בני הזוג בחדר">{room.parentNames.join(' & ')}</div>
        )}
        <div className="appbtns">
          {isAdmin && (
            <button className="iconbtn" title="ניהול" onClick={() => setTab('admin')}>⚙</button>
          )}
          <button className="iconbtn" title="יציאה מהזוג" onClick={async () => { await store.leave(); setSession(null); setTab('deck') }}>⎋</button>
        </div>
      </header>

      {store.mode === 'local' && (
        <div className="demobanner">מצב הדגמה (מכשיר אחד) - אחרי חיבור Firebase תוכלו לגלול כזוג משני טלפונים</div>
      )}
      {store.mode === 'firebase' && !store.partnerJoined && (
        <div className="waiting">
          ממתינים שבן/בת הזוג יצטרפו עם הקוד <b>{store.roomCode}</b> - אפשר כבר להתחיל לגלול
        </div>
      )}

      {tab === 'deck' ? (
        <Deck
          store={store}
          names={names}
          room={room}
          session={session}
        />
      ) : (
        <Matches matches={matchNames} />
      )}

      <nav className="bnav">
        <button className={`ni ${tab === 'deck' ? 'on' : ''}`} onClick={() => setTab('deck')}>
          <IconDeck />שמות
        </button>
        <button className={`ni ${tab === 'matches' ? 'on' : ''}`} onClick={() => setTab('matches')}>
          <IconHeart />התאמות
          {matches.length > 0 && <span className="badge">{matches.length}</span>}
        </button>
      </nav>

      {celebration && celebrationName && (
        <MatchOverlay
          name={celebrationName}
          partnerName={store.partnerName}
          onClose={() => setCelebration(null)}
          onGoMatches={() => { setCelebration(null); setTab('matches') }}
        />
      )}
    </div>
  )
}
