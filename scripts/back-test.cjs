// Regression test for Android/browser Back (demo mode, needs puppeteer-core + Chrome):
//   npm run build; rm dist/firebase-config.json; (cd dist && python3 -m http.server 8099) &
//   node scripts/back-test.cjs
const p = require('puppeteer-core'); const w = (ms) => new Promise((r) => setTimeout(r, ms))
const assert = (c, m) => { if (!c) { console.log('FAIL', m); process.exitCode = 1 } else console.log('ok  ', m) }
;(async () => {
  const b = await p.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', args: ['--no-sandbox'] })
  const pg = await b.newPage(); await pg.setViewport({ width: 390, height: 800 })
  const U = 'http://localhost:8099/'
  await pg.goto(U); await w(1200); await pg.type('input', 'יאיר'); await pg.click('.cta'); await w(1000); await pg.click('.cta').catch(() => {}); await w(1000)
  const has = (s) => pg.evaluate((s) => !!document.querySelector(s), s)
  const tab = () => pg.evaluate(() => document.body.dataset.tab)
  const back = async () => { await pg.goBack().catch(() => {}); await w(500) }
  // 1 settings sheet
  await pg.click('.iconbtn.gear'); await w(500); assert(await has('.sheet'), 'settings opens')
  await back(); assert(!(await has('.sheet')) && pg.url() === U && await has('.abtn.like'), 'Back closes settings, stays in app')
  // 2 filter sheet then close by tapping outside, then Back should not be needed
  await pg.click('.filterbtn'); await w(500); assert(await has('.sheet'), 'filter opens')
  await pg.evaluate(() => document.querySelector('.sheet-back').click()); await w(600); assert(!(await has('.sheet')), 'tap outside closes filter')
  const len = await pg.evaluate(() => history.length)
  await pg.click('.filterbtn'); await w(400); await pg.evaluate(() => document.querySelector('.sheet-back').click()); await w(600)
  assert((await pg.evaluate(() => history.length)) === len, 'no history growth after open/close cycles (len ' + len + ')')
  // 3 matches tab then Back -> deck
  await pg.evaluate(() => [...document.querySelectorAll('.bnav .ni')][1].click()); await w(500); assert(await tab() === 'matches', 'matches tab')
  await back(); assert(await tab() === 'deck' && await has('.abtn.like'), 'Back from matches returns to deck')
  // 4 sheet over a tab: two Backs
  await pg.evaluate(() => [...document.querySelectorAll('.bnav .ni')][2].click()); await w(500)
  await pg.click('.iconbtn.gear').catch(() => {}); await w(400)
  await back(); await back(); assert(await tab() === 'deck', 'sheet then tab unwind in order')
  // 5 undo button still works
  const nm = () => pg.evaluate(() => document.querySelector('.namecard .bigname')?.textContent)
  const a = await nm(); await pg.click('.abtn.pass'); await w(800); await pg.click('.abtn.undo'); await w(800)
  assert(await nm() === a, 'undo returns the last name')
  await b.close()
})()
