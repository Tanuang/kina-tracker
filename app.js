/* Kina Tracker — offline personal finance app. All data stays on this device (localStorage). */
(() => {
'use strict';
const KEY = 'kinaTracker.v1';
const DEFAULT_EXP = ['Food','Fuel and transport','Phone credit','Family and church','Bills and rent','Business','Health','School fees','Other'];
const DEFAULT_INC = ['Salary','Business income','Allowance','Gift','Other income'];

/* ---------- storage ---------- */
function blank(){ return { version:1, accounts:[], tx:[], expCats:DEFAULT_EXP.slice(), incCats:DEFAULT_INC.slice(), lastBackup:null }; }
function load(){
  try{ const raw = localStorage.getItem(KEY); if(!raw) return blank();
    const d = JSON.parse(raw); return Object.assign(blank(), d);
  }catch(e){ return blank(); }
}
let S = load();
function save(){
  try{ localStorage.setItem(KEY, JSON.stringify(S)); }
  catch(e){ toast('Could not save. Phone storage may be full.'); }
}
if(navigator.storage && navigator.storage.persist){ navigator.storage.persist().catch(()=>{}); }

/* ---------- helpers ---------- */
const $ = s => document.querySelector(s);
const view = $('#view');
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2,7);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const toToea = v => Math.round(parseFloat(String(v).replace(/,/g,'')) * 100);
const fmt = t => { const n = (t||0)/100; const s = Math.abs(n).toLocaleString('en-AU',{minimumFractionDigits:2,maximumFractionDigits:2}); return (n<0?'-':'') + 'K ' + s; };
const pad = n => String(n).padStart(2,'0');
const today = () => { const d = new Date(); return d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate()); };
const monthKey = d => d.slice(0,7);
const MONTHS = ['January','February','March','April','May','June','July','August','September','October','November','December'];
const monthName = k => MONTHS[+k.slice(5,7)-1] + ' ' + k.slice(0,4);
const shiftMonth = (k, n) => { let y=+k.slice(0,4), m=+k.slice(5,7)-1+n; y += Math.floor(m/12); m = ((m%12)+12)%12; return y+'-'+pad(m+1); };
const dayLabel = d => { const t = today(); if(d===t) return 'Today';
  const y = new Date(); y.setDate(y.getDate()-1); const ys = y.getFullYear()+'-'+pad(y.getMonth()+1)+'-'+pad(y.getDate());
  if(d===ys) return 'Yesterday'; const [Y,M,D] = d.split('-'); return (+D)+' '+MONTHS[+M-1].slice(0,3)+' '+Y; };
const acc = id => S.accounts.find(a => a.id===id);
const accName = id => (acc(id)||{name:'(deleted account)'}).name;

function balance(id){
  const a = acc(id); let b = a ? a.start : 0;
  for(const t of S.tx){
    if(t.type==='inc' && t.acc===id) b += t.amt;
    else if(t.type==='exp' && t.acc===id) b -= t.amt;
    else if(t.type==='trf'){ if(t.acc===id) b -= t.amt; if(t.to===id) b += t.amt; }
  }
  return b;
}
function sortedTx(){ return S.tx.slice().sort((a,b)=> b.date.localeCompare(a.date) || b.ts - a.ts); }

let toastTimer;
function toast(msg){ let t = $('.toast'); if(!t){ t=document.createElement('div'); t.className='toast'; document.body.appendChild(t); }
  t.textContent = msg; clearTimeout(toastTimer); toastTimer = setTimeout(()=>t.remove(), 2400); }

function sheet(html, onMount){
  const s = document.createElement('div'); s.className='sheet'; s.innerHTML = '<div>'+html+'</div>';
  s.addEventListener('click', e => { if(e.target===s) s.remove(); });
  document.body.appendChild(s); onMount && onMount(s, () => s.remove()); return s;
}
function confirmBox(msg, yesLabel, onYes){
  sheet(`<p style="margin:0 0 6px;font-size:17px">${esc(msg)}</p>
    <div class="grid2" style="margin-top:14px"><button data-no>Cancel</button><button class="danger" data-yes>${esc(yesLabel)}</button></div>`,
    (s, close) => { s.querySelector('[data-no]').onclick = close; s.querySelector('[data-yes]').onclick = () => { close(); onYes(); }; });
}

