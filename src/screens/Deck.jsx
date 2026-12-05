import React, { useEffect, useMemo, useRef, useState } from 'react'
import { SHOW_MEANINGS, TIER_LABELS, GENDER_LABELS, GENDER_ORDER, genderSet, genderProgressLabel, ORDER_LABELS, STYLES, SYL_OPTIONS, filterPool, orderPool, withAliasSwipes, totalInFilter, normalizeName, makeCustomEntry } from '../names.js'

const SWIPE_THRESHOLD = 90

function CardFace({ entry, family }) {
  return (
    <>
      <div className="bigname">{entry.name}</div>
      {family && <div className="fullname">{entry.name} {family}</div>}
      <div className="tagrow">
        {entry.custom ? <span>{entry.by ? `הוצע ע״י ${entry.by}` : 'שם משלכם'}</span> : (
          <>
            <span>{TIER_LABELS[entry.popularityTier]}</span>
            <span>מקום #{entry.popularityRank}</span>
          </>
        )}
        {!entry.custom && entry.styles?.map((st) => <span key={st}>{st}</span>)}
      </div>
    </>
  )
}

export default function Deck({ store, names, room, session, onCount, addSignal, matches = [], restartAt = 0 }) {
  const [swipes, setSwipes] = useState(null)
  const [filters, setFilters] = useState({ tiers: [1, 2, 3, 4], genders: ['M', 'U'] })
  const [showFilters, setShowFilters] = useState(false)
  const [dragging, setDragging] = useState(false)
  const [showAbout, setShowAbout] = useState(false)
  const [showAdd, setShowAdd] = useState(false)
  const [addText, setAddText] = useState('')
  const [addGender, setAddGender] = useState('M')
  const [addError, setAddError] = useState('')
  const [leaving, setLeaving] = useState(null) // 'left' | 'right'
  const [frozenBack, setFrozenBack] = useState(null) // back card content during the swap
  const [riseId, setRiseId] = useState(null) // front card playing its rise-in animation
  const [history, setHistory] = useState([]) // last swiped names, newest last (session only, max 3)
  const [undoId, setUndoId] = useState(null) // a restored name is shown next
  const [confirmUndo, setConfirmUndo] = useState(false)
  const [toast, setToast] = useState('')
  const [returning, setReturning] = useState(null) // { id, dir }
  const toastTimer = useRef(null)
  useEffect(() => { if (addSignal) setShowAdd(true) }, [addSignal])
  const pinnedIds = useRef([])
  const unfreezeTimer = useRef(null)
  const cardRef = useRef(null)
  const likeStampRef = useRef(null)
  const passStampRef = useRef(null)
  const dragState = useRef(null)

  useEffect(() => {
    store.getSwipes().then(setSwipes)
  }, [store])

  useEffect(() => {
    if (room?.filters) setFilters(room.filters)
  }, [room])

  const pool = useMemo(() => {
    if (!swipes) return []
    const order = filters.order || 'adaptive'
    // Per-parent seed: each parent gets their own adaptive order in a shared room.
    const seed = order === 'adaptive' ? `${store.roomCode || 'local'}|${store.uid || ''}` : store.roomCode || 'local'
    const eff = withAliasSwipes(names, swipes)
    const ordered = orderPool(filterPool(names, eff, filters, restartAt), order, seed, eff)
    let result = ordered
    if (order === 'adaptive') {
      // Keep the two cards already on screen (front + pre-rendered back) in place
      // when taste updates, so the next card never changes under the parent's eye.
      const byId = new Map(ordered.map((n) => [n.id, n]))
      const pinned = pinnedIds.current.map((id) => byId.get(id)).filter(Boolean).slice(0, 2)
      const pinSet = new Set(pinned.map((n) => n.id))
      result = [...pinned, ...ordered.filter((n) => !pinSet.has(n.id))]
    }
    // An undone name comes straight back as the next card, whatever the order.
    if (undoId && !swipes[undoId]) {
      const entry = names.find((n) => n.id === undoId)
      if (entry) result = [entry, ...result.filter((n) => n.id !== undoId)]
    }
    if (order === 'adaptive') pinnedIds.current = result.slice(0, 2).map((n) => n.id)
    return result
  }, [names, swipes, filters, store, undoId, restartAt])

  const letters = useMemo(() => [...new Set(names.filter((n) => !n.custom && !n.hidden).map((n) => n.letter))].sort((a, b) => a.localeCompare(b, 'he')), [names])

  const total = useMemo(() => totalInFilter(names, filters), [names, filters])
  const done = total - pool.length
  const current = pool[0]
  const countText = `${done + 1 > total ? total : done + 1} / ${total}`
  useEffect(() => { onCount?.(countText); return () => onCount?.('') }, [countText])
  const activeFilters = (filters.tiers?.length && filters.tiers.length < 4 ? 1 : 0) + (filters.styles?.length ? 1 : 0) + (filters.syl?.length ? 1 : 0) + (filters.letters?.length ? 1 : 0)

  const MAX_STARS = 5
  const starsUsed = swipes ? Object.values(swipes).filter((x) => x.starred).length : 0
  const starsLeft = Math.max(0, MAX_STARS - starsUsed)

  function decide(decision, starred = false) {
    if (!current || leaving) return
    if (starred && starsLeft === 0) return
    // Freeze the back card on the current next-up name. Without this, the
    // moment the exiting card becomes the new front card, the back card
    // pops to the name after it - and since the back card is the stationary
    // one during the slide-in, the eye reads that as the name jumping.
    setFrozenBack(pool[1] || null)
    setLeaving(decision === 'like' ? 'right' : 'left')
    const star = starred && decision === 'like'
    const nameId = current.id
    const prevDecision = swipes[nameId]?.decision || null
    // A re-swipe overwrites an older choice, so it is not undoable (undo would delete that choice).
    if (swipes[nameId]) setHistory((h) => h.filter((x) => x !== nameId))
    else setHistory((h) => [...h.filter((x) => x !== nameId), nameId].slice(-3))
    setTimeout(async () => {
      setSwipes((s) => ({ ...s, [nameId]: { decision, at: Date.now(), starred: star } }))
      setLeaving(null)
      // The incoming card is keyed fresh below, so it mounts at the back
      // card's pose and rises into the front position - no sideways entry.
      setRiseId(pool[1]?.id ?? null)
      // Unfreeze only after the new front card's slide-in transition (.28s)
      // has finished, so the back card's content change happens fully
      // covered behind it.
      clearTimeout(unfreezeTimer.current)
      unfreezeTimer.current = setTimeout(() => setFrozenBack(null), 300)
      try { await store.swipe(nameId, decision, star, prevDecision) } catch (e) { console.error('swipe failed', e) }
    }, 240)
  }

  function showToast(t) {
    setToast(t)
    clearTimeout(toastTimer.current)
    toastTimer.current = setTimeout(() => setToast(''), 2200)
  }

  async function doUndo() {
    const nameId = history[history.length - 1]
    if (!nameId) return
    setConfirmUndo(false)
    setHistory((h) => h.slice(0, -1))
    setSwipes((s) => { const c = { ...s }; delete c[nameId]; return c })
    const was = swipes[nameId]
    setReturning({ id: nameId, dir: was?.decision === 'pass' ? 'left' : 'right' })
    setTimeout(() => setReturning(null), 400)
    setUndoId(nameId)
    try {
      await store.undoSwipe(nameId)
    } catch (e) {
      console.error('undo failed', e)
      showToast('לא הצלחנו לבטל, נסו שוב')
      store.getSwipes().then(setSwipes)
      setUndoId(null)
    }
  }

  function requestUndo() {
    if (!history.length || leaving) return
    const last = history[history.length - 1]
    if (matches.some((m) => m.nameId === last)) setConfirmUndo(true)
    else doUndo()
  }

  // --- pointer drag ---
  // During the gesture we move the card and fade the stamps by writing
  // straight to the DOM; React state changes only on press/release. A
  // setState-per-pointermove re-rendered the whole card every frame and
  // caused the visible flicker while swiping sideways.
  function applyDrag(dx) {
    if (cardRef.current) cardRef.current.style.transform = `translateX(${dx}px) rotate(${dx / 18}deg)`
    if (likeStampRef.current) likeStampRef.current.style.opacity = Math.min(1, Math.max(0, dx / SWIPE_THRESHOLD))
    if (passStampRef.current) passStampRef.current.style.opacity = Math.min(1, Math.max(0, -dx / SWIPE_THRESHOLD))
  }
  function clearDrag() {
    if (cardRef.current) cardRef.current.style.transform = ''
    if (likeStampRef.current) likeStampRef.current.style.opacity = 0
    if (passStampRef.current) passStampRef.current.style.opacity = 0
  }
  function onPointerDown(e) {
    if (!current || leaving) return
    setRiseId(null) // a grab cancels the rise so the drag owns the transform
    try { cardRef.current?.setPointerCapture(e.pointerId) } catch { /* synthetic or already-released pointer */ }
    dragState.current = { startX: e.clientX }
    setDragging(true)
  }
  function onPointerMove(e) {
    if (!dragState.current) return
    applyDrag(e.clientX - dragState.current.startX)
  }
  function onPointerUp(e) {
    if (!dragState.current) return
    const dx = e.clientX - dragState.current.startX
    dragState.current = null
    setDragging(false)
    clearDrag()
    // RTL: rightward drag (positive dx) = like, matching Tinder's right-swipe
    if (dx > SWIPE_THRESHOLD) decide('like')
    else if (dx < -SWIPE_THRESHOLD) decide('pass')
  }

  function toggleTier(t) {
    const tiers = filters.tiers.includes(t)
      ? filters.tiers.filter((x) => x !== t)
      : [...filters.tiers, t].sort()
    if (tiers.length === 0) return
    const next = { ...filters, tiers }
    setFilters(next)
    store.setFilters(next).catch(console.error)
  }

  function toggleGender(g) {
    const cur = genderSet(filters)
    const genders = cur.includes(g) ? cur.filter((x) => x !== g) : GENDER_ORDER.filter((x) => cur.includes(x) || x === g)
    if (genders.length === 0) return // at least one stays on
    const { gender: _legacy, ...rest } = filters
    const next = { ...rest, genders }
    setFilters(next)
    store.setFilters(next).catch(console.error)
  }

  async function submitAdd() {
    const text = addText.trim()
    if (text.length < 2 || text.length > 20) { setAddError('שם באורך 2 עד 20 תווים'); return }
    const key = normalizeName(text)
    if (names.some((n) => normalizeName(n.name) === key)) { setAddError('השם הזה כבר במאגר'); return }
    try {
      await store.addName(makeCustomEntry(text, addGender, store.myName))
      setAddText(''); setAddError(''); setShowAdd(false)
    } catch (e) {
      console.error('add name failed', e)
      setAddError('לא הצלחנו להוסיף. נסו שוב')
    }
  }

  function toggleIn(key, value) {
    const cur = filters[key] || []
    const arr = cur.includes(value) ? cur.filter((x) => x !== value) : [...cur, value]
    const next = { ...filters, [key]: arr }
    setFilters(next)
    store.setFilters(next).catch(console.error)
  }

  function clearExtra() {
    const next = { ...filters, styles: [], syl: [], letters: [] }
    setFilters(next)
    store.setFilters(next).catch(console.error)
  }

  function setOrder(order) {
    const next = { ...filters, order }
    setFilters(next)
    store.setFilters(next).catch(console.error)
  }

  if (!swipes) return <div className="center-spin">טוען…</div>

  return (
    <>
      <div className="toprow">
        <div className="gchips">
          {GENDER_ORDER.map((g) => (
            <button key={g} className={`gchip ${genderSet(filters).includes(g) ? 'on' : ''}`} aria-pressed={genderSet(filters).includes(g)} onClick={() => toggleGender(g)}>{GENDER_LABELS[g]}</button>
          ))}
          <button className="filterbtn" aria-label="פילטרים" onClick={() => setShowFilters(true)}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M3 5h18l-7 8v6l-4 2v-8z" /></svg>
            {activeFilters > 0 && <b>{activeFilters}</b>}
          </button>
        </div>
      </div>

      <div className="deck">
        {pool.length > 2 && <div className="backcard b1" />}
        {(() => { const back = frozenBack || pool[1]; return back && (
          <div className={`backcard b2 g-${back.gender}`}>
            <CardFace entry={back} family={room?.familyName} />
          </div>
        ) })()}
        {current ? (
          <div
            key={current.id}
            ref={cardRef}
            className={`namecard g-${current.gender} ${dragging ? 'dragging' : ''} ${leaving ? `fly-${leaving}` : ''} ${riseId === current.id ? 'rise' : ''} ${returning?.id === current.id ? `return-${returning.dir}` : ''}`}
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerUp}
            onPointerCancel={onPointerUp}
          >
            <span className="stamp like" ref={likeStampRef}>אהבנו</span>
            <span className="stamp pass" ref={passStampRef}>לא</span>
            <CardFace entry={current} family={room?.familyName} />
            {SHOW_MEANINGS && current.about && (
              <button
                className="aboutbtn"
                onPointerDown={(e) => e.stopPropagation()}
                onClick={() => setShowAbout(true)}
              >על השם</button>
            )}
          </div>
        ) : (
          <div className="empty">
            <div className="big">🎉</div>
            <div style={{ fontWeight: 700, fontSize: 18, color: 'var(--ink)' }}>סיימתם את החבילה!</div>
            <div>גללנו על {total} שמות. אפשר לשנות פילטרים כדי לראות עוד,<br />או לחכות לשמות חדשים שיוסיפו למאגר.</div>
          </div>
        )}
      </div>

      {/* RTL note: first child renders rightmost. Like first = heart on the right,
          pass last = X on the left, matching Tinder's button order. */}
      <div className="actions">
        <button className="abtn like" aria-label="אהבתי" onClick={() => decide('like')} disabled={!current}>♥</button>
        <button className="abtn star" aria-label={`סופר לייק, נשארו ${starsLeft}`} onClick={() => decide('like', true)} disabled={!current || starsLeft === 0}>
          <svg width="34" height="34" viewBox="0 0 24 24" fill="#fff"><path d="M12 2.8l2.8 5.9 6.4.8-4.7 4.4 1.2 6.4L12 17.2 6.3 20.3l1.2-6.4L2.8 9.5l6.4-.8z" /></svg>
          <span className="starleft">{starsLeft}</span>
        </button>
        <button className="abtn pass" aria-label="דלג" onClick={() => decide('pass')} disabled={!current}>✕</button>
        <button className="abtn undo" aria-label="ביטול החלקה אחרונה" onClick={requestUndo} disabled={!history.length || !!leaving}>
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M9 14L4 9l5-5" /><path d="M4 9h10.500a5.500 5.500 0 010 11H11" /></svg>
        </button>
      </div>

      {toast && <div className="toast">{toast}</div>}
      {confirmUndo && (
        <>
          <div className="sheet-back" onClick={() => setConfirmUndo(false)} />
          <div className="sheet" role="dialog" aria-modal="true">
            <h2>לבטל את הלייק?</h2>
            <div className="sub" style={{ fontSize: 14, lineHeight: 1.7, color: 'var(--ink)' }}>הלייק הזה יצר התאמה. ביטול ימחק גם את ההתאמה ואת הדירוגים שלה.</div>
            <button className="cta" style={{ margin: '6px 0 0', width: '100%' }} onClick={() => setConfirmUndo(false)}>משאירים</button>
            <button className="cta secondary" style={{ margin: '10px 0 0', width: '100%' }} onClick={doUndo}>מבטלים ומוחקים את ההתאמה</button>
          </div>
        </>
      )}

      {showAbout && current?.about && (
        <>
          <div className="sheet-back" onClick={() => setShowAbout(false)} />
          <div className="sheet" role="dialog" aria-modal="true">
            <h2 className="serif">{current.name}</h2>
            <div className="aboutlabel">משמעות</div>
            <div className="abouttext">{current.about.m}</div>
            {current.about.f && (
              <>
                <div className="aboutlabel">הידעת?</div>
                <div className="abouttext">{current.about.f}</div>
              </>
            )}
            {current.about.src && (
              <div className="aboutsrc">
                מקור: <a href={current.about.url} target="_blank" rel="noreferrer">{current.about.src}</a>
              </div>
            )}
            <button className="cta" style={{ margin: '10px 0 0', width: '100%' }} onClick={() => setShowAbout(false)}>סגירה</button>
          </div>
        </>
      )}


      {showAdd && (
        <>
          <div className="sheet-back" onClick={() => setShowAdd(false)} />
          <div className="sheet" role="dialog" aria-modal="true">
            <h2>הוספת שם</h2>
            <div className="sub">השם יופיע בחבילה של שני ההורים, בראש התור</div>
            <input
              className="input" style={{ margin: '4px 0 12px', width: '100%' }}
              placeholder="הקלידו שם" value={addText} maxLength={20} autoFocus
              onChange={(e) => { setAddText(e.target.value); setAddError('') }}
              onKeyDown={(e) => { if (e.key === 'Enter') submitAdd() }}
            />
            <div className="fchips" style={{ marginBottom: 12 }}>
              <button className={`fchip ${addGender === 'M' ? 'on2' : ''}`} aria-pressed={addGender === 'M'} onClick={() => setAddGender('M')}>בן</button>
              <button className={`fchip ${addGender === 'U' ? 'on2' : ''}`} aria-pressed={addGender === 'U'} onClick={() => setAddGender('U')}>ניטרלי</button>
              <button className={`fchip ${addGender === 'F' ? 'on2' : ''}`} aria-pressed={addGender === 'F'} onClick={() => setAddGender('F')}>בת</button>
            </div>
            {addError && <div className="adderr">{addError}</div>}
            <button className="cta" style={{ margin: '4px 0 0', width: '100%' }} onClick={submitAdd}>הוספה לחבילה</button>
          </div>
        </>
      )}

      {showFilters && (
        <>
          <div className="sheet-back" onClick={() => setShowFilters(false)} />
          <div className="sheet sheet-scroll" role="dialog" aria-modal="true">
            <h2>סינון השמות</h2>
            <div className="sub">הפילטרים משותפים לשני ההורים</div>
            <div className="fgroup">
              <div className="fl">פופולריות (לפי נתוני הלמ"ס)</div>
              <div className="fchips">
                {[1, 2, 3, 4].map((t) => (
                  <button key={t} className={`fchip ${filters.tiers.includes(t) ? 'on' : ''}`} aria-pressed={filters.tiers.includes(t)} onClick={() => toggleTier(t)}>
                    {TIER_LABELS[t]}
                  </button>
                ))}
              </div>
            </div>
            <div className="fgroup">
              <div className="fl">סגנון</div>
              <div className="fchips">
                {STYLES.map((st) => (
                  <button key={st} className={`fchip ${(filters.styles || []).includes(st) ? 'on' : ''}`} aria-pressed={(filters.styles || []).includes(st)} onClick={() => toggleIn('styles', st)}>{st}</button>
                ))}
              </div>
            </div>
            <div className="fgroup">
              <div className="fl">אורך</div>
              <div className="fchips">
                {SYL_OPTIONS.map((o) => (
                  <button key={o.key} className={`fchip ${(filters.syl || []).includes(o.key) ? 'on' : ''}`} aria-pressed={(filters.syl || []).includes(o.key)} onClick={() => toggleIn('syl', o.key)}>{o.label}</button>
                ))}
              </div>
            </div>
            <div className="fgroup">
              <div className="fl">אות ראשונה</div>
              <div className="fchips letters">
                {letters.map((l) => (
                  <button key={l} className={`fchip ${(filters.letters || []).includes(l) ? 'on' : ''}`} aria-pressed={(filters.letters || []).includes(l)} onClick={() => toggleIn('letters', l)}>{l}</button>
                ))}
              </div>
              {((filters.styles || []).length + (filters.syl || []).length + (filters.letters || []).length) > 0 && (
                <button className="clearlink" onClick={clearExtra}>ניקוי סגנון, אורך ואות</button>
              )}
            </div>
            <div className="fgroup">
              <div className="fl">סדר הצגה</div>
              <div className="fchips">
                {Object.entries(ORDER_LABELS).map(([key, label]) => (
                  <button key={key} className={`fchip ${(filters.order || 'adaptive') === key ? 'on2' : ''}`} aria-pressed={(filters.order || 'adaptive') === key} onClick={() => setOrder(key)}>
                    {label}
                  </button>
                ))}
              </div>
            </div>
            <div className="fgroup">
              <div className="fl">מגדר</div>
              <div className="fchips">
                {GENDER_ORDER.map((g) => (
                  <button key={g} className={`fchip ${genderSet(filters).includes(g) ? 'on' : ''}`} aria-pressed={genderSet(filters).includes(g)} onClick={() => toggleGender(g)}>{GENDER_LABELS[g]}</button>
                ))}
              </div>
            </div>
            <button className="cta" style={{ margin: '4px 0 0', width: '100%' }} onClick={() => setShowFilters(false)}>
              שמירה · {pool.length + done} שמות בחבילה
            </button>
          </div>
        </>
      )}
    </>
  )
}
