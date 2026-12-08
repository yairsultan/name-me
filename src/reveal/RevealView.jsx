import React, { useEffect, useMemo, useState } from 'react'
import {
  listenReveal, joinPerson, setGuess, addSuggestion, toggleHeart, removeSuggestion, rank,
  cleanText, MAX_PERSON, MAX_NAME,
} from './revealData.js'

const G = { boy: { label: 'בן', icon: '💙' }, girl: { label: 'בת', icon: '💗' }, both: { label: 'שניהם', icon: '💜' } }
const MEDAL = ['🥇', '🥈', '🥉']

// The whole event screen. Used by guests (standalone link) and by parents
// (from settings, with `onBack` and `manage`). Everything is live (onSnapshot).
export default function RevealView({ db, code, ev, defaultName = '', onBack, manage }) {
  const storeKey = `yesh-shem:reveal:${code}`
  const [me, setMe] = useState(() => { try { return JSON.parse(localStorage.getItem(storeKey)) } catch { return null } })
  const [nameIn, setNameIn] = useState(defaultName)
  const [data, setData] = useState({ people: [], sugs: [], hearts: [] })
  const [tab, setTab] = useState('guess') // guess | names | rank
  const [rt, setRt] = useState('all') // all | boy | girl
  const [sugName, setSugName] = useState('')
  const [sugG, setSugG] = useState('boy')
  const [msg, setMsg] = useState('')
  const [err, setErr] = useState('')
  const [open, setOpen] = useState({})
  const closed = ev?.closed === true

  useEffect(() => listenReveal(db, code, setData), [db, code])
  useEffect(() => { setNameIn((v) => v || defaultName) }, [defaultName])
  useEffect(() => { if (!msg) return; const t = setTimeout(() => setMsg(''), 2600); return () => clearTimeout(t) }, [msg])

  const run = async (fn) => { setErr(''); try { return await fn() } catch (e) { console.error(e); setErr('משהו השתבש, נסו שוב'); } }

  const enter = () => run(async () => {
    const p = await joinPerson(db, code, nameIn)
    if (!p) return
    localStorage.setItem(storeKey, JSON.stringify(p)); setMe(p)
  })

  const mine = data.people.find((p) => p.id === me?.key)
  const myGuess = mine?.guess || ''
  const guessers = useMemo(() => ({
    boy: data.people.filter((p) => p.guess === 'boy').sort((a, b) => a.name.localeCompare(b.name, 'he')),
    girl: data.people.filter((p) => p.guess === 'girl').sort((a, b) => a.name.localeCompare(b.name, 'he')),
  }), [data.people])
  const myHearts = new Set(data.hearts.filter((h) => h.pkey === me?.key).map((h) => h.skey))
  const ranked = useMemo(() => rank(data.sugs, data.hearts, rt), [data.sugs, data.hearts, rt])
  const mySugs = data.sugs.filter((s) => s.byKey === me?.key)

  const guess = (g) => run(() => setGuess(db, code, me, myGuess === g ? '' : g))
  const suggest = () => run(async () => {
    const r = await addSuggestion(db, code, me, sugName, sugG)
    if (r.ok) { setSugName(''); setMsg('ההצעה נוספה') } else if (r.why === 'dup') setMsg('השם כבר קיים, אפשר לתת לו לב בדירוג')
  })
  const heart = (s) => run(() => toggleHeart(db, code, me, s.key, myHearts.has(s.key)))

  const head = (
    <div className="fhead">
      {onBack && <button className="iconbtn" aria-label="חזרה" onClick={onBack}>›</button>}
      <div className="ftitle">{me ? `שלום ${me.name}` : 'מסיבת חשיפת מגדר'} 🎉</div>
      {closed && <span className="rv-closed">נסגר</span>}
    </div>
  )

  if (!me) {
    const who = (ev?.parentNames || []).join(' ו') || 'ההורים'
    return (
      <div className={'rv' + (onBack ? ' ftable' : '')}>
        {head}
        <div className="rv-hero">🎉</div>
        <div className="rv-h1">מסיבת החשיפה של {who}</div>
        <div className="rv-sub">מנחשים בן או בת, מציעים שמות ונותנים לבבות. מספיק שם אחד כדי להיכנס.</div>
        <div className="rv-card">
          <label className="rv-sub" htmlFor="rvname">איך קוראים לך?</label>
          <input id="rvname" className="rv-in" value={nameIn} maxLength={MAX_PERSON} placeholder="השם שלך"
            onChange={(e) => setNameIn(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && enter()} />
          <div className="rv-hint">חוזרים עם אותו שם? ההצבעות שלך חוזרות.</div>
        </div>
        {err && <div className="rv-err">{err}</div>}
        <button className="cta" disabled={!cleanText(nameIn, MAX_PERSON)} onClick={enter}>כניסה</button>
        {!onBack && <div className="rv-hint" style={{ textAlign: 'center' }}>כל מי שנכנס לקישור רואה את הניחושים והשמות</div>}
      </div>
    )
  }

  return (
    <div className={'rv' + (onBack ? ' ftable' : '')}>
      {head}
      <div className="rv-tabs" role="tablist">
        {[['guess', 'ניחוש'], ['names', 'שמות'], ['rank', 'דירוג']].map(([k, l]) => (
          <button key={k} role="tab" aria-selected={tab === k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)}>{l}</button>
        ))}
      </div>
      {closed && <div className="rv-note">האירוע נסגר. אפשר לצפות בלבד.</div>}
      {err && <div className="rv-err">{err}</div>}
      {msg && <div className="rv-toast" role="status">{msg}</div>}

      {tab === 'guess' && (
        <>
          <div className="rv-card"><div className="rv-h2">מי יהיה? 💙💗</div><div className="rv-sub">לחיצה חוזרת מבטלת. אפשר לשנות בכל רגע.</div></div>
          <div className="rv-guess">
            {['boy', 'girl'].map((g) => (
              <button key={g} disabled={closed} aria-pressed={myGuess === g} className={`rv-g ${g}${myGuess === g ? ' on' : ''}`} onClick={() => guess(g)}>
                <span>{G[g].icon} {G[g].label}</span><small>{guessers[g].length} ניחושים</small>
              </button>
            ))}
          </div>
          <div className="rv-card">
            {['boy', 'girl'].map((g) => (
              <div key={g} style={{ marginBottom: 8 }}>
                <div className={`rv-lbl ${g}`}>{G[g].label}:</div>
                {guessers[g].length === 0 ? <span className="rv-hint">עדיין אין</span> :
                  guessers[g].map((p) => <span className="rv-chip" key={p.id}>{p.name}{p.id === me.key ? ' (אני)' : ''}</span>)}
              </div>
            ))}
          </div>
        </>
      )}

      {tab === 'names' && (
        <>
          <div className="rv-card">
            <div className="rv-h2">שם חדש 💡</div>
            <input className="rv-in" value={sugName} maxLength={MAX_NAME} placeholder="למשל: נועם" disabled={closed}
              onChange={(e) => setSugName(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && cleanText(sugName, MAX_NAME) && suggest()} />
            <div className="rv-sub">השם מתאים ל:</div>
            <div className="rv-seg">
              {['boy', 'girl', 'both'].map((g) => (
                <button key={g} aria-pressed={sugG === g} className={sugG === g ? 'on' : ''} onClick={() => setSugG(g)}>{G[g].icon} {G[g].label}</button>
              ))}
            </div>
          </div>
          <button className="cta" disabled={closed || !cleanText(sugName, MAX_NAME)} onClick={suggest}>הוספת הצעה</button>
          <div className="rv-hint" style={{ textAlign: 'center', margin: '0 24px' }}>שם שכבר קיים (גם עם רווח או אות אחרת) לא יתווסף שוב. אפשר לתת לו לב.</div>
          {mySugs.length > 0 && (
            <div className="rv-card"><div className="rv-h2">ההצעות שלי</div>
              {mySugs.map((s) => <span className="rv-chip" key={s.id}>{s.name} {G[s.gender].icon}</span>)}
            </div>
          )}
        </>
      )}

      {tab === 'rank' && (
        <>
          <div className="rv-tabs sub" role="tablist">
            {[['all', 'הכל'], ['boy', 'בנים'], ['girl', 'בנות']].map(([k, l]) => (
              <button key={k} role="tab" aria-selected={rt === k} className={rt === k ? 'on' : ''} onClick={() => setRt(k)}>{l}</button>
            ))}
          </div>
          {ranked.length === 0 && <div className="rv-hint" style={{ textAlign: 'center', margin: 30 }}>עדיין אין הצעות. אפשר להוסיף בלשונית "שמות".</div>}
          {ranked.length >= 3 && (
            <div className="rv-pod" aria-hidden="true">
              {[1, 0, 2].map((i) => (
                <div key={ranked[i].id} className={`p${i + 1}`}>
                  <div className="m">{MEDAL[i]}</div><div className="n">{ranked[i].name}</div><div className="c">♥ {ranked[i].count}</div>
                </div>
              ))}
            </div>
          )}
          {ranked.map((s, i) => {
            const on = myHearts.has(s.key)
            const shown = open[s.id] ? s.hearters : s.hearters.slice(0, 3)
            const more = s.hearters.length - shown.length
            return (
              <div className="rv-row" key={s.id}>
                <div className="rv-pos">{i < 3 ? MEDAL[i] : i + 1}</div>
                <div className="rv-mid">
                  <div className="rv-nm">{s.name} <span className={`rv-badge ${s.gender}`}>{G[s.gender].label}</span></div>
                  <div className="rv-who">הוצע ע"י {s.by}{s.hearters.length > 0 && <> · ♥ {shown.join(', ')}{more > 0 && <> <button className="rv-more" onClick={() => setOpen({ ...open, [s.id]: true })}>ועוד {more}</button></>}</>}</div>
                </div>
                {manage && <button className="rv-x" aria-label={`הסרת ${s.name}`} onClick={() => run(() => removeSuggestion(db, code, s.key, data.hearts))}>✕</button>}
                <button className={'rv-heart' + (on ? ' on' : '')} aria-pressed={on} aria-label={`לב ל${s.name}`} disabled={closed} onClick={() => heart(s)}>{on ? '❤️' : '🤍'} {s.count}</button>
              </div>
            )
          })}
        </>
      )}

      {manage && (
        <div className="rv-manage">
          <div className="rv-card"><div className="rv-h2">ניהול האירוע (הורים)</div>
            <div className="rv-sub">{data.people.length} משתתפים · {guessers.boy.length + guessers.girl.length} ניחושים ({guessers.boy.length} בן, {guessers.girl.length} בת) · {data.sugs.length} הצעות</div>
          </div>
          {manage}
        </div>
      )}
    </div>
  )
}