function txRow(t){
  let title, sub, cls, sign;
  if(t.type==='trf'){ title = 'Transfer'; sub = esc(accName(t.acc))+' → '+esc(accName(t.to)); cls='trf'; sign=''; }
  else { title = esc(t.cat); sub = esc(accName(t.acc)); cls = t.type; sign = t.type==='exp' ? '-' : '+'; }
  if(t.note) sub += ' · ' + esc(t.note);
  return `<div class="item" data-tx="${esc(t.id)}"><div><div class="t">${title}</div><div class="s">${sub}</div></div>
    <div class="money ${cls}">${sign}${fmt(t.amt)}</div></div>`;
}
function bindTxRows(root){ root.querySelectorAll('[data-tx]').forEach(el => el.onclick = () => openTxForm(S.tx.find(t=>t.id===el.dataset.tx))); }

/* ---------- views ---------- */
let current = 'home', histMonth = monthKey(today()), histAcc = '', histSearch = '';

function go(v){
  current = v;
  document.querySelectorAll('nav button').forEach(b => b.classList.toggle('on', b.dataset.v===v));
  if(v==='add'){ openTxForm(); current='home'; document.querySelectorAll('nav button').forEach(b=>b.classList.toggle('on', b.dataset.v==='home')); }
  render(); window.scrollTo(0,0);
}
function render(){ ({home:renderHome, accounts:renderAccounts, history:renderHistory, more:renderMore}[current] || renderHome)(); }

function renderHome(){
  $('#title').textContent = 'Kina Tracker';
  if(!S.accounts.length){
    view.innerHTML = `<div class="card empty"><div style="font-size:19px;font-weight:700;color:var(--ink);margin-bottom:6px">Start with your first account</div>
      An account is where your money sits: cash in your wallet, your bank account, mobile money, or money set aside for a project.
      <button class="primary" id="firstAcc">Add an account</button></div>`;
    $('#firstAcc').onclick = () => openAccForm(); return;
  }
  const mk = monthKey(today());
  const total = S.accounts.reduce((s,a)=>s+balance(a.id),0);
  const mtx = S.tx.filter(t=>monthKey(t.date)===mk);
  const spent = mtx.filter(t=>t.type==='exp').reduce((s,t)=>s+t.amt,0);
  const earned = mtx.filter(t=>t.type==='inc').reduce((s,t)=>s+t.amt,0);
  const byCat = {}; mtx.filter(t=>t.type==='exp').forEach(t => byCat[t.cat]=(byCat[t.cat]||0)+t.amt);
  const cats = Object.entries(byCat).sort((a,b)=>b[1]-a[1]);
  const max = cats.length ? cats[0][1] : 1;
  const recent = sortedTx().slice(0,6);
  view.innerHTML = `
  <div class="card"><h2>Total in all accounts</h2><div class="big ${total<0?'exp':''}">${fmt(total)}</div>
    <div class="grid2" style="margin-top:12px">
      <div class="stat"><span class="muted">Spent in ${MONTHS[+mk.slice(5)-1]}</span><b class="exp">${fmt(spent)}</b></div>
      <div class="stat"><span class="muted">Received in ${MONTHS[+mk.slice(5)-1]}</span><b class="inc">${fmt(earned)}</b></div>
    </div></div>
  <div class="card"><div class="row"><h2 style="margin:0">Accounts</h2><button id="seeAcc" style="min-height:36px;padding:4px 12px;font-size:14px">See all</button></div>
    ${S.accounts.map(a=>`<div class="item" data-acc="${esc(a.id)}"><div><div class="t">${esc(a.name)}</div><div class="s">${esc(a.purpose)}</div></div><div class="money">${fmt(balance(a.id))}</div></div>`).join('')}
  </div>
  <div class="card"><h2>Where the money went this month</h2>
    ${cats.length ? cats.map(([c,v])=>`<div style="margin-bottom:10px"><div class="row" style="font-size:15px"><span>${esc(c)}</span><span class="money">${fmt(v)}</span></div><div class="bar"><i style="width:${Math.max(3,Math.round(v/max*100))}%"></i></div></div>`).join('')
      : '<div class="muted">No spending recorded this month yet.</div>'}
  </div>
  <div class="card"><div class="row"><h2 style="margin:0">Recent</h2><button id="seeHist" style="min-height:36px;padding:4px 12px;font-size:14px">See all</button></div>
    ${recent.length ? recent.map(txRow).join('') : '<div class="muted" style="padding-top:8px">Tap Add below to record your first expense.</div>'}
  </div>
  ${backupNudge()}`;
  $('#seeAcc').onclick = () => go('accounts');
  $('#seeHist').onclick = () => go('history');
  view.querySelectorAll('[data-acc]').forEach(el => el.onclick = () => openAccDetail(el.dataset.acc));
  bindTxRows(view);
  const nb = $('#nudgeBackup'); if(nb) nb.onclick = () => go('more');
}
function backupNudge(){
  if(S.tx.length < 5) return '';
  const days = S.lastBackup ? Math.floor((Date.now()-S.lastBackup)/86400000) : null;
  if(days!==null && days < 14) return '';
  return `<div class="card" style="border-color:var(--brand)"><div class="t" style="font-weight:700">Back up your records</div>
    <div class="muted">${days===null?'You haven\'t made a backup yet.':'Last backup was '+days+' days ago.'} If this phone is lost or reset, a backup file is the only way to get your records back.</div>
    <button class="primary" id="nudgeBackup">Go to Backup</button></div>`;
}

