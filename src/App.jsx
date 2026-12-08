import RevealParent from './reveal/RevealParent.jsx'
import React, { useEffect, useMemo, useRef, useState } from 'react'
import { createStore } from './store.js'
import { loadNames, customToName } from './names.js'
import Onboarding from './screens/Onboarding.jsx'
import AuthScreen from './screens/AuthScreen.jsx'
import LegalLinks from './components/LegalLinks.jsx'
import Admin from './screens/Admin.jsx'

const ADMIN_EMAIL = 'yair.sultanv@gmail.com'
import Deck from './screens/Deck.jsx'
import Matches from './screens/Matches.jsx'
import Liked from './screens/Liked.jsx'
import FamilyInvite from './components/FamilyInvite.jsx'
import { makeCustomEntry } from './names.js'
import Tour, { PARENT_TOUR } from './components/Tour.jsx'
import FamilyTable from './guest/FamilyTable.jsx'
import { listenFamily, parentDeletePick, parentDeleteGuestPicks, parentBlockGuest, parentRemoveGuest } from './familyData.js'
import MatchOverlay from './components/MatchOverlay.jsx'
import { IconDeck, IconHeart, IconStar, IconLeave, IconWhatsApp, IconGear } from './components/icons.jsx'
import { whatsappShareUrl } from './invite.js'

