/* Studio Desk — sign-in, sync between devices, and the read-only view a client gets.
   Passwords never leave the browser: a slow key is derived here and only that is sent. */

const SD_SESSION = 'studioDesk.session';
const SD_SYNC = 'studioDesk.sync';          // which online version this device last matched
const SD_SAFETY = 'studioDesk.beforeSync';  // the copy replaced during a sync, kept just in case
const SD_OFFLINE = 'studioDesk.offline';    // "use without signing in" (only offered on your own computer)
const KDF_ROUNDS = 310000;

const isOwnComputer = () => location.protocol === 'file:' || /^(localhost|127\.0\.0\.1)$/.test(location.hostname);
const readJSON = k => { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch (e) { return null; } };

const Cloud = {
  session: readJSON(SD_SESSION),
  status: 'Connecting…', last: 0, checked: 0, busy: false, conflict: false, online: true
};

function cloudMode() {
  if (!window.SD_API) return 'local';
  if (/^#\/(join|setup)\//.test(location.hash)) return 'gate';
  if (Cloud.session) return Cloud.session.user.role === 'client' ? 'client' : 'owner';
  if (isOwnComputer() && localStorage.getItem(SD_OFFLINE)) return 'local';
  return 'gate';
}

/* ---------- talking to the server ---------- */
async function api(path, body, method) {
  let res;
  try {
    res = await fetch(window.SD_API + path, {
      method: method || (body === undefined ? 'GET' : 'POST'),
      headers: { ...(body === undefined ? {} : { 'Content-Type': 'application/json' }), ...(Cloud.session ? { Authorization: 'Bearer ' + Cloud.session.token } : {}) },
      body: body === undefined ? undefined : JSON.stringify(body)
    });
  } catch (e) { const err = new Error('No connection to the server.'); err.offline = true; throw err; }
  const out = await res.json().catch(() => ({}));
  if (!res.ok) { const err = new Error(out.error || 'The server did not accept that.'); err.status = res.status; err.body = out; throw err; }
  return out;
}

const toHex = b => [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');
const newSalt = () => toHex(crypto.getRandomValues(new Uint8Array(16)));
async function deriveKey(password, salt) {
  const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveBits']);
  return toHex(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: new TextEncoder().encode('studio-desk:' + salt), iterations: KDF_ROUNDS }, base, 256));
}

function setSession(s) {
  Cloud.session = s;
  if (s) localStorage.setItem(SD_SESSION, JSON.stringify(s)); else localStorage.removeItem(SD_SESSION);
}
function signedOutByServer() { setSession(null); toast('Please sign in again', 'err'); setTimeout(() => location.reload(), 900); }

