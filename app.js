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

/* ---------- navigation and the phone's back button ---------- */
let navStack = [];
const snap = () => ({current, accSel, accMonth, catSel, catMonth, histMonth, histAcc, y: window.scrollY});
function navTab(v){ return (v==='acc'||v==='cat') ? 'home' : v; }
function pushNav(){ navStack.push(snap()); if(navStack.length > 40) navStack.shift(); }
function show(){ markNav(navTab(current)); render(); window.scrollTo(0,0); }
function go(v){
  if(v==='add'){ openTxForm(null, 'exp', current==='acc'||current==='cat' ? accSel : null, current==='cat' && catSel && catSel.type==='exp' ? catSel.name : undefined); return; }
  if(v==='home'){ navStack = []; }
  else if(v!==current){ pushNav(); }
  current = v; catSel = null; accSel = null;
  show();
}
function appBack(){
  const sheets = document.querySelectorAll('.sheet');
  if(sheets.length){ sheets[sheets.length-1].remove(); return true; }
  if(navStack.length){ const s = navStack.pop(); ({current, accSel, accMonth, catSel, catMonth, histMonth, histAcc} = s);
    markNav(navTab(current)); render(); window.scrollTo(0, s.y||0); return true; }
  if(current!=='home'){ current='home'; catSel=null; accSel=null; show(); return true; }
  return false;
}
let lastBackAt = 0, leaving = false;
function armBack(){ try{ history.pushState({kina:'guard'}, ''); }catch(e){} }
addEventListener('popstate', () => {
  if(leaving) return;
  if(appBack()){ armBack(); return; }
  const now = Date.now();
  if(now - lastBackAt < 2000){ leaving = true; history.back(); return; }
  lastBackAt = now; toast('Press back again to close the app'); armBack();
});
function render(){ ({home:renderHome, acc:renderAccountDash, cat:renderCategory, accounts:renderAccounts, history:renderHistory, more:renderMore}[current] || renderHome)(); }

/* ---------- category icons ---------- */
const ICON = {
  food:'<path d="M4 11h16a8 8 0 0 1-16 0z"/><path d="M8 7c0-1.5 1-2 1-3M12 7c0-1.5 1-2 1-3M16 7c0-1.5 1-2 1-3"/>',
  fuel:'<path d="M4 20V5a2 2 0 0 1 2-2h6a2 2 0 0 1 2 2v15M3 20h12M4 10h10"/><path d="M14 8h2a2 2 0 0 1 2 2v6a1.5 1.5 0 0 0 3 0V8l-3-3"/>',
  phone:'<rect x="7" y="2" width="10" height="20" rx="2"/><path d="M11 18h2"/>',
  family:'<circle cx="8" cy="7" r="3"/><circle cx="17" cy="9" r="2.5"/><path d="M2 21v-1a6 6 0 0 1 12 0v1M14 21v-1a4 4 0 0 1 8 0v1"/>',
  home:'<path d="M3 11l9-7 9 7"/><path d="M5 10v10h14V10M10 20v-6h4v6"/>',
  business:'<rect x="3" y="7" width="18" height="13" rx="2"/><path d="M9 7V5a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v2M3 13h18"/>',
  health:'<path d="M12 21s-8-5-8-11a4.5 4.5 0 0 1 8-2.8A4.5 4.5 0 0 1 20 10c0 6-8 11-8 11z"/><path d="M12 10v5M9.5 12.5h5"/>',
  school:'<path d="M2 9l10-5 10 5-10 5z"/><path d="M6 11v5c0 1.5 3 3 6 3s6-1.5 6-3v-5M22 9v6"/>',
  wallet:'<path d="M3 7a2 2 0 0 1 2-2h13v4"/><rect x="3" y="7" width="18" height="13" rx="2"/><path d="M16 14h2"/>',
  coins:'<ellipse cx="9" cy="7" rx="6" ry="3"/><path d="M3 7v5c0 1.7 2.7 3 6 3s6-1.3 6-3V7"/><path d="M15 11c3.3 0 6 1.3 6 3v4c0 1.7-2.7 3-6 3s-6-1.3-6-3"/>',
  gift:'<rect x="3" y="9" width="18" height="12" rx="1"/><path d="M12 9v12M3 13h18M12 9C10 4 6 5 7 8c.5 1 5 1 5 1s4.5 0 5-1c1-3-3-4-5 1"/>',
  bank:'<path d="M3 10l9-6 9 6M5 10v8M9.5 10v8M14.5 10v8M19 10v8M3 20h18"/>',
  other:'<circle cx="5" cy="12" r="1.5"/><circle cx="12" cy="12" r="1.5"/><circle cx="19" cy="12" r="1.5"/>'
};
const ICON_RULES = [[/\bbank|\bbsp\b|westpac|\banz\b|savings|nasfund|credit union/,'bank'],[/\bcash\b|wallet|pocket/,'wallet'],[/business|trading|store|shop/,'business'],[/food|grocer|market|meal|kai/,'food'],[/fuel|transport|\bbus\b|pmv|taxi|\bcar\b|hilux|vehicle/,'fuel'],[/phone|credit|data|digicel|bmobile/,'phone'],
  [/family|church|wantok|tithe|custom/,'family'],[/bill|rent|house|power|water|electric/,'home'],
  [/health|medic|clinic|hospital|doctor/,'health'],[/school|fee|educat/,'school'],[/salary|wage|pay/,'wallet'],[/allowance|loan|interest/,'coins'],[/gift|present/,'gift']];