function renderAccounts(){
  $('#title').textContent = 'Accounts';
  const total = S.accounts.reduce((s,a)=>s+balance(a.id),0);
  view.innerHTML = `
  <div class="card"><h2>Total in all accounts</h2><div class="big">${fmt(total)}</div></div>
  ${S.accounts.map(a=>`<div class="card" data-acc="${esc(a.id)}" style="cursor:pointer"><div class="row"><div><div style="font-weight:700;font-size:17px">${esc(a.name)}</div>
     <div class="acc-purpose">${esc(a.purpose)}</div></div><div class="money" style="font-size:18px">${fmt(balance(a.id))}</div></div></div>`).join('')}
  <button class="primary" id="newAcc">Add an account</button>
  <button id="newTrf" style="width:100%;margin-top:10px" ${S.accounts.length<2?'class="hidden"':''}>Transfer between accounts</button>`;
  view.querySelectorAll('[data-acc]').forEach(el => el.onclick = () => openAccDetail(el.dataset.acc));
  $('#newAcc').onclick = () => openAccForm();
  $('#newTrf').onclick = () => openTxForm(null, 'trf');
}

function openAccDetail(id){
  const a = acc(id); if(!a) return;
  const list = sortedTx().filter(t => t.acc===id || t.to===id).slice(0,50);
  sheet(`<div class="row"><div><div style="font-weight:700;font-size:19px">${esc(a.name)}</div><div class="acc-purpose">${esc(a.purpose)}</div></div>
      <button data-close aria-label="Close">✕</button></div>
    <div class="big" style="margin-top:10px">${fmt(balance(id))}</div><div class="muted">Starting balance ${fmt(a.start)}</div>
    <div class="grid2" style="margin-top:12px"><button data-edit>Edit account</button><button data-add>Add to this account</button></div>
    <h2 style="margin-top:16px">Latest activity</h2>
    <div>${list.length ? list.map(t => {
      if(t.type==='trf'){ const out = t.acc===id; return `<div class="item" data-tx="${esc(t.id)}"><div><div class="t">${out?'Transfer out':'Transfer in'}</div><div class="s">${out?'to '+esc(accName(t.to)):'from '+esc(accName(t.acc))} · ${esc(dayLabel(t.date))}</div></div><div class="money trf">${out?'-':'+'}${fmt(t.amt)}</div></div>`; }
      return txRow(t).replace('<div class="s">'+esc(accName(t.acc)), '<div class="s">'+esc(dayLabel(t.date)));
    }).join('') : '<div class="muted">Nothing recorded in this account yet.</div>'}</div>`,
  (s, close) => {
    s.querySelector('[data-close]').onclick = close;
    s.querySelector('[data-edit]').onclick = () => { close(); openAccForm(a); };
    s.querySelector('[data-add]').onclick = () => { close(); openTxForm(null, 'exp', id); };
    s.querySelectorAll('[data-tx]').forEach(el => el.onclick = () => { close(); openTxForm(S.tx.find(t=>t.id===el.dataset.tx)); });
  });
}