/* ---------- sign in / invite / first setup screens ---------- */
function showGate(msg) {
  document.body.classList.add('gated');
  let root = $('#auth-root');
  if (!root) { root = document.createElement('div'); root.id = 'auth-root'; document.body.appendChild(root); }
  const m = location.hash.match(/^#\/(join|setup)\/([0-9a-zA-Z_-]+)/);
  const kind = m ? m[1] : 'login', code = m ? m[2] : '';
  const title = { login: 'Sign in', join: 'Create your account', setup: 'Create your admin account' }[kind];
  const pass = (name, label, auto) => `<label class="fld"><span>${label}</span><input name="${name}" type="password" required minlength="${auto === 'current-password' ? 1 : 10}" autocomplete="${auto}"></label>`;
  root.innerHTML = `<form class="auth" id="auth-form" data-kind="${kind}" data-code="${esc(code)}">
    <div class="auth-brand"><span class="brand-mark">SD</span><div><b>Studio Desk</b><small class="mut">quotes · bills · invoices</small></div></div>
    <h2>${title}</h2>
    <p class="mut sm" id="auth-intro">${kind === 'login' ? 'Use your name or email and your password.' : kind === 'setup' ? 'This is your owner login. Choose a password only you know.' : 'Checking your invite…'}</p>
    ${kind === 'login' ? `<label class="fld"><span>Name or email</span><input name="id" required autocomplete="username" autocapitalize="none"></label>${pass('password', 'Password', 'current-password')}`
      : `<label class="fld"><span>Your name</span><input name="name" required autocomplete="name"></label>
         <label class="fld"><span>Email (you will sign in with it)</span><input name="email" type="email" required autocomplete="username"></label>
         ${pass('password', 'Password · at least 10 characters', 'new-password')}${pass('password2', 'Repeat password', 'new-password')}`}
    <p class="acc sm" id="auth-err">${esc(msg || '')}</p>
    <button class="btn pri" type="submit">${kind === 'login' ? 'Sign in' : 'Create account'}</button>
    ${kind === 'login' ? '<p class="mut sm">Are you a client? Open the invite link you were sent to create your account. Forgot your password? Ask for a new invite.</p>' : '<p class="sm"><a href="#/" data-gate="login">I already have an account</a></p>'}
    ${isOwnComputer() ? '<p class="sm"><a href="#/" data-gate="offline">Use on this computer without signing in</a></p>' : ''}
  </form>`;
  $('#auth-form').addEventListener('submit', submitGate);
  root.onclick = e => {
    const a = e.target.closest('[data-gate]'); if (!a) return;
    e.preventDefault();
    if (a.dataset.gate === 'offline') localStorage.setItem(SD_OFFLINE, '1');
    history.replaceState(null, '', location.pathname + location.search);
    if (a.dataset.gate === 'offline') location.reload(); else showGate();
  };
  if (kind === 'join') api('/invite/info', { code }).then(i => {
    $('#auth-intro').textContent = `${i.studio} invited you to see your project, bills and files.`;
    const f = $('#auth-form'); f.elements.name.value = i.name || ''; f.elements.email.value = i.email || '';
  }).catch(e => { $('#auth-intro').textContent = ''; $('#auth-err').textContent = e.message; $('#auth-form button[type=submit]').disabled = true; });
}

async function submitGate(e) {
  e.preventDefault();
  const f = e.target, kind = f.dataset.kind, v = n => f.elements[n] ? f.elements[n].value : '';
  const err = $('#auth-err'), b = $('button[type=submit]', f);
  err.textContent = '';
  if (kind !== 'login' && v('password') !== v('password2')) { err.textContent = 'The two passwords are different.'; return; }
  b.disabled = true; b.textContent = 'Please wait…';
  try {
    let s;
    if (kind === 'login') {
      const { salt } = await api('/auth/salt', { id: v('id') });
      s = await api('/auth/login', { id: v('id'), key: await deriveKey(v('password'), salt) });
    } else {
      const salt = newSalt();
      s = await api(kind === 'setup' ? '/setup' : '/invite/accept', { code: f.dataset.code, name: v('name'), email: v('email'), salt, key: await deriveKey(v('password'), salt) });
    }
    setSession(s);
    localStorage.removeItem(SD_OFFLINE);
    history.replaceState(null, '', location.pathname + location.search + '#/');
    location.reload();
  } catch (x) {
    err.textContent = x.message;
    b.disabled = false; b.textContent = kind === 'login' ? 'Sign in' : 'Create account';
  }
}

/* ---------- owner sync ---------- */
function fingerprint(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return s.length + ':' + (h >>> 0).toString(36); }
const hasWork = d => !!(d && ((d.clients || []).length || (d.projects || []).length));
const syncState = () => { const s = readJSON(SD_SYNC); return s && s.user === Cloud.session.user.id ? s : null; };
const markSynced = (base, text) => localStorage.setItem(SD_SYNC, JSON.stringify({ user: Cloud.session.user.id, base, hash: fingerprint(text) }));
const userBusy = () => !!$('#modal-root').innerHTML || /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName || '');

function adopt(data, version) {
  Store.data = migrate(data); S = Store.data;
  Store.save(true);
  markSynced(version, JSON.stringify(Store.data));
  document.documentElement.style.setProperty('--acc', S.profile.accent);
  rerenderView();
}

async function push(base) {
  const text = JSON.stringify(Store.data);
  const r = await api('/data', { base, data: JSON.parse(text) }, 'PUT');
  markSynced(r.version, text);
}