const TILE_COLORS = ['#0F6E56','#993C1D','#185FA5','#854F0B','#534AB7','#993556','#3B6D11','#5F5E5A'];
function iconFor(name){ const n = String(name).toLowerCase(); for(const [re,k] of ICON_RULES) if(re.test(n)) return k; return /other/.test(n) ? 'other' : null; }
function iconSvg(name, size, letterFrom){
  const k = iconFor(name);
  if(!k) return `<span style="font-size:${Math.round(size*0.7)}px;font-weight:800">${esc(String(letterFrom ?? name).trim().charAt(0).toUpperCase()||'?')}</span>`;
  return `<svg viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">${ICON[k]}</svg>`;
}
function tileColor(name){ let h = 0; for(const c of String(name)) h = (h*31 + c.charCodeAt(0)) >>> 0; return TILE_COLORS[h % TILE_COLORS.length]; }

/* ---------- home: accounts ---------- */
let catSel = null, catMonth = monthKey(today()), accSel = null, accMonth = monthKey(today());
function monthSums(accId, mk){
  let inc = 0, exp = 0, tin = 0, tout = 0;
  for(const t of S.tx){ if(monthKey(t.date)!==mk) continue;
    if(t.type==='inc' && t.acc===accId) inc += t.amt;
    else if(t.type==='exp' && t.acc===accId) exp += t.amt;
    else if(t.type==='trf'){ if(t.acc===accId) tout += t.amt; if(t.to===accId) tin += t.amt; } }
  return {inc, exp, tin, tout};
}
function openAccount(id){ pushNav(); accSel = id; accMonth = monthKey(today()); current = 'acc'; show(); }
function markNav(v){ document.querySelectorAll('nav button').forEach(b => b.classList.toggle('on', b.dataset.v===v)); }