function openAccForm(a){
  const editing = !!a;
  sheet(`<div class="row"><div style="font-weight:700;font-size:19px">${editing?'Edit account':'New account'}</div><button data-close aria-label="Close">✕</button></div>
    <form novalidate>
      <label for="an">Account name</label><input id="an" maxlength="40" placeholder="BSP savings" value="${esc(a?.name||'')}">
      <label for="ap">What is this account for?</label><input id="ap" maxlength="100" placeholder="Household spending and bills" value="${esc(a?.purpose||'')}">
      <label for="as">Money in it right now (K)</label><input id="as" inputmode="decimal" placeholder="0.00" value="${editing?(a.start/100).toFixed(2):''}">
      <div class="muted" style="margin-top:4px">${editing?'This is the starting balance. Changing it changes the current balance by the same amount.':'Leave empty if the account starts at K 0.'}</div>
      <div class="err" id="aerr"></div>
      <button class="primary" type="submit">${editing?'Save changes':'Create account'}</button>
      ${editing?'<button type="button" class="danger" data-del style="width:100%;margin-top:10px">Delete account</button>':''}
    </form>`,
  (s, close) => {
    s.querySelector('[data-close]').onclick = close;
    const f = s.querySelector('form'), err = s.querySelector('#aerr');
    f.oninput = () => err.textContent = '';
    f.onsubmit = e => { e.preventDefault();
      const name = s.querySelector('#an').value.trim(), purpose = s.querySelector('#ap').value.trim(), sv = s.querySelector('#as').value.trim();
      if(!name) return err.textContent = 'Give the account a name.';
      if(!purpose) return err.textContent = 'Say what this account is for.';
      if(S.accounts.some(x => x.name.toLowerCase()===name.toLowerCase() && x.id!==a?.id)) return err.textContent = 'You already have an account with that name.';
      const start = sv==='' ? 0 : toToea(sv);
      if(Number.isNaN(start)) return err.textContent = 'Enter the amount as a number, like 250.00';
      if(editing){ Object.assign(a, {name, purpose, start}); } else { S.accounts.push({id:uid(), name, purpose, start, created:Date.now()}); }
      save(); close(); toast(editing?'Account saved':'Account created'); render();
    };
    const del = s.querySelector('[data-del]');
    if(del) del.onclick = () => {
      const used = S.tx.some(t => t.acc===a.id || t.to===a.id);
      if(used){ toast('Move or delete this account\'s records first'); return; }
      confirmBox('Delete the account "'+a.name+'"?', 'Delete', () => { S.accounts = S.accounts.filter(x=>x.id!==a.id); save(); close(); toast('Account deleted'); render(); });
    };
  });
}