async function syncNow(manual) {
  if (Cloud.busy || Cloud.conflict || cloudMode() !== 'owner') return false;
  Cloud.busy = true;
  let ok = false;
  try {
    const { version } = await api('/data/version');
    const mine = syncState(), now = JSON.stringify(Store.data);
    if (!mine) {                                     // first sync of this account on this device
      if (!version) { if (hasWork(Store.data)) await push(0); else markSynced(0, now); }
      else {
        const server = await api('/data');
        if (!hasWork(Store.data) || JSON.stringify(server.data) === now) adopt(server.data, server.version);
        else if (!hasWork(server.data)) await push(server.version);
        else askWhichCopy(server);
      }
    } else {
      const changed = fingerprint(now) !== mine.hash;
      if (version > mine.base) {
        if (changed) askWhichCopy(await api('/data'));
        else if (manual || !userBusy()) { const server = await api('/data'); adopt(server.data, server.version); toast('Updated from your other device'); }
      } else if (version < mine.base) await push(version);
      else if (changed) await push(mine.base);
    }
    Cloud.online = true; Cloud.checked = Date.now();
    if (!Cloud.conflict) { Cloud.last = Date.now(); Cloud.status = 'Synced'; ok = true; }
  } catch (e) {
    Cloud.checked = Date.now();
    if (e.status === 401) signedOutByServer();
    else if (e.status !== 409) { Cloud.online = !e.offline; Cloud.status = e.offline ? 'Offline — will sync later' : e.message; if (manual) toast(e.message, 'err'); }
  } finally { Cloud.busy = false; paintSync(); }
  return ok;
}

function askWhichCopy(server) {
  Cloud.conflict = true; Cloud.status = 'Choose which copy to keep';
  const line = d => `${(d.projects || []).length} projects · ${(d.clients || []).length} clients · ${(d.projects || []).reduce((n, p) => n + (p.payments || []).length, 0)} payments`;
  Cloud.pending = server;
  openModal(`<div class="modal-h"><h3>Two different copies</h3></div>
    <div class="modal-b"><p>This device and your online account both have changes. Choose the one to keep. The other is stored on this device so it can still be downloaded from My profile.</p>
      <div class="bk-row"><div class="grow"><b>Online copy</b><div class="mut sm">${esc(line(server.data))} · saved ${esc(bkWhen(server.updated))}</div></div>${btn('Keep online', 'sync-keep', 'data-v="online"', 'pri')}</div><br>
      <div class="bk-row"><div class="grow"><b>This device</b><div class="mut sm">${esc(line(Store.data))}</div></div>${btn('Keep this device', 'sync-keep', 'data-v="device"')}</div></div>
    <div class="modal-f"><span class="mut sm">Syncing is paused until you choose.</span></div>`);
}

async function keepCopy(which) {
  const server = Cloud.pending; if (!server) return;
  try {
    localStorage.setItem(SD_SAFETY, JSON.stringify(which === 'online' ? Store.data : server.data));
    if (which === 'online') adopt(server.data, server.version);
    else { Store.save(true); await push(server.version); }
    Cloud.conflict = false; Cloud.pending = null; Cloud.status = 'Synced'; Cloud.last = Date.now();
    closeModal(); rerenderView(); toast('Done — your devices now match');
  } catch (e) { Cloud.conflict = false; Cloud.pending = null; closeModal(); toast(e.message, 'err'); }
  paintSync();
}

function syncTick() {
  if (document.hidden || Cloud.conflict) return;
  const mine = syncState();
  const changed = !mine || fingerprint(JSON.stringify(Store.data)) !== mine.hash;
  const wait = !Cloud.online ? 20000 : changed ? 2500 : 30000;
  if (Date.now() - Cloud.checked >= wait) syncNow();
  else paintSync();
}

function initSync() {
  document.body.classList.add('signed-in');
  window.addEventListener('storage', e => {          // another tab of this browser saved: stay in step
    if (e.key !== STORE_KEY || !e.newValue || userBusy()) return;
    Store.data = migrate(JSON.parse(e.newValue)); S = Store.data; rerenderView();
  });
  window.addEventListener('online', () => syncNow());
  document.addEventListener('visibilitychange', () => { if (!document.hidden) syncNow(); });
  setInterval(syncTick, 1500);
  syncNow();
}