function renderHome(){
  $('#title').textContent = 'Kina Tracker';
  if(!S.accounts.length){
    view.innerHTML = `<div class="card empty"><div style="font-size:19px;font-weight:700;color:var(--ink);margin-bottom:6px">Start with your first account</div>
      An account is where your money sits: cash in your wallet, your bank account, mobile money, or money set aside for a project.
      <button class="primary" id="firstAcc">Add an account</button></div>`;
    $('#firstAcc').onclick = () => openAccForm(); return;
  }
  const mk = monthKey(today()), mn = MONTHS[+mk.slice(5)-1];
  const total = S.accounts.reduce((s,a)=>s+balance(a.id),0);
  let spent = 0, earned = 0; S.accounts.forEach(a => { const m = monthSums(a.id, mk); spent += m.exp; earned += m.inc; });
  const recent = sortedTx().slice(0,5);
  view.innerHTML = `
  <div class="card hero"><div style="font-size:14px;opacity:.85">Total in all accounts</div><div class="big">${fmt(total)}</div>
    <div class="grid2" style="margin-top:10px"><div><span style="font-size:13px;opacity:.85">Spent in ${mn}</span><b class="hv">${fmt(spent)}</b></div>
      <div><span style="font-size:13px;opacity:.85">Received in ${mn}</span><b class="hv">${fmt(earned)}</b></div></div></div>
  <div class="row" style="margin:4px 2px 0"><h2 style="margin:0">Your accounts</h2><span class="muted" style="font-size:13px">Tap to open</span></div>
  <div class="tiles acc-tiles">${S.accounts.map(a => { const col = tileColor(a.name);
    return `<button class="tile acc-tile" data-acc="${esc(a.id)}" aria-label="Open ${esc(a.name)}">
      <span class="ti-ic" style="background:${col}1f;color:${col}">${iconSvg(a.purpose+' '+a.name, 28, a.name)}</span>
      <span class="ti-nm">${esc(a.name)}</span></button>`; }).join('')}
    <button class="tile acc-tile add-tile" id="newAcc" aria-label="New account"><span class="ti-ic"><svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg></span><span class="ti-nm">New account</span></button>
  </div>
  <button id="newTrf" style="width:100%;margin:12px 0" ${S.accounts.length<2?'disabled':''}>Transfer between accounts</button>
  <div class="card"><div class="row"><h2 style="margin:0">Recent</h2><button id="seeHist" class="sm">See all</button></div>
    ${recent.length ? recent.map(txRow).join('') : '<div class="muted" style="padding-top:8px">Open an account above to record your first expense.</div>'}
  </div>
  ${backupNudge()}`;
  view.querySelectorAll('[data-acc]').forEach(el => el.onclick = () => openAccount(el.dataset.acc));
  $('#newAcc').onclick = () => openAccForm();
  $('#newTrf').onclick = () => { if(S.accounts.length<2) return toast('Add a second account to make transfers'); openTxForm(null,'trf'); };
  $('#seeHist').onclick = () => go('history');
  bindTxRows(view);
  const nb = $('#nudgeBackup'); if(nb) nb.onclick = () => go('more');
}