export default function App() {
  const [store, setStore] = useState(null)
  const [names, setNames] = useState(null)
  const [fatal, setFatal] = useState(null)
  const [authed, setAuthed] = useState(false)
  const [tab, setTab] = useState('deck') // deck | matches | admin
  useEffect(() => { document.body.dataset.tab = tab }, [tab])
  const [session, setSession] = useState(null)
  const [room, setRoom] = useState(null)
  // Join link from a WhatsApp invite (?code=GX-3450): pre-fills the join form.
  const [initialCode] = useState(() => (() => { const c = new URLSearchParams(window.location.search).get('code')?.toUpperCase() || ''; return /^[A-Z]{2,3}-[0-9]{4}$/.test(c) ? c : '' })())
  const [matches, setMatches] = useState([])
  const [celebration, setCelebration] = useState(null)
  const [confirmLeave, setConfirmLeave] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [deckCount, setDeckCount] = useState('')
  const [showSettings, setShowSettings] = useState(false)
  const [addSignal, setAddSignal] = useState(0)
  const [fam, setFam] = useState('')
  const [codeCopied, setCodeCopied] = useState(false)
  const [showFamily, setShowFamily] = useState(false)
  const [showReveal, setShowReveal] = useState(false)
  const [showTable, setShowTable] = useState(false)
  const [tourOn, setTourOn] = useState(false)
  const [tourSeen, setTourSeen] = useState(true) // true until we know, so nothing flashes
  const [lastSeenFam, setLastSeenFam] = useState(Date.now())
  const [fGuests, setFGuests] = useState([])
  const [fPicks, setFPicks] = useState([])
  const [confirmRestart, setConfirmRestart] = useState(false)
  const restartKey = `yesh-shem:restart:${store?.roomCode || 'local'}:${store?.uid || ''}`
  const [restartAt, setRestartAt] = useState(0)
  useEffect(() => { setRestartAt(Number(localStorage.getItem(restartKey)) || 0) }, [restartKey])
  const [link, setLink] = useState(null)
  const [familyParam] = useState(() => (() => { const c = new URLSearchParams(window.location.search).get('family') || ''; return /^[a-z0-9]{10,40}$/.test(c) ? c : '' })())
  const seenMatchIds = useRef(new Set())
  useEffect(() => { setFam(room?.familyName || '') }, [room?.familyName])
  const matchesReady = useRef(false)

  useEffect(() => {
    Promise.all([createStore(), loadNames()])
      .then(([s, n]) => {
        s.aliases = Object.fromEntries(n.filter((x) => x.aka?.length).map((x) => [x.id, x.aka]))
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
      // A match removed by an undo can form (and celebrate) again later.
      for (const id of [...seenMatchIds.current]) if (!list.some((m) => m.nameId === id)) seenMatchIds.current.delete(id)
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
    const offRoom = store.onRoom((r) => {
      if (r.gone) {
        if (store.selfDeleting) return // I deleted it: my own flow finishes the exit
        store.leave().then(() => { setSession(null); setTab('deck'); alert('החדר נמחק על ידי בן/בת הזוג') })
        return
      }
      setRoom(r)
    })
    return () => { offMatches(); offRoom() }
  }, [store, session])

  // Family link state (only when the room has one); stays invisible otherwise.
  useEffect(() => {
    setLink(null)
    if (!store || !session || !room?.familyCode) return
    return store.onFamilyLink(room.familyCode, setLink)
  }, [store, session, room?.familyCode])

  // Tour flag + "seen recommendations" marker, stored per user (localStorage as cache).
  useEffect(() => {
    if (!store || store.mode !== 'firebase' || !session) return
    const k = `yesh-shem:famtour:${store.uid}`
    const kl = `yesh-shem:famseen:${store.uid}`
    setTourSeen(localStorage.getItem(k) === '1')
    setLastSeenFam(Number(localStorage.getItem(kl)) || 0)
    store.getUserSettings().then((u) => {
      if (u.familyTourSeen) { localStorage.setItem(k, '1'); setTourSeen(true) } else if (localStorage.getItem(k) !== '1') setTourSeen(false)
      if (u.lastSeenFamilyAt) { const t = u.lastSeenFamilyAt.toMillis ? u.lastSeenFamilyAt.toMillis() : Number(u.lastSeenFamilyAt); setLastSeenFam((x) => Math.max(x, t)) }
    })
  }, [store, session])
  const finishTour = () => {
    setTourOn(false); setTourSeen(true)
    localStorage.setItem(`yesh-shem:famtour:${store.uid}`, '1')
    store.setUserSettings({ familyTourSeen: true }).catch(console.error)
  }
  const markFamSeen = () => {
    const t = Date.now(); setLastSeenFam(t)
    localStorage.setItem(`yesh-shem:famseen:${store.uid}`, String(t))
    store.setUserSettings({ lastSeenFamilyAt: t }).catch(console.error)
  }
  const newRecs = fPicks.filter((p) => (p.at || 0) > lastSeenFam).length

  // Recommendations (parents only; rules enforce it). Live while a link exists.
  useEffect(() => {
    setFGuests([]); setFPicks([])
    if (!store || store.mode !== 'firebase' || !room?.familyCode) return
    return listenFamily(store.db, room.familyCode, setFGuests, setFPicks)
  }, [store, room?.familyCode])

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

  if (familyParam) {
    return (
      <div className="app"><div className="empty"><div className="big">🥂</div><div style={{ fontWeight: 700, fontSize: 18 }}>ההזמנה כמעט מוכנה</div><div style={{ marginTop: 6 }}>הכניסה לשולחן המשפחתי תיפתח בקרוב. נסו שוב בעוד כמה ימים.</div></div></div>
    )
  }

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
          {tab === 'deck' && deckCount && <div className="count">{deckCount}</div>}
          <button className="iconbtn gear" title="הגדרות" aria-label="הגדרות" onClick={() => setShowSettings(true)}><IconGear />{store.mode === 'firebase' && !tourSeen && <span className="gearnew">חדש</span>}</button>
          {store.mode === 'firebase' && (
            <button className="iconbtn fam" title="השולחן המשפחתי" aria-label="השולחן המשפחתי" onClick={() => { if (link) { setShowTable(true); markFamSeen() } else setShowFamily(true) }}>🥂{newRecs > 0 && !showTable && <span className="famdot" />}</button>
          )}
        </div>
      </header>

      {store.mode === 'local' && (
        <div className="demobanner">מצב הדגמה (מכשיר אחד) - אחרי חיבור Firebase תוכלו לגלול כזוג משני טלפונים</div>
      )}
      {store.mode === 'firebase' && !tourSeen && !tourOn && (
        <div className="softbanner"><span><b>חדש:</b> אפשר להזמין את המשפחה להמליץ על שמות 🥂</span><button onClick={() => setTourOn(true)}>להסבר</button><button onClick={finishTour} aria-label="סגירה">✕</button></div>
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
          addSignal={addSignal}
          matches={matches}
          restartAt={restartAt}
        />
      ) : tab === 'liked' ? (
        <Liked store={store} names={allNames} room={room} />
      ) : (
        <Matches matches={matchNames} store={store} familyName={room?.familyName} />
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

      {showSettings && (
        <>
          <div className="sheet-back" onClick={() => setShowSettings(false)} />
          <div className="sheet sheet-scroll settings" role="dialog" aria-modal="true">
            <div className="grab" />
            <h2>הגדרות</h2>
            <div className="sgrp">
              {room?.parentNames?.length > 0 && (
                <div className="srow"><span>בני הזוג</span><span className="spill">{room.parentNames.join(' ו')}</span></div>
              )}
              <div className="srow">
                <span>שם משפחה</span>
                <input className="sinput" value={fam} placeholder="למשל: סולטן" onChange={(e) => setFam(e.target.value)}
                  onBlur={() => { const v = fam.trim(); if (v !== (room?.familyName || '')) store.setFamilyName(v).catch(console.error) }} />
              </div>
              <button className="srow" onClick={() => { setShowSettings(false); setTab('deck'); setAddSignal((n) => n + 1) }}><span>הוספת שם משלכם</span><span className="sv">‹</span></button>
            </div>
            {store.mode === 'firebase' && store.roomCode && (
              <div className="sgrp"><button className="srow" onClick={() => { setShowSettings(false); setTourOn(true) }}><span>הדרכה: הזמנת המשפחה</span><span className="sv">‹</span></button></div>
            )}
            {store.mode === 'firebase' && store.roomCode && (
              <div className="sgrp famgrp">
                <button className="srow" onClick={() => { setShowSettings(false); setShowFamily(true) }}><span>🍽️ הזמנת המשפחה להמליץ</span><span className="sv">‹</span></button>
              </div>
            )}
            {store.mode === 'firebase' && store.roomCode && (
              <div className="sgrp"><button className="srow" onClick={() => { setShowSettings(false); setShowReveal(true) }}><span>🎉 מסיבת חשיפת מגדר</span><span className="sv">‹</span></button></div>
            )}
            {store.mode === 'firebase' && store.roomCode && (
              <div className="sgrp">
                <a className="srow" href={whatsappShareUrl(store.roomCode)} target="_blank" rel="noreferrer"><span>הזמנת בן/בת זוג</span><span className="sv"><span dir="ltr">{store.roomCode}</span><span>‹</span></span></a>
              </div>
            )}
            {isAdmin && (
              <div className="sgrp"><button className="srow" onClick={() => { setShowSettings(false); setTab('admin') }}><span>ניהול</span><span className="sv">‹</span></button></div>
            )}
            <div className="sgrp"><button className="srow" onClick={() => { setShowSettings(false); setConfirmRestart(true) }}><span>התחלה מחדש של השמות</span><span className="sv">‹</span></button></div>
            <div className="sgrp"><button className="srow leave" onClick={() => { setShowSettings(false); setConfirmLeave(true) }}><span>יציאה מהחדר</span></button></div>
            <div className="sgrp"><button className="srow leave" onClick={() => { setShowSettings(false); setConfirmDelete(true) }}><span>מחיקת החדר והנתונים שלנו</span></button></div>
            <div className="snote">ההתקדמות נשמרת. אפשר לחזור עם קוד החדר</div>
            <LegalLinks />
          </div>
        </>
      )}
      {tourOn && <Tour steps={PARENT_TOUR} onDone={finishTour} />}

      {showTable && link && (
        <div className="tableover">
          <FamilyTable
            guests={fGuests} picks={fPicks} names={Object.fromEntries((allNames || []).map((n) => [n.id, n]))}
            meUid={store.uid} isParent
            ops={{
              deletePick: (g, p) => parentDeletePick(store.db, room.familyCode, g, p),
              deleteGuestPicks: (g) => parentDeleteGuestPicks(store.db, room.familyCode, g, fPicks),
              block: (g, b) => parentBlockGuest(store.db, room.familyCode, g, b),
              removeGuest: (g) => parentRemoveGuest(store.db, room.familyCode, g, fPicks),
              addToDeck: async (nameId) => {
                if (allNames.some((n) => n.name === nameId)) return
                const rec = fPicks.find((p) => p.nameId === nameId)
                const by = fGuests.find((g) => g.uid === rec?.uid)?.name || ''
                await store.addName(makeCustomEntry(nameId, 'U', by))
              },
            }}
            onBack={() => { setShowTable(false); markFamSeen() }}
            onInvite={() => setShowFamily(true)}
          />
        </div>
      )}

      {showReveal && (
        <div className="tableover"><RevealParent store={store} room={room} onBack={() => setShowReveal(false)} /></div>
      )}
      {showFamily && (
        <FamilyInvite store={store} link={link} parentNames={room?.parentNames} onClose={() => setShowFamily(false)} />
      )}
      {celebration && celebrationName && (
        <MatchOverlay
          name={celebrationName}
          starredBy={celebration.starredBy || []}
          partnerName={store.partnerName}
          onClose={() => setCelebration(null)}
          onGoMatches={() => { setCelebration(null); setTab('matches') }}
        />
      )}
      {confirmRestart && (
        <>
          <div className="sheet-back" onClick={() => setConfirmRestart(false)} />
          <div className="sheet" role="dialog" aria-modal="true">
            <h2>להתחיל את השמות מההתחלה?</h2>
            <div className="sub" style={{ fontSize: 14, lineHeight: 1.7, color: 'var(--ink)' }}>
              תראו שוב את כל השמות מהראשון. הבחירות שלכם נשמרות. אם תשנו החלטה על שם, ההחלטה החדשה תחליף את הישנה.
            </div>
            <button className="cta" style={{ margin: '6px 0 0', width: '100%' }} onClick={() => { const t = Date.now(); localStorage.setItem(restartKey, String(t)); setRestartAt(t); setConfirmRestart(false); setTab('deck') }}>כן, מתחילים מחדש</button>
            <button className="cta secondary" style={{ margin: '10px 0 0', width: '100%' }} onClick={() => setConfirmRestart(false)}>ביטול</button>
          </div>
        </>
      )}

      {confirmDelete && (
        <>
          <div className="sheet-back" onClick={() => !deleting && setConfirmDelete(false)} />
          <div className="sheet" role="dialog" aria-modal="true" aria-label="מחיקת החדר והנתונים">
            <h2>למחוק את החדר והנתונים?</h2>
            <div className="sub" style={{ fontSize: 14, lineHeight: 1.7, color: 'var(--ink)' }}>
              יימחקו לצמיתות: כל ההחלקות, ההתאמות, הדירוגים והשמות שהוספתם, והקישור למשפחה (כולל ההמלצות שלה).
              זה חל על שני ההורים בחדר ואי אפשר לשחזר.
            </div>
            <button className="cta" style={{ margin: '6px 0 0', width: '100%' }} disabled={deleting} onClick={() => setConfirmDelete(false)}>ביטול, משאירים הכול</button>
            <button
              className="cta secondary"
              style={{ margin: '10px 0 0', width: '100%', color: '#C0392B' }}
              disabled={deleting}
              onClick={async () => {
                setDeleting(true)
                try { await store.deleteRoomAndData(); setConfirmDelete(false); setSession(null); setTab('deck') }
                catch (e) { console.error(e); alert('המחיקה לא הושלמה. נסו שוב.') }
                setDeleting(false)
              }}
            >{deleting ? 'מוחק…' : 'מחיקה סופית'}</button>
          </div>
        </>
      )}

      {confirmLeave && (
        <>
          <div className="sheet-back" onClick={() => { setConfirmLeave(false); setCodeCopied(false) }} />
          <div className="sheet" role="dialog" aria-modal="true">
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