function paintSync() {
  const chip = $('#sync-chip');
  if (chip) {
    chip.hidden = cloudMode() !== 'owner';
    chip.classList.toggle('warn', Cloud.status !== 'Synced');
    chip.textContent = Cloud.status === 'Synced' ? '✓ Synced' : Cloud.online ? '↻ ' + Cloud.status : '⚠ Offline';
  }
  const t = $('#sync-status');
  if (t) t.textContent = Cloud.status + (Cloud.last ? ` · last ${new Date(Cloud.last).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' })}` : '');
}

/* ---------- account card, password, sign out ---------- */
function accountCard() {
  if (!window.SD_API) return '';
  if (cloudMode() !== 'owner') return `<section class="card"><div class="card-h"><h3>Account &amp; sync</h3></div><p class="mut sm">You are using this computer without signing in. Sign in to see your projects on every device.</p>${btn('Sign in', 'sign-in', '', 'pri')}</section>`;
  const u = Cloud.session.user;
  return `<section class="card"><div class="card-h"><h3>Account &amp; sync</h3><span class="spill s-completed">Admin</span></div>
    <p><b>${esc(u.name)}</b><br><span class="mut sm">${esc(u.email)}</span></p>
    <p class="sm" id="sync-status">${esc(Cloud.status)}</p>
    <div class="acts">${btn('Sync now', 'sync-now', '', 'pri')}${btn('Change password', 'pw-open')}${btn('Sign out', 'sign-out', '', 'warn')}</div>
    ${localStorage.getItem(SD_SAFETY) ? `<p class="sm" style="margin-top:10px">${btn('Download the copy replaced during sync', 'sync-safety', '', 'sm ghost')}</p>` : ''}
    <p class="mut sm">Sign in with your name or email on any phone or computer to see the same projects. To let a client see theirs, open <b>Clients</b>, pick the client and create an invite link.</p>
  </section>`;
}

function passwordModal() {
  openModal(`<div class="modal-h"><h3>Change password</h3><button class="ib" data-act="modal-close">×</button></div>
    <form id="pw-form"><div class="modal-b">
      <input type="text" autocomplete="username" value="${esc(Cloud.session.user.email)}" hidden>
      <label class="fld"><span>Current password</span><input name="old" type="password" required autocomplete="current-password"></label>
      <label class="fld"><span>New password · at least 10 characters</span><input name="next" type="password" required minlength="10" autocomplete="new-password"></label>
      <p class="acc sm" id="pw-err"></p></div>
    <div class="modal-f"><span class="mut sm">Other devices will be signed out.</span><button class="btn pri" type="submit">Save password</button></div></form>`);
  $('#pw-form').addEventListener('submit', async e => {
    e.preventDefault();
    const f = e.target; $('button[type=submit]', f).disabled = true;
    try {
      const { salt } = await api('/auth/salt', { id: Cloud.session.user.email });
      const next = newSalt();
      await api('/auth/password', { oldKey: await deriveKey(f.elements.old.value, salt), salt: next, key: await deriveKey(f.elements.next.value, next) });
      closeModal(); toast('Password changed');
    } catch (x) { $('#pw-err').textContent = x.message; $('button[type=submit]', f).disabled = false; }
  });
}

async function signOut() {
  if (cloudMode() === 'owner') {
    const synced = await syncNow();
    if (!confirm(synced ? 'Sign out? Your projects stay in your online account and are removed from this device.' : 'Your latest changes have NOT reached your online account. Sign out and lose them from this device?')) return;
    localStorage.removeItem(STORE_KEY); localStorage.removeItem(SD_SYNC); localStorage.removeItem(SD_SAFETY);
    Store.save = () => {};
  }
  try { await api('/auth/logout', {}); } catch (e) { /* signing out locally still works */ }
  setSession(null);
  location.hash = ''; location.reload();
}

/* ---------- client invites (inside the client window) ---------- */
function inviteBlock(d) {
  if (cloudMode() !== 'owner') return '';
  if (d._new) return '<div class="sub-h">Client login</div><p class="mut sm">Save the client first, then reopen to create their invite link.</p>';
  return `<div class="sub-h">Client login</div><div id="invite-box" data-client="${esc(d.id)}"><p class="mut sm">Checking…</p></div>`;
}

