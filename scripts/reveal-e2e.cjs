const p=require('puppeteer-core');const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const BASE='http://localhost:8098/';const OUT='/tmp/rv/';
const ct=(pg,t)=>pg.evaluate(t=>{const b=[...(document.querySelector('.rv')||document).querySelectorAll('button,a')].find(x=>x.textContent.includes(t));if(!b)throw new Error('no '+t);b.click()},t);
async function wait(pg,fn,ms=30000){const t=Date.now();while(Date.now()-t<ms){if(await pg.evaluate(fn))return true;await sleep(300)}console.log('PAGE:',(await pg.evaluate(()=>document.body.innerText)).slice(250,700).replace(/\n/g,' | '));throw new Error('timeout '+fn)}
const txt=pg=>pg.evaluate(()=>document.body.innerText);
let fails=0;const ok=(c,m)=>{console.log(c?'ok  ':'FAIL',m);if(!c)fails++};
(async()=>{const b=await p.launch({executablePath:'/usr/bin/google-chrome',args:['--no-sandbox']});
const mk=async()=>{const c=await b.createBrowserContext();const pg=await c.newPage();await pg.setViewport({width:390,height:800,deviceScaleFactor:2});pg.on('pageerror',e=>console.log('PAGEERR',e.message));pg.on('console',m=>{if(m.type()==='error'&&!/favicon|net::ERR/.test(m.text()))console.log('CONSOLE',m.text().slice(0,150))});return pg};
const typeIn=async(pg,sel,v)=>{await pg.focus(sel);await pg.keyboard.down('Control');await pg.keyboard.press('KeyA');await pg.keyboard.up('Control');await pg.keyboard.press('Backspace');if(v)await pg.type(sel,v)};
// ---- parents A, B
const A=await mk();await A.goto(BASE);await wait(A,()=>document.body.innerText.includes('כניסה כאורח'));await ct(A,'כניסה כאורח');await wait(A,()=>!!document.querySelector('input.input'));
await A.type('input.input','אבא');await ct(A,'יצירת זוג חדש');await wait(A,()=>/[A-Z]{2,3}-\d{4}/.test(document.body.innerText));
const code=await A.evaluate(()=>document.body.innerText.match(/[A-Z]{2,3}-\d{4}/)[0]);await ct(A,'מתחילים לגלול');await wait(A,()=>!!document.querySelector('.abtn.like'));
const B=await mk();await B.goto(BASE);await wait(B,()=>document.body.innerText.includes('כניסה כאורח'));await ct(B,'כניסה כאורח');await wait(B,()=>!!document.querySelector('input.input'));
await ct(B,'הצטרפות עם קוד');await sleep(400);const ins=await B.$$('input');await ins[0].type('אמא');await ins[1].type(code);await B.evaluate(()=>document.querySelector('button.cta:not(.secondary)').click());
await wait(B,()=>!!document.querySelector('.abtn.like'));console.log('room',code,'both parents in deck');
// ---- settings entry
await A.evaluate(()=>document.querySelector('.iconbtn.gear').click());await sleep(700);
ok((await txt(A)).includes('מסיבת חשיפת מגדר'),'settings shows reveal row');await A.screenshot({path:OUT+'1-settings.png'});
await ct(A,'מסיבת חשיפת מגדר');await wait(A,()=>document.body.innerText.includes('יצירת האירוע'));await A.screenshot({path:OUT+'2-create.png'});
// back button closes it
await A.goBack();await sleep(600);ok(!(await txt(A)).includes('יצירת האירוע')&&await A.evaluate(()=>!!document.querySelector('.abtn.like')),'Back closes the reveal screen and stays in the app');
await A.evaluate(()=>document.querySelector('.iconbtn.gear').click());await sleep(500);await ct(A,'מסיבת חשיפת מגדר');await wait(A,()=>document.body.innerText.includes('יצירת האירוע'));
await ct(A,'יצירת האירוע');await wait(A,()=>document.body.innerText.includes('איך קוראים לך'));
await A.screenshot({path:OUT+'3-parent-join.png'});
await ct(A,'כניסה');await wait(A,()=>document.body.innerText.includes('שלום אבא'));
const link=await (async()=>{await ct(A,'ניחוש');return null})();
// ---- guests via link: need the link from manage block
const url=await A.evaluate(()=>[...document.querySelectorAll('.rv-in.ltr')].map(x=>x.textContent)[0]);
const RURL=url.replace(/^https?:\/\/[^/]+\/?/,'');const rv='http://localhost:8098/'+RURL.replace(/^[^?]*/,'');
console.log('link',rv);
await A.evaluate(()=>document.querySelector('.rv-manage')?.scrollIntoView());await sleep(300);await A.screenshot({path:OUT+'4-parent-manage.png'});
await A.evaluate(()=>window.scrollTo(0,0));
await ct(A,'בן');await sleep(600); // parent guesses boy (first 'בן' button text match)
const C=await mk();await C.goto(rv);await wait(C,()=>document.body.innerText.includes('איך קוראים לך'));await C.screenshot({path:OUT+'5-guest-join.png'});
ok((await txt(C)).includes('אבא ו'+'אמא')||(await txt(C)).includes('אבא'),'guest sees whose party');
await typeIn(C,'#rvname','סבתא רחל');await ct(C,'כניסה');await wait(C,()=>document.body.innerText.includes('שלום סבתא רחל'));
await ct(C,'בת');await sleep(800);
let t=await txt(C);ok(/בת\s*1 ניחושים/.test(t)||t.includes('1 ניחושים'),'C guess counted');
await C.screenshot({path:OUT+'6-guess.png'});
// cancel and re-guess
await C.evaluate(()=>document.querySelector('.rv-g.girl').click());await sleep(600);ok(await C.evaluate(()=>!document.querySelector('.rv-g.girl.on')),'tap again cancels guess');
await C.evaluate(()=>document.querySelector('.rv-g.girl').click());await sleep(600);
await ct(C,'שמות');await sleep(300);
await typeIn(C,'.rv-in','נועם');await C.evaluate(()=>[...document.querySelectorAll('.rv-seg button')][0].click());await C.screenshot({path:OUT+'7-suggest.png'});
await ct(C,'הוספת הצעה');await sleep(800);
await typeIn(C,'.rv-in','  נ ו עם  ');await ct(C,'הוספת הצעה');await sleep(800);
ok((await txt(C)).includes('השם כבר קיים'),'duplicate by spacing is rejected');
await typeIn(C,'.rv-in','מאיה');await C.evaluate(()=>[...document.querySelectorAll('.rv-seg button')][1].click());await ct(C,'הוספת הצעה');await sleep(800);
await typeIn(C,'.rv-in','שחר');await C.evaluate(()=>[...document.querySelectorAll('.rv-seg button')][2].click());await ct(C,'הוספת הצעה');await sleep(800);
ok(await C.evaluate(()=>document.querySelector('button.cta').disabled),'empty input disables add');
// long input limited
await typeIn(C,'.rv-in','א'.repeat(60));ok((await C.evaluate(()=>document.querySelector('.rv-in').value.length))<=30,'long name is capped at 30');
await typeIn(C,'.rv-in','');
// ---- D second guest hearts
const D=await mk();await D.goto(rv);await wait(D,()=>document.body.innerText.includes('איך קוראים לך'));await typeIn(D,'#rvname','דוד אבי');await ct(D,'כניסה');await wait(D,()=>document.body.innerText.includes('שלום דוד אבי'));
await ct(D,'בן');await sleep(500);
await ct(D,'דירוג');await wait(D,()=>document.querySelectorAll('.rv-row').length>=3);
await D.evaluate(()=>[...document.querySelectorAll('.rv-row')].find(r=>r.textContent.includes('מאיה')).querySelector('.rv-heart').click());await sleep(500);
await D.evaluate(()=>[...document.querySelectorAll('.rv-row')].find(r=>r.textContent.includes('נועם')).querySelector('.rv-heart').click());await sleep(700);
// C hearts מאיה too, and live-updates
await ct(C,'דירוג');await wait(C,()=>document.querySelectorAll('.rv-row').length>=3);
await wait(C,()=>/מאיה[\s\S]*♥ דוד אבי/.test(document.body.innerText),15000);ok(true,'C sees D heart live (auto refresh)');
await C.evaluate(()=>[...document.querySelectorAll('.rv-row')].find(r=>r.textContent.includes('מאיה')).querySelector('.rv-heart').click());await sleep(800);
const order=await C.evaluate(()=>[...document.querySelectorAll('.rv-nm')].map(x=>x.textContent.trim().split(' ')[0]));console.log('rank',order);
ok(order[0]==='מאיה','podium sorted by hearts (מאיה first)');
const row=await C.evaluate(()=>[...document.querySelectorAll('.rv-row')].find(r=>r.textContent.includes('מאיה')).textContent);ok(row.includes('הוצע ע"י סבתא רחל')&&row.includes('דוד אבי')&&row.includes('2'),'row shows suggester, hearters, count 2');
await C.evaluate(()=>[...document.querySelectorAll('.rv-row')].find(r=>r.textContent.includes('מאיה')).querySelector('.rv-heart').click());await sleep(600);
ok((await C.evaluate(()=>[...document.querySelectorAll('.rv-row')].find(r=>r.textContent.includes('מאיה')).querySelector('.rv-heart').textContent)).includes('1'),'heart toggles off');
await C.evaluate(()=>[...document.querySelectorAll('.rv-row')].find(r=>r.textContent.includes('מאיה')).querySelector('.rv-heart').click());await sleep(600);
await C.screenshot({path:OUT+'8-podium-all.png'});
await C.evaluate(()=>[...document.querySelectorAll('.rv-tabs.sub button')][2].click());await sleep(400);
const girls=await C.evaluate(()=>[...document.querySelectorAll('.rv-nm')].map(x=>x.textContent.trim().split(' ')[0]));ok(girls.includes('מאיה')&&girls.includes('שחר')&&!girls.includes('נועם'),'Girls tab = girl + both, not boy: '+girls);
await C.screenshot({path:OUT+'9-podium-girls.png'});
await C.evaluate(()=>[...document.querySelectorAll('.rv-tabs.sub button')][1].click());await sleep(400);
const boys=await C.evaluate(()=>[...document.querySelectorAll('.rv-nm')].map(x=>x.textContent.trim().split(' ')[0]));ok(boys.includes('נועם')&&boys.includes('שחר')&&!boys.includes('מאיה'),'Boys tab: '+boys);
// ---- restore by same name with other spacing/case, new context storage
const C2=await mk();await C2.goto(rv);await wait(C2,()=>document.body.innerText.includes('איך קוראים לך'));await typeIn(C2,'#rvname',' סבתא   רחל ');await ct(C2,'כניסה');await wait(C2,()=>document.body.innerText.includes('שלום'));
ok(await C2.evaluate(()=>!!document.querySelector('.rv-g.girl.on')),'same name (other spacing, new device) restores the guess');
// ---- parent sees everything in the same screen; moderation + close
await ct(A,'דירוג');await wait(A,()=>document.querySelectorAll('.rv-row').length>=3);
ok(await A.evaluate(()=>!!document.querySelector('.rv-x')),'parent sees remove buttons');
await A.screenshot({path:OUT+'10-parent-podium.png'});
await A.evaluate(()=>[...document.querySelectorAll('.rv-row')].find(r=>r.textContent.includes('שחר')).querySelector('.rv-x').click());await sleep(900);
ok(!(await txt(A)).includes('שחר'),'parent removes a suggestion');
await ct(A,'סגירת האירוע');await sleep(900);
await wait(C,()=>/נסגר/.test(document.body.innerText),10000);ok(await C.evaluate(()=>[...document.querySelectorAll('.rv-heart')].every(h=>h.disabled)),'closed event: hearts disabled for guests');
await C.screenshot({path:OUT+'11-closed.png'});
await ct(A,'פתיחה מחדש');await sleep(800);
// ---- regression: swipe, match, undo still work
await A.evaluate(()=>document.querySelector('.rv-manage')&&0);
await ct(A,'חזרה').catch(()=>{});await A.evaluate(()=>document.querySelector('.ftable .fhead .iconbtn')?.click());await sleep(600);
await wait(A,()=>!!document.querySelector('.abtn.like'));
await A.evaluate(()=>document.querySelector('.filterbtn').click());await sleep(600);await ct(A,'מא״ב עד ת״א').catch(()=>{});await sleep(300);await ct(A,'שמירה').catch(()=>{});await sleep(3000);
const fa=await A.evaluate(()=>document.querySelector('.namecard .bigname')?.textContent);
await A.evaluate(()=>document.querySelector('.abtn.like').click());await sleep(2500);
await wait(B,()=>!!document.querySelector('.abtn.like'));
const fb=await B.evaluate(()=>document.querySelector('.namecard .bigname')?.textContent);console.log('fronts',fa,fb);
if(fa===fb){await B.evaluate(()=>document.querySelector('.abtn.like').click());await wait(B,()=>!!document.querySelector('.overlay'),20000);ok(true,'match overlay still works');await B.screenshot({path:OUT+'12-match-intact.png'});}
else ok(false,'fronts differ '+fa+' '+fb);
// ---- delete event by parent -> guest sees inactive
await A.evaluate(()=>document.querySelector('.iconbtn.gear').click());await sleep(500);await ct(A,'מסיבת חשיפת מגדר');await wait(A,()=>!!document.querySelector('.rv-manage'));
await ct(A,'מחיקת האירוע');await sleep(300);await ct(A,'בטוחים');await sleep(2500);
await wait(C,()=>document.body.innerText.includes('האירוע לא פעיל'),15000);ok(true,'guest sees inactive after parent deletes event');
// ---- delete-room coverage: new event with data, then delete room
await A.evaluate(()=>document.querySelector('.iconbtn.gear')&&document.querySelector('.iconbtn.gear').click()).catch(()=>{});await sleep(600);
if(!(await txt(A)).includes('מסיבת חשיפת מגדר')){await A.evaluate(()=>document.querySelector('.iconbtn.gear').click());await sleep(500)}
await ct(A,'מסיבת חשיפת מגדר');await wait(A,()=>document.body.innerText.includes('יצירת האירוע'));await ct(A,'יצירת האירוע');await wait(A,()=>document.body.innerText.includes('איך קוראים לך'));await ct(A,'כניסה');await wait(A,()=>document.body.innerText.includes('שלום'));
await ct(A,'שמות');await typeIn(A,'.rv-in','אורי');await ct(A,'הוספת הצעה');await sleep(900);
const count=async()=>{const r=await fetch('http://127.0.0.1:8085/v1/projects/yesh-shem/databases/(default)/documents/reveals',{headers:{Authorization:'Bearer owner'}});const j=await r.json();return (j.documents||[]).length};
const before=await count();ok(before>=1,'event doc exists before room delete ('+before+')');
await A.evaluate(()=>document.querySelector('.ftable .fhead .iconbtn')?.click());await sleep(600);
await A.evaluate(()=>document.querySelector('.iconbtn.gear').click());await sleep(500);await ct(A,'מחיקת החדר והנתונים');await sleep(400);await ct(A,'מחיקה סופית');await sleep(5000);
const after=await count();ok(after===0,'room delete removed the event tree (left '+after+')');
await b.close();console.log(fails?'FAILURES '+fails:'ALL OK');process.exit(fails?1:0)})().catch(e=>{console.log('ERR',e.message);process.exit(1)})