/* ---------- second page: one account ---------- */
function renderAccountDash(){
  const a = acc(accSel); if(!a){ current='home'; return renderHome(); }
  $('#title').textContent = a.name;
  const mk = accMonth, m = monthSums(a.id, mk);
  const sumCat = (type, c) => S.tx.filter(t=>t.type===type && t.acc===a.id && t.cat===c && monthKey(t.date)===mk).reduce((s,t)=>s+t.amt,0);
  const tiles = (type, list) => list.map(c => { const v = sumCat(type, c), col = tileColor(c);
    return `<button class="tile" data-cat="${esc(c)}" data-ct="${type}">
      <span class="ti-ic" style="background:${col}1f;color:${col}">${iconSvg(c, 26)}</span>
      <span class="ti-nm">${esc(c)}</span><span class="ti-v ${v?(type==='exp'?'exp':'inc'):''}">${v?fmt(v):'—'}</span></button>`; }).join('');
  const trf = sortedTx().filter(t => t.type==='trf' && (t.acc===a.id || t.to===a.id) && monthKey(t.date)===mk);
  view.innerHTML = `<button id="back" class="sm" style="margin-bottom:10px">‹ All accounts</button>
  <div class="card hero"><div style="font-size:14px;opacity:.85">${esc(a.purpose)}</div>
    <div style="font-size:21px;font-weight:700;margin-top:2px">${esc(a.name)}</div>
    <div class="big" style="margin-top:4px">${fmt(balance(a.id))}</div>
    <div class="row" style="margin-top:10px;background:rgba(255,255,255,.12);border-radius:10px;padding:2px">
      <button id="pm" class="mbtn" aria-label="Previous month">‹</button><b>${monthName(mk)}</b><button id="nm" class="mbtn" aria-label="Next month">›</button></div>
    <div class="grid2" style="margin-top:10px"><div><span style="font-size:13px;opacity:.85">Money in</span><b class="hv">${fmt(m.inc + m.tin)}</b></div>
      <div><span style="font-size:13px;opacity:.85">Money out</span><b class="hv">${fmt(m.exp + m.tout)}</b></div></div></div>
  <div class="grid2" style="margin-bottom:12px"><button id="addExp">+ Expense</button><button id="addInc">+ Income</button></div>
  <div class="card"><div class="row"><h2 style="margin:0">Spending</h2><span class="muted" style="font-size:13px">${fmt(m.exp)}</span></div>
    <div class="tiles">${tiles('exp', S.expCats)}</div></div>
  <div class="card"><div class="row"><h2 style="margin:0">Income</h2><span class="muted" style="font-size:13px">${fmt(m.inc)}</span></div>
    <div class="tiles">${tiles('inc', S.incCats)}</div></div>
  <div class="card"><div class="row"><h2 style="margin:0">Transfers</h2><button id="trf" class="sm" ${S.accounts.length<2?'disabled':''}>New transfer</button></div>
    ${trf.length ? trf.map(t => { const out = t.acc===a.id; return `<div class="item" data-tx="${esc(t.id)}"><div><div class="t">${out?'To '+esc(accName(t.to)):'From '+esc(accName(t.acc))}</div><div class="s">${esc(dayLabel(t.date))}${t.note?' · '+esc(t.note):''}</div></div><div class="money trf">${out?'-':'+'}${fmt(t.amt)}</div></div>`; }).join('')
      : `<div class="muted" style="padding-top:8px">No transfers in ${monthName(mk)}.</div>`}</div>
  <button id="editAcc" style="width:100%;margin-bottom:12px">Edit this account</button>`;
  $('#back').onclick = () => appBack();
  $('#pm').onclick = () => { accMonth = shiftMonth(accMonth,-1); render(); };
  $('#nm').onclick = () => { accMonth = shiftMonth(accMonth,1); render(); };
  $('#addExp').onclick = () => openTxForm(null, 'exp', a.id);
  $('#addInc').onclick = () => openTxForm(null, 'inc', a.id);
  $('#trf').onclick = () => { if(S.accounts.length<2) return toast('Add a second account to make transfers'); openTxForm(null, 'trf', a.id); };
  $('#editAcc').onclick = () => openAccForm(a);
  view.querySelectorAll('[data-cat]').forEach(el => el.onclick = () => { pushNav(); catSel = {type:el.dataset.ct, name:el.dataset.cat, acc:a.id}; catMonth = mk; current = 'cat'; show(); });
  bindTxRows(view);
}