async function loadAccess(clientId, link) {
  const box = () => $(`#invite-box[data-client="${clientId}"]`);
  try {
    const a = await api('/access', { clientId });
    if (!box()) return;
    const acc = a.accounts[0];
    box().innerHTML = `<p class="sm">${acc ? `<b>${esc(acc.email)}</b> can sign in and see this client’s projects.${acc.last_seen ? ` <span class="mut">Last signed in ${esc(bkWhen(acc.last_seen))}</span>` : ''}` : a.invite ? 'An invite link is waiting to be used.' : 'No login yet. This client cannot see anything.'}</p>
      ${link ? `<div class="bk-row"><div class="grow"><input readonly value="${esc(link)}" id="invite-link"><div class="mut sm">Works once, for 14 days. Send it only to this client.</div></div>
        <div class="acts">${btn('Copy', 'invite-copy', '', 'sm pri')}${btn('WhatsApp', 'invite-wa', `data-id="${esc(clientId)}"`, 'sm')}</div></div>` : ''}
      <div class="acts">${btn(acc || a.invite ? 'New invite link' : 'Create invite link', 'invite-create', `data-id="${esc(clientId)}"`, 'sm')}${acc || a.invite ? btn('Remove access', 'invite-remove', `data-id="${esc(clientId)}"`, 'sm ghost warn') : ''}</div>`;
  } catch (e) { if (box()) box().innerHTML = `<p class="sm acc">${esc(e.message)}</p>`; }
}

async function createInvite(clientId) {
  try {
    if (!(await syncNow(true))) return toast('Sync first, then try again', 'err');
    const r = await api('/invites', { clientId });
    loadAccess(clientId, `${location.origin}${location.pathname}#/join/${r.code}`);
  } catch (e) { toast(e.message, 'err'); }
}

function cloudAction(act, a) {
  switch (act) {
    case 'sync-now': syncNow(true).then(ok => ok && toast('Synced')); return true;
    case 'sync-chip': location.hash = '#/profile'; if (!Cloud.conflict) syncNow(true); return true;
    case 'sync-keep': keepCopy(a.dataset.v); return true;
    case 'sync-safety': downloadBlob(new Blob([localStorage.getItem(SD_SAFETY) || ''], { type: 'application/json' }), 'Studio-Desk-replaced-copy.json'); return true;
    case 'sign-in': localStorage.removeItem(SD_OFFLINE); location.reload(); return true;
    case 'sign-out': signOut(); return true;
    case 'pw-open': passwordModal(); return true;
    case 'invite-create': createInvite(a.dataset.id); return true;
    case 'invite-remove': if (confirm('Remove this client’s access? They are signed out immediately.')) api('/access/remove', { clientId: a.dataset.id }).then(() => { loadAccess(a.dataset.id); toast('Access removed'); }).catch(e => toast(e.message, 'err')); return true;
    case 'invite-copy': navigator.clipboard.writeText($('#invite-link').value).then(() => toast('Link copied'), () => { $('#invite-link').select(); toast('Select and copy the link', 'err'); }); return true;
    case 'invite-wa': {
      const c = S.clients.find(x => x.id === a.dataset.id) || {};
      const text = `Hi ${(c.name || c.company || '').split(' ')[0]},\n\nHere is your private link to see your project, bills and files:\n${$('#invite-link').value}\n\nOpen it, choose a password and you are in. The link works once.\n\n${S.profile.name}`;
      const n = waNumber(c.whatsapp || c.phone || '');
      window.open(`https://wa.me/${n}?text=${encodeURIComponent(text)}`, '_blank', 'noopener'); return true;
    }
  }
  return false;
}

/* ---------- the client's view ---------- */
const Portal = { spec: null };