function openTxForm(t, presetType, presetAcc){
  if(!S.accounts.length){ toast('Add an account first'); go('accounts'); openAccForm(); return; }
  const editing = !!t;
  let type = t?.type || presetType || 'exp';
  let cat = t?.cat || '';
  const accOpts = sel => S.accounts.map(a=>`<option value="${esc(a.id)}" ${a.id===sel?'selected':''}>${esc(a.name)}</option>`).join('');
  const firstAcc = t?.acc || presetAcc || S.accounts[0].id;
  const secondAcc = t?.to || (S.accounts.find(a=>a.id!==firstAcc)||{}).id;
  sheet(`<div class="row"><div style="font-weight:700;font-size:19px">${editing?'Edit record':'Add a record'}</div><button data-close aria-label="Close">✕</button></div>
    <form novalidate>
      <div class="seg" style="margin-top:12px"><button type="button" data-type="exp">Expense</button><button type="button" data-type="inc">Income</button><button type="button" data-type="trf">Transfer</button></div>
      <label for="ta">Amount (K)</label><input id="ta" inputmode="decimal" placeholder="0.00" value="${editing?(t.amt/100).toFixed(2):''}" style="font-size:22px;font-weight:700">
      <label for="tf" id="tfl">Account</label><select id="tf">${accOpts(firstAcc)}</select>
      <div id="toWrap"><label for="tt">To account</label><select id="tt">${accOpts(secondAcc)}</select></div>
      <div id="catWrap"><label>Category</label><div class="chips" id="chips"></div></div>
      <label for="td">Date</label><input id="td" type="date" value="${esc(t?.date||today())}">
      <label for="tn">Note (optional)</label><input id="tn" maxlength="120" placeholder="Rice and tinned fish at the market" value="${esc(t?.note||'')}">
      <div class="err" id="terr"></div>
      <button class="primary" type="submit">${editing?'Save changes':'Save'}</button>
      ${editing?'<button type="button" class="danger" data-del style="width:100%;margin-top:10px">Delete record</button>':''}
    </form>`,
  (s, close) => {
    s.querySelector('[data-close]').onclick = close;
    const err = s.querySelector('#terr');
    const drawType = () => {
      s.querySelectorAll('[data-type]').forEach(b => b.classList.toggle('on', b.dataset.type===type));
      s.querySelector('#toWrap').classList.toggle('hidden', type!=='trf');
      s.querySelector('#catWrap').classList.toggle('hidden', type==='trf');
      s.querySelector('#tfl').textContent = type==='trf' ? 'From account' : type==='inc' ? 'Into account' : 'Paid from account';
      const list = type==='inc' ? S.incCats : S.expCats;
      if(!list.includes(cat)) cat = '';
      const chips = s.querySelector('#chips'); chips.innerHTML = '';
      list.forEach(c => { const b = document.createElement('button'); b.type='button'; b.textContent=c; if(c===cat) b.className='on';
        b.onclick = () => { cat = c; err.textContent=''; drawType(); }; chips.appendChild(b); });
    };
    s.querySelectorAll('[data-type]').forEach(b => b.onclick = () => { type = b.dataset.type; err.textContent=''; drawType(); });
    drawType();
    s.querySelector('form').oninput = () => err.textContent = '';
    if(!editing) setTimeout(()=>s.querySelector('#ta').focus(), 50);
    s.querySelector('form').onsubmit = e => { e.preventDefault();
      const amt = toToea(s.querySelector('#ta').value);
      const from = s.querySelector('#tf').value, to = s.querySelector('#tt').value;
      const date = s.querySelector('#td').value, note = s.querySelector('#tn').value.trim();
      if(!(amt > 0)) return err.textContent = 'Enter an amount bigger than zero.';
      if(type==='trf'){ if(S.accounts.length<2) return err.textContent = 'You need two accounts to make a transfer.';
        if(from===to) return err.textContent = 'Pick two different accounts.'; }
      else if(!cat) return err.textContent = 'Pick a category.';
      if(!/^\d{4}-\d{2}-\d{2}$/.test(date)) return err.textContent = 'Pick a date.';
      const rec = {type, amt, acc:from, date, note};
      if(type==='trf'){ rec.to = to; rec.cat = 'Transfer'; } else { rec.cat = cat; delete rec.to; }
      if(editing){ for(const k of ['to']) delete t[k]; Object.assign(t, rec); }
      else S.tx.push(Object.assign({id:uid(), ts:Date.now()}, rec));
      save(); close(); toast(editing?'Saved':(type==='exp'?'Expense saved':type==='inc'?'Income saved':'Transfer saved')); render();
    };
    const del = s.querySelector('[data-del]');
    if(del) del.onclick = () => confirmBox('Delete this record of '+fmt(t.amt)+'?', 'Delete', () => {
      S.tx = S.tx.filter(x => x.id!==t.id); save(); close(); toast('Record deleted'); render(); });
  });
}

function renderHistory(){
  $('#title').textContent = 'History';
  const q = histSearch.toLowerCase();
  const list = sortedTx().filter(t => monthKey(t.date)===histMonth
    && (!histAcc || t.acc===histAcc || t.to===histAcc)
    && (!q || (t.note||'').toLowerCase().includes(q) || (t.cat||'').toLowerCase().includes(q) || fmt(t.amt).toLowerCase().includes(q)));
  const spent = list.filter(t=>t.type==='exp').reduce((s,t)=>s+t.amt,0);
  const earned = list.filter(t=>t.type==='inc').reduce((s,t)=>s+t.amt,0);
  let html = `<div class="card"><div class="row"><button id="pm" aria-label="Previous month">‹</button><b style="font-size:17px">${monthName(histMonth)}</b><button id="nm" aria-label="Next month">›</button></div>
    <div class="grid2" style="margin-top:12px"><div class="stat"><span class="muted">Spent</span><b class="exp">${fmt(spent)}</b></div><div class="stat"><span class="muted">Received</span><b class="inc">${fmt(earned)}</b></div></div>
    <label for="ha">Account</label><select id="ha"><option value="">All accounts</option>${S.accounts.map(a=>`<option value="${esc(a.id)}" ${a.id===histAcc?'selected':''}>${esc(a.name)}</option>`).join('')}</select>
    <label for="hs">Search</label><input id="hs" type="search" placeholder="Search notes or categories" value="${esc(histSearch)}"></div>`;
  if(!list.length) html += '<div class="card empty">Nothing recorded for this month.</div>';
  else { let day = ''; html += '<div class="card" style="padding-top:2px">';
    list.forEach(t => { if(t.date!==day){ day=t.date; html += `<div class="day">${esc(dayLabel(day))}</div>`; } html += txRow(t); });
    html += '</div>'; }
  view.innerHTML = html;
  $('#pm').onclick = () => { histMonth = shiftMonth(histMonth,-1); render(); };
  $('#nm').onclick = () => { histMonth = shiftMonth(histMonth,1); render(); };
  $('#ha').onchange = e => { histAcc = e.target.value; render(); };
  const hs = $('#hs'); hs.oninput = e => { histSearch = e.target.value; const pos = hs.selectionStart; render(); const n=$('#hs'); n.focus(); try{n.setSelectionRange(pos,pos);}catch(_){} };
  bindTxRows(view);
}