/* ---------- third page: one category in one account ---------- */
function renderCategory(){
  if(!catSel){ current = 'home'; return renderHome(); }
  const {type, name, acc:accId} = catSel, col = tileColor(name), a = acc(accId);
  $('#title').textContent = name;
  const match = t => t.type===type && t.cat===name && (!accId || t.acc===accId);
  const list = sortedTx().filter(t => match(t) && monthKey(t.date)===catMonth);
  const tot = list.reduce((s,t)=>s+t.amt,0);
  const prev = S.tx.filter(t => match(t) && monthKey(t.date)===shiftMonth(catMonth,-1)).reduce((s,t)=>s+t.amt,0);
  let diff = '';
  if(prev){ const d = tot - prev; diff = d===0 ? 'Same as last month' : fmt(Math.abs(d))+(d>0?' more':' less')+' than last month'; }
  let html = `<button id="back" class="sm" style="margin-bottom:10px">‹ Back to ${esc(a ? a.name : 'home')}</button>
  <div class="card"><div class="row" style="justify-content:flex-start;gap:14px">
      <span class="ti-ic" style="background:${col}1f;color:${col};width:56px;height:56px">${iconSvg(name, 30)}</span>
      <div><div style="font-weight:700;font-size:19px">${esc(name)}</div><div class="muted">${type==='exp'?'Spending':'Income'}${a?' · '+esc(a.name):''}</div></div></div>
    <div class="row" style="margin-top:14px"><button id="pm" aria-label="Previous month">‹</button><b>${monthName(catMonth)}</b><button id="nm" aria-label="Next month">›</button></div>
    <div class="big ${type==='exp'?'exp':'inc'}" style="margin-top:8px">${fmt(tot)}</div>
    <div class="muted">${list.length} record${list.length===1?'':'s'}${diff?' · '+esc(diff):''}</div>
    <button class="primary" id="addHere">Add ${type==='exp'?'an expense':'income'} to ${esc(name)}</button></div>`;
  if(!list.length) html += `<div class="card empty">Nothing recorded in ${esc(name)} for ${monthName(catMonth)}.</div>`;
  else { let day=''; html += '<div class="card" style="padding-top:2px">';
    list.forEach(t => { if(t.date!==day){ day=t.date; html += `<div class="day">${esc(dayLabel(day))}</div>`; } html += txRow(t); });
    html += '</div>'; }
  view.innerHTML = html;
  $('#back').onclick = () => appBack();
  $('#pm').onclick = () => { catMonth = shiftMonth(catMonth,-1); render(); };
  $('#nm').onclick = () => { catMonth = shiftMonth(catMonth,1); render(); };
  $('#addHere').onclick = () => openTxForm(null, type, accId, name);
  bindTxRows(view);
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
  view.querySelectorAll('[data-acc]').forEach(el => el.onclick = () => openAccount(el.dataset.acc));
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

function openTxForm(t, presetType, presetAcc, presetCat){
  if(!S.accounts.length){ toast('Add an account first'); go('accounts'); openAccForm(); return; }
  const editing = !!t;
  let type = t?.type || presetType || 'exp';
  let cat = t?.cat || presetCat || '';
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
  $('#title').textContent = 'Settings and backup';
  const last = S.lastBackup ? new Date(S.lastBackup).toLocaleDateString('en-AU',{day:'numeric',month:'short',year:'numeric'}) : 'never';
  const tm = getTheme();
  view.innerHTML = `
  <div class="card"><h2>Appearance</h2>
    <div class="seg" id="themeSeg">${[['auto','Auto'],['light','Light'],['dark','Dark']].map(([k,l])=>`<button data-th="${k}" class="${tm===k?'on':''}">${l}</button>`).join('')}</div>
    <div class="muted" style="margin-top:8px">Auto follows your phone's own setting.</div></div>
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
  view.querySelectorAll('[data-th]').forEach(b => b.onclick = () => { setTheme(b.dataset.th); render(); });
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

/* ---------- light / dark mode ---------- */
const THEME_KEY = 'kinaTracker.theme';
const darkQuery = window.matchMedia ? matchMedia('(prefers-color-scheme: dark)') : null;
function getTheme(){ try{ const m = localStorage.getItem(THEME_KEY); return m==='light'||m==='dark' ? m : 'auto'; }catch(e){ return 'auto'; } }
function isDark(){ const m = getTheme(); return m==='dark' || (m==='auto' && !!darkQuery && darkQuery.matches); }
function applyTheme(){
  const m = getTheme(), root = document.documentElement;
  if(m==='auto') delete root.dataset.theme; else root.dataset.theme = m;
  root.classList.toggle('is-dark', isDark());
  const meta = document.querySelector('meta[name=theme-color]'); if(meta) meta.content = isDark() ? '#0a3d30' : '#0F6E56';
}
function setTheme(m){ try{ if(m==='auto') localStorage.removeItem(THEME_KEY); else localStorage.setItem(THEME_KEY, m); }catch(e){} applyTheme(); }
if(darkQuery && darkQuery.addEventListener) darkQuery.addEventListener('change', applyTheme);
applyTheme();
$('#themeBtn').onclick = () => { setTheme(isDark() ? 'light' : 'dark'); toast(isDark() ? 'Dark mode' : 'Light mode'); if(current==='more') render(); };

/* ---------- start ---------- */
document.querySelectorAll('nav button').forEach(b => b.onclick = () => go(b.dataset.v));
const net = () => $('#offline').classList.toggle('hidden', navigator.onLine);
addEventListener('online', net); addEventListener('offline', net); net();
addEventListener('storage', e => { if(e.key===KEY){ S = load(); render(); } });
render();
try{ history.replaceState({kina:'root'}, ''); }catch(e){}
armBack();
if('serviceWorker' in navigator && location.protocol !== 'file:'){
  navigator.serviceWorker.register('sw.js').catch(()=>{});
}
})();