async function bootPortal() {
  document.body.classList.add('gated');
  const root = $('#auth-root') || document.body.appendChild(Object.assign(document.createElement('div'), { id: 'auth-root' }));
  root.innerHTML = '<p class="portal-wait">Loading your project…</p>';
  Store.save = () => {};                              // a client view is never written over this device's data
  try {
    const r = await api('/portal');
    Store.data = migrate(r.data); S = Store.data;
    document.documentElement.style.setProperty('--acc', S.profile.accent || '#e53935');
    renderPortal(r.updated);
  } catch (e) {
    if (e.status === 401 || e.status === 403) return signedOutByServer();
    root.innerHTML = `<div class="auth"><h2>Could not load</h2><p>${esc(e.message)}</p><button class="btn pri" data-portal="reload">Try again</button><button class="btn ghost" data-portal="out">Sign out</button></div>`;
  }
  root.onclick = portalClick;
  $('#modal-root').onclick = e => { if (e.target.closest('[data-act="modal-close"]') || e.target.dataset.act === 'modal-close-bg') closeModal(); };
  window.addEventListener('resize', fitDocView);
  window.addEventListener('hashchange', () => { if (/^#\/(join|setup)\//.test(location.hash)) location.reload(); });
}

function renderPortal(updated) {
  const pr = S.profile, u = Cloud.session.user;
  const wa = waNumber(pr.phone);
  $('#auth-root').innerHTML = `<div class="portal">
    <header class="po-h"><div><b>${esc(pr.studio || pr.name)}</b><div class="mut sm">Signed in as ${esc(u.name)}</div></div>
      <div class="acts"><button class="btn sm" data-portal="reload">Refresh</button><button class="btn sm ghost" data-portal="pw">Password</button><button class="btn sm ghost" data-portal="out">Sign out</button></div></header>
    ${S.projects.length ? S.projects.map(portalProject).join('') : '<section class="card"><b>Nothing to show yet</b><p class="mut">Your project will appear here once it is shared.</p></section>'}
    <section class="card"><div class="card-h"><h3>Questions?</h3></div><p class="sm">${esc(pr.name)}</p>
      <div class="acts">${pr.email ? `<a class="btn sm" href="mailto:${esc(pr.email)}">Email</a>` : ''}${wa ? `<a class="btn sm" href="https://wa.me/${wa}" target="_blank" rel="noopener">WhatsApp</a>` : ''}</div>
      ${updated ? `<p class="mut sm">Last updated ${esc(bkWhen(updated))}</p>` : ''}</section>
  </div>`;
}

function portalProject(p) {
  const m = money(p), step = FLOW.indexOf(p.status), h = p.hosting || {};
  const issued = p.stages.map((s, i) => ({ s, i })).filter(({ s, i }) => !m.unpriced && (s.billDate || m.alloc[i].got > 0));
  const docs = [['quote', 'Quotation', ''], ...issued.map(({ s, i }) => ['bill', `Bill ${i + 1} · ${s.label}`, s.id]),
    ...(!m.unpriced && (p.invoiceDate || m.balance <= 0) ? [['invoice', 'Invoice', '']] : []),
    ...(h.include && ((h.domains || []).length) ? [['hosting', 'Domain & hosting', '']] : [])];
  const updates = [...p.updates].filter(x => x.date).sort((a, b) => b.date.localeCompare(a.date)).slice(0, 12);
  return `<section class="card po-p">
    <div class="card-h"><div><h3>${esc(p.title)}</h3><div class="mut sm">${esc(p.no)}</div></div>${statusPill(p.status)}</div>
    <div class="flowdots">${FLOW.map((s, i) => `<i class="${step >= 0 && i <= step ? 'on' : ''}" title="${esc(s)}"></i>`).join('')}</div>
    ${m.unpriced ? '<p><b>Fee not fixed yet</b></p>' : `<div class="po-kpis"><div><span>Total</span><b>${inr(m.total)}</b></div><div><span>Paid</span><b class="ok">${inr(m.received)}</b></div><div><span>Balance</span><b>${inr(Math.max(0, m.balance))}</b></div></div>
    <div class="sub-h">Payments</div><div class="dls2">${p.stages.map((s, i) => `<div class="dl-r"><span class="stage-n">${i + 1}</span><div class="grow"><b>${esc(s.label)}</b> <span class="mut sm">${inr(m.alloc[i].due)}${s.dueDate && !m.alloc[i].paid ? ' · pay by ' + esc(fmtDate(s.dueDate, 'short')) : ''}</span></div>${stagePill(m.alloc[i])}</div>`).join('')}</div>`}
    <div class="sub-h">Documents</div><div class="chips">${docs.map(([k, l, id]) => `<button class="btn sm" data-portal="doc" data-p="${esc(p.id)}" data-kind="${k}" data-stage="${esc(id)}">${esc(l)}</button>`).join('')}</div>
    ${p.links.length ? `<div class="sub-h">Your links</div><div class="po-links">${p.links.map(l => `<a class="btn sm" href="${esc(/^https?:\/\//i.test(l.url) ? l.url : 'https://' + l.url)}" target="_blank" rel="noopener">${esc(l.kind)} ↗</a>`).join('')}</div>` : ''}
    ${p.deliverables.length ? `<div class="sub-h">Work</div><div class="dls2">${p.deliverables.map(d => `<div class="dl-r ${d.done ? 'done' : ''}"><span>${d.done ? '✓' : '○'}</span><div class="grow">${esc(d.name)}</div><span class="mut sm">${d.done ? (d.date ? 'done ' + esc(fmtDate(d.date, 'short')) : 'done') : d.dueDate ? 'by ' + esc(fmtDate(d.dueDate, 'short')) : 'pending'}</span></div>`).join('')}</div>` : ''}
    ${p.changes.length ? `<div class="sub-h">Changes you asked for</div><div class="dls2">${p.changes.map(c => `<div class="dl-r"><div class="grow">${esc(c.request || 'Change')}</div><span class="spill">${esc(c.status)}</span>${num(c.charge) ? `<b>${inr(c.charge)}</b>` : ''}</div>`).join('')}</div>` : ''}
    ${updates.length ? `<div class="sub-h">Updates</div><div class="po-ups">${updates.map(x => `<div class="sm"><span class="mut">${esc(fmtDate(x.date, 'short'))}</span> <b>${esc(x.title)}</b>${x.note ? ` <span class="mut">· ${esc(x.note)}</span>` : ''}</div>`).join('')}</div>` : ''}
  </section>`;
}

function openDocView(spec) {
  Portal.spec = spec;
  const v = document.body.appendChild(Object.assign(document.createElement('div'), { id: 'doc-view' }));
  v.innerHTML = `<div class="dv-bar"><button class="btn sm" data-portal="close">← Back</button><div class="acts"><button class="btn sm" data-portal="print">Print</button><button class="btn sm pri" data-portal="download">Download PDF</button></div></div>
    <div class="dv-scroll"><div class="dv-sizer"><div class="dv-pages"></div></div></div>`;
  v.onclick = portalClick;
  renderDoc($('.dv-pages', v), spec);
  fitDocView();
}
function fitDocView() {
  const pages = $('#doc-view .dv-pages'); if (!pages) return;
  const room = $('#doc-view .dv-scroll').clientWidth - 24, w = pages.offsetWidth || 794, k = Math.min(1, room / w);
  pages.style.transform = `scale(${k})`;
  const sizer = $('#doc-view .dv-sizer'); sizer.style.width = w * k + 'px'; sizer.style.height = pages.offsetHeight * k + 'px';
}

async function portalClick(e) {
  const a = e.target.closest('[data-portal]'); if (!a) return;
  const act = a.dataset.portal;
  if (act === 'reload') location.reload();
  else if (act === 'out') signOut();
  else if (act === 'pw') passwordModal();
  else if (act === 'doc') {
    const p = projectById(a.dataset.p);
    openDocView(a.dataset.kind === 'bill' ? buildBill(p, a.dataset.stage) : a.dataset.kind === 'invoice' ? buildInvoice(p) : a.dataset.kind === 'hosting' ? buildHostingSheet(p) : buildQuotation(p));
  }
  else if (act === 'close') $('#doc-view').remove();
  else if (act === 'print') printSpec(Portal.spec);
  else if (act === 'download') {
    a.disabled = true; a.textContent = 'Preparing…';
    try { const f = await specToPdfFile(Portal.spec); downloadBlob(f, f.name); }
    catch (x) { toast(x.message || 'Could not make the PDF', 'err'); }
    a.disabled = false; a.textContent = 'Download PDF';
  }
}