/* ---------- backup ---------- */
function downloadFile(name, text, mime){
  const blob = new Blob([text], {type:mime}); const url = URL.createObjectURL(blob);
  const a = document.createElement('a'); a.href = url; a.download = name; document.body.appendChild(a); a.click();
  setTimeout(()=>{ URL.revokeObjectURL(url); a.remove(); }, 1000);
}
function csv(){
  const q = v => '"'+String(v??'').replace(/"/g,'""')+'"';
  const rows = [['Date','Type','Amount (K)','Account','To account','Category','Note'].map(q).join(',')];
  sortedTx().reverse().forEach(t => rows.push([t.date, {exp:'Expense',inc:'Income',trf:'Transfer'}[t.type], (t.amt/100).toFixed(2), accName(t.acc), t.to?accName(t.to):'', t.type==='trf'?'':t.cat, t.note||''].map(q).join(',')));
  return rows.join('\r\n');
}
function renderMore(){
  $('#title').textContent = 'Backup and settings';
  const last = S.lastBackup ? new Date(S.lastBackup).toLocaleDateString('en-AU',{day:'numeric',month:'short',year:'numeric'}) : 'never';
  view.innerHTML = `
  <div class="card"><h2>Backup</h2>
    <div class="muted">Your records are saved only on this phone. Make a backup file every week or two and keep a copy somewhere safe, like your email or Google Drive.</div>
    <div class="muted" style="margin-top:6px">Last backup: <b>${esc(last)}</b></div>
    <button class="primary" id="bk">Save backup file</button>
    <button id="rs" style="width:100%;margin-top:10px">Restore from a backup file</button>
    <input type="file" id="rf" accept=".json,application/json" class="hidden"></div>
  <div class="card"><h2>Export for Excel</h2><div class="muted">A spreadsheet (CSV) of every record, which opens in Excel or Google Sheets.</div>
    <button id="ex" style="width:100%;margin-top:12px">Export to spreadsheet</button></div>
  <div class="card"><h2>Expense categories</h2><div class="chips" id="ec"></div>
    <div class="row" style="margin-top:10px"><input id="ecn" placeholder="New category" maxlength="30"><button id="eca">Add</button></div></div>
  <div class="card"><h2>Income categories</h2><div class="chips" id="ic"></div>
    <div class="row" style="margin-top:10px"><input id="icn" placeholder="New category" maxlength="30"><button id="ica">Add</button></div>
    <div class="muted" style="margin-top:8px">Tap a category to remove it. Records already saved keep their category.</div></div>
  <div class="card" style="border-color:var(--exp)"><h2 style="color:var(--exp)">Reset everything</h2>
    <div class="muted">Deletes all accounts, records and categories on this phone and starts the app fresh. This cannot be undone unless you have a backup file.</div>
    <button class="danger" id="reset" style="width:100%;margin-top:12px">Reset everything</button></div>
  <div class="muted" style="text-align:center;margin:10px 0 20px">Kina Tracker · ${S.accounts.length} accounts · ${S.tx.length} records</div>`;
  $('#reset').onclick = openReset;
  $('#bk').onclick = () => { const d = new Date(); downloadFile('kina-tracker-backup-'+today()+'.json', JSON.stringify(Object.assign({}, S, {exported:d.toISOString()}), null, 1), 'application/json');
    S.lastBackup = Date.now(); save(); toast('Backup file saved to Downloads'); render(); };
  $('#ex').onclick = () => { downloadFile('kina-tracker-'+today()+'.csv', '﻿'+csv(), 'text/csv'); toast('Spreadsheet saved to Downloads'); };
  $('#rs').onclick = () => $('#rf').click();
  $('#rf').onchange = e => { const file = e.target.files[0]; if(!file) return; const r = new FileReader();
    r.onload = () => { try{ const d = JSON.parse(r.result);
        if(!Array.isArray(d.accounts) || !Array.isArray(d.tx)) throw new Error('bad');
        confirmBox('Replace everything on this phone with the backup ('+d.accounts.length+' accounts, '+d.tx.length+' records)?', 'Restore', () => {
          S = Object.assign(blank(), d); delete S.exported; save(); toast('Backup restored'); go('home'); });
      }catch(_){ toast('That file is not a Kina Tracker backup'); } };
    r.readAsText(file); e.target.value=''; };
  const catEditor = (listKey, wrap, input, btn) => {
    const draw = () => { const w = $(wrap); w.innerHTML=''; S[listKey].forEach(c => { const b=document.createElement('button'); b.textContent=c+'  ✕';
      b.onclick = () => confirmBox('Remove the category "'+c+'"?', 'Remove', () => { S[listKey] = S[listKey].filter(x=>x!==c); save(); draw(); }); w.appendChild(b); }); };
    $(btn).onclick = () => { const v = $(input).value.trim(); if(!v) return; if(S[listKey].some(x=>x.toLowerCase()===v.toLowerCase())){ toast('That category already exists'); return; }
      S[listKey].push(v); save(); $(input).value=''; draw(); };
    draw();
  };
  catEditor('expCats','#ec','#ecn','#eca'); catEditor('incCats','#ic','#icn','#ica');
}

function saveBackupFile(){
  downloadFile('kina-tracker-backup-'+today()+'.json', JSON.stringify(Object.assign({}, S, {exported:new Date().toISOString()}), null, 1), 'application/json');
  S.lastBackup = Date.now(); save();
}
function openReset(){
  const hasData = S.accounts.length || S.tx.length;
  sheet(`<div class="row"><div style="font-weight:700;font-size:19px;color:var(--exp)">Reset everything?</div><button data-close aria-label="Close">✕</button></div>
    <p style="margin:12px 0 0">This deletes <b>${S.accounts.length} accounts</b> and <b>${S.tx.length} records</b> from this phone, and puts the categories back to the starting list.</p>
    ${hasData?'<button data-bk style="width:100%;margin-top:14px">Save a backup file first</button>':''}
    <label for="rc">Type RESET to confirm</label><input id="rc" autocomplete="off" autocapitalize="characters" placeholder="RESET">
    <div class="err" id="rerr"></div>
    <div class="grid2" style="margin-top:14px"><button data-no>Cancel</button><button class="danger" data-yes>Delete everything</button></div>`,
  (s, close) => {
    s.querySelector('[data-close]').onclick = close; s.querySelector('[data-no]').onclick = close;
    const bk = s.querySelector('[data-bk]'); if(bk) bk.onclick = () => { saveBackupFile(); toast('Backup file saved to Downloads'); bk.textContent = 'Backup saved'; };
    const inp = s.querySelector('#rc'), err = s.querySelector('#rerr');
    inp.oninput = () => err.textContent = '';
    s.querySelector('[data-yes]').onclick = () => {
      if(inp.value.trim().toUpperCase() !== 'RESET') return err.textContent = 'Type RESET in the box to confirm.';
      S = blank(); save(); histMonth = monthKey(today()); histAcc = ''; histSearch = '';
      close(); toast('Everything has been reset'); go('home');
    };
  });
}

/* ---------- start ---------- */
document.querySelectorAll('nav button').forEach(b => b.onclick = () => go(b.dataset.v));
const net = () => $('#offline').classList.toggle('hidden', navigator.onLine);
addEventListener('online', net); addEventListener('offline', net); net();
addEventListener('storage', e => { if(e.key===KEY){ S = load(); render(); } });
render();
if('serviceWorker' in navigator && location.protocol !== 'file:'){
  navigator.serviceWorker.register('sw.js').catch(()=>{});
}
})();
