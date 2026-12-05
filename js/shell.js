/* Four Fold — the app frame: icon rail, the file-browser side panel, icons,
   progress bars, donut charts and the document cards. */

const ICONS = {
  dash: '<rect x="3" y="3" width="7.5" height="9" rx="2"/><rect x="13.5" y="3" width="7.5" height="5.5" rx="2"/><rect x="13.5" y="11.5" width="7.5" height="9.5" rx="2"/><rect x="3" y="15" width="7.5" height="6" rx="2"/>',
  folder: '<path d="M3 7.5A2.5 2.5 0 0 1 5.5 5H9l2 2.5h7.5A2.5 2.5 0 0 1 21 10v7.5a2.5 2.5 0 0 1-2.5 2.5h-13A2.5 2.5 0 0 1 3 17.5z"/>',
  users: '<circle cx="9" cy="8.5" r="3.5"/><path d="M2.5 20c.6-3.4 3.2-5.5 6.5-5.5s5.9 2.1 6.5 5.5"/><path d="M16 5.2a3.5 3.5 0 0 1 0 6.6M18.5 14.8c1.6.8 2.7 2.6 3 5.2"/>',
  money: '<rect x="2.5" y="6" width="19" height="12" rx="2.5"/><circle cx="12" cy="12" r="2.6"/><path d="M6 9.5v5M18 9.5v5"/>',
  chat: '<path d="M4 6.5A2.5 2.5 0 0 1 6.5 4h11A2.5 2.5 0 0 1 20 6.5v8a2.5 2.5 0 0 1-2.5 2.5H10l-4.5 3.5V17A2.5 2.5 0 0 1 4 14.5z"/>',
  globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c2.5 2.6 3.8 5.6 3.8 9s-1.3 6.4-3.8 9c-2.5-2.6-3.8-5.6-3.8-9S9.5 5.6 12 3z"/>',
  tag: '<path d="M3 12.2V4.5A1.5 1.5 0 0 1 4.5 3h7.7l8.8 8.8a1.5 1.5 0 0 1 0 2.1l-7.1 7.1a1.5 1.5 0 0 1-2.1 0z"/><circle cx="8" cy="8" r="1.5"/>',
  sliders: '<path d="M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12"/><circle cx="16" cy="6" r="2"/><circle cx="10" cy="12" r="2"/><circle cx="18" cy="18" r="2"/>',
  sidebar: '<rect x="3" y="4" width="18" height="16" rx="3"/><path d="M9.5 4v16"/>',
  file: '<path d="M7.5 3H14l5 5v11.5a1.5 1.5 0 0 1-1.5 1.5h-10A1.5 1.5 0 0 1 6 19.5v-15A1.5 1.5 0 0 1 7.5 3z"/><path d="M14 3v5h5"/>',
  chev: '<path d="M9 6l6 6-6 6"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  search: '<circle cx="11" cy="11" r="6.5"/><path d="M20 20l-4.2-4.2"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7.5v5l3 2"/>',
  send: '<path d="M20.5 3.5 10 14M20.5 3.5l-6.5 17-4-6.5-6.5-4z"/>',
  menu: '<path d="M4 7h16M4 12h16M4 17h16"/>',
  check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
  edit: '<path d="M4 20h4L19 9a2.8 2.8 0 0 0-4-4L4 16z"/><path d="M13.5 6.5l4 4"/>',
  alert: '<path d="M12 4 2.5 20h19z"/><path d="M12 10v4.5M12 17.5v.01"/>',
  arrow: '<path d="M5 12h14M13 6l6 6-6 6"/>',
  grid: '<rect x="3.5" y="3.5" width="7" height="7" rx="1.8"/><rect x="13.5" y="3.5" width="7" height="7" rx="1.8"/><rect x="3.5" y="13.5" width="7" height="7" rx="1.8"/><rect x="13.5" y="13.5" width="7" height="7" rx="1.8"/>',
  list: '<path d="M9 6h11M9 12h11M9 18h11"/><circle cx="4.5" cy="6" r="1"/><circle cx="4.5" cy="12" r="1"/><circle cx="4.5" cy="18" r="1"/>',
  x: '<path d="M6 6l12 12M18 6 6 18"/>',
  share: '<circle cx="18" cy="5.5" r="2.5"/><circle cx="6" cy="12" r="2.5"/><circle cx="18" cy="18.5" r="2.5"/><path d="M8.2 10.8l7.6-4.1M8.2 13.2l7.6 4.1"/>',
  map: '<path d="M9 4 3.5 6v14L9 18l6 2 5.5-2V4L15 6z"/><path d="M9 4v14M15 6v14"/>',
  book: '<path d="M4 5.5A1.5 1.5 0 0 1 5.5 4H11v16H5.5A1.5 1.5 0 0 1 4 18.5z"/><path d="M20 5.5A1.5 1.5 0 0 0 18.5 4H13v16h5.5a1.5 1.5 0 0 0 1.5-1.5z"/>',
  tool: '<path d="M15 4.5a4.5 4.5 0 0 0-4.3 5.9L4 17.1V20h2.9l6.7-6.7A4.5 4.5 0 0 0 19.5 9l-2.7 2.7-2.6-.9-.9-2.6z"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4.5 20.5c.8-4 3.8-6.5 7.5-6.5s6.7 2.5 7.5 6.5"/>',
  cube: '<path d="M12 3 20 7.5v9L12 21l-8-4.5v-9z"/><path d="M4 7.5 12 12l8-4.5M12 12v9"/>',
  code: '<path d="M8.5 7 3.5 12l5 5M15.5 7l5 5-5 5"/>',
  copy: '<rect x="8" y="8" width="12" height="12" rx="2.5"/><path d="M16 8V5.5A1.5 1.5 0 0 0 14.5 4h-9A1.5 1.5 0 0 0 4 5.5v9A1.5 1.5 0 0 0 5.5 16H8"/>',
  mail: '<rect x="3" y="5" width="18" height="14" rx="2.5"/><path d="M3.5 7l8.5 6 8.5-6"/>'
};
const ico = (n, cls = '') => `<svg class="ic ${cls}" viewBox="0 0 24 24" aria-hidden="true">${ICONS[n] || ''}</svg>`;

/* the Four Fold mark: a triangle folded into four */
const FF_MARK = '<svg class="ff-svg" viewBox="0 0 311 381" aria-hidden="true"><path d="M155.5 0 0 277h155.5z" fill="#2b2b2b"/><path d="M155.5 0 311 277H155.5z" fill="#605f5b"/><path d="M0 277h155.5L78 381z" fill="#86867e"/><path d="M155.5 277H311l-78 104z" fill="#b8b6ad"/></svg>';

/* ---------- status groups (one place for colours and the side panel) ---------- */
const GROUPS = [
  { k: 'leads', label: 'Leads & quotes', s: ['Lead', 'Negotiating', 'Quoted', 'Dummy delivered'], c: 'blue' },
  { k: 'active', label: 'In progress', s: ['Advance paid', 'In progress', 'In review'], c: 'amber' },
  { k: 'delivered', label: 'Delivered', s: ['Delivered'], c: 'violet' },
  { k: 'done', label: 'Completed', s: ['Completed'], c: 'green' },
  { k: 'hold', label: 'On hold', s: ['On hold', 'Cancelled'], c: 'grey' }
];
const groupOf = st => GROUPS.find(g => g.s.includes(st)) || GROUPS[0];
const hasOverdue = p => p.status !== 'Cancelled' && isCommitted(p) && money(p).alloc.some(a => a.overdue);

function matchFilter(p) {
  const f = UI.filter;
  if (!f || f === 'All') return true;
  if (f === 'due') return hasOverdue(p);
  if (f.startsWith('g:')) return (GROUPS.find(g => g.k === f.slice(2)) || { s: [] }).s.includes(p.status);
  return p.status === f;
}
const filterLabel = f => f === 'due' ? 'Payment due' : f.startsWith('g:') ? (GROUPS.find(g => g.k === f.slice(2)) || {}).label || 'All' : f;

/* ---------- small visual pieces ---------- */
const pctOf = (a, b) => b > 0 ? Math.max(0, Math.min(100, Math.round(a / b * 100))) : 0;

function avatar(c, cls = '') {
  c = c || {};
  return c.logo ? `<img class="av ${cls}" src="${c.logo}" alt="">` : `<span class="av ${cls}">${esc(initials(c.company || c.name || '?'))}</span>`;
}

/* a row of thin ticks, filled up to pct — the "Extended 71%" bar */
function segBar(pct, n = 28, cls = '') {
  const on = Math.round(Math.max(0, Math.min(100, pct)) / 100 * n);
  let s = '';
  for (let i = 0; i < n; i++) s += i < on ? '<i class="on"></i>' : '<i></i>';
  return `<span class="segbar ${cls}" role="img" aria-label="${pct}%">${s}</span>`;
}

/* a smooth gradient bar with tick marks — the "Total project 67%" bar */
const tickBar = (pct, cls = '') => `<span class="tickbar ${cls}" role="img" aria-label="${pct}%"><i style="width:${Math.max(0, Math.min(100, pct))}%"></i></span>`;

/* two-part bar, e.g. overdue / due later */
const splitBar = parts => `<span class="splitbar">${parts.filter(x => x.v > 0).map(x => `<i class="${x.cls}" style="flex:${x.v}"></i>`).join('') || '<i class="empty" style="flex:1"></i>'}</span>`;

function donut(parts, top, sub) {
  const shown = parts.filter(x => x.v > 0);
  const total = shown.reduce((s, x) => s + x.v, 0);
  const R = 40, C = 2 * Math.PI * R, gap = shown.length > 1 ? 3 : 0;
  let off = 0;
  const arcs = shown.map(x => {
    const len = x.v / total * C;
    const a = `<circle r="${R}" cx="50" cy="50" class="${x.cls}" stroke-dasharray="${Math.max(0.5, len - gap).toFixed(2)} ${C.toFixed(2)}" stroke-dashoffset="${(-off).toFixed(2)}"/>`;
    off += len; return a;
  }).join('');
  return `<div class="donut"><svg viewBox="0 0 100 100" aria-hidden="true"><circle r="${R}" cx="50" cy="50" class="d-bg"/><g transform="rotate(-90 50 50)">${arcs}</g></svg>
    <div class="donut-c"><b>${top}</b><span>${sub}</span></div></div>`;
}
function legend(parts) {
  const total = parts.reduce((s, x) => s + Math.max(0, x.v), 0);
  return `<div class="legend">${parts.map(x => `<div><i class="${x.cls}"></i><span>${esc(x.label)}</span><b>${inr(x.v)}</b><em>${pctOf(x.v, total)}%</em></div>`).join('')}</div>`;
}

/* ---------- documents of a project, shown as files ---------- */
function projectDocs(p) {
  const m = money(p);
  const docs = [{ tab: 'quote', kind: 'quote', name: 'Quotation', meta: p.no }];
  p.stages.forEach((s, i) => docs.push({ tab: `bill:${s.id}`, kind: 'bill', name: `Bill ${i + 1}`, meta: s.label, a: m.alloc[i] }));
  docs.push({ tab: 'invoice', kind: 'invoice', name: 'Invoice', meta: p.invoiceNo || `${p.no}-INV` });
  const h = p.hosting || {};
  if (h.include || (h.domains || []).length || (h.plans || []).length) docs.push({ tab: 'hosting', kind: 'hosting', name: 'Hosting sheet', meta: 'Domains & hosting' });
  return docs;
}

/* amount, state line and how much of it is paid, for one document */
function docInfo(p, d) {
  const m = money(p);
  let amt = '', st = '', cls = '', pct = null;
  if (d.kind === 'quote') { amt = m.unpriced ? 'Fee open' : inr(m.total); st = fmtDate(p.date, 'short'); pct = m.unpriced ? null : pctOf(m.received, m.total); }
  if (d.kind === 'bill') { amt = inr(d.a.due); st = d.a.paid ? 'Paid' : d.a.overdue ? 'Overdue' : d.a.partial ? `${inr(d.a.got)} in` : d.a.dueDate ? `Due ${fmtDate(d.a.dueDate, 'short')}` : 'Not paid'; cls = d.a.paid ? 'paid' : d.a.overdue ? 'late' : ''; pct = pctOf(d.a.got, d.a.due); }
  if (d.kind === 'invoice') { amt = m.unpriced ? '—' : inr(m.total); st = m.total > 0 && m.balance <= 0 ? 'Paid in full' : `${inr(m.received)} received`; cls = 'dark'; pct = m.unpriced ? null : pctOf(m.received, m.total); }
  if (d.kind === 'hosting') { amt = `${(p.hosting.domains || []).length} domains`; st = `${(p.hosting.plans || []).length} plans`; }
  return { amt, st, cls, pct };
}

function docCard(p, d, on) {
  const { amt, st, cls } = docInfo(p, d);
  return `<button class="dcard k-${d.kind} ${cls} ${on ? 'on' : ''}" data-act="open-doc" data-pid="${p.id}" data-tab="${d.tab}" title="Open ${esc(d.name)}">
    <span class="dc-top">${ico('file')}<em>${esc(d.kind === 'bill' ? 'Bill' : d.kind === 'hosting' ? 'Sheet' : d.name)}</em></span>
    <b class="dc-n">${esc(d.name)}</b><span class="dc-meta">${esc(d.meta || '')}</span>
    <span class="dc-f"><b>${amt}</b><span>${esc(st)}</span></span></button>`;
}

/* a stack of document cards that fans out on hover */
function docFan(p) {
  const docs = projectDocs(p), n = docs.length, mid = (n - 1) / 2;
  return `<div class="fan" style="--n:${n}">${docs.map((d, i) => `<div class="fan-i" style="--i:${i};--r:${((i - mid) * 3.5).toFixed(1)}deg;z-index:${i + 1}">${docCard(p, d)}</div>`).join('')}</div>`;
}

/* ---------- the rail (main sections) ---------- */
const RAIL = [['dashboard', 'dash', 'Home'], ['projects', 'folder', 'Projects'], ['clients', 'users', 'Clients'], ['money', 'money', 'Money'], ['messages', 'chat', 'Messages']];
const RAIL2 = [['works', 'share', 'Share'], ['hosting', 'globe', 'Hosting'], ['services', 'tag', 'Rates'], ['profile', 'sliders', 'Settings']];

function renderRail() {
  const r = $('#rail'); if (!r) return;
  const a = ([k, i, l], cls = '') => `<a href="#/${k}" data-nav="${k}" class="${cls}" title="${l}">${ico(i)}<span>${l}</span></a>`;
  r.innerHTML = `<a class="rail-logo" href="#/dashboard" title="Four Fold">${FF_MARK}</a>
    <div class="rail-main">${RAIL.map(x => a(x)).join('')}</div>
    <div class="rail-end">${RAIL2.map(x => a(x, 'r2')).join('')}
      <button class="rail-pn" data-act="panel-toggle" title="Show or hide the side panel">${ico('sidebar')}<span class="d">Panel</span><span class="m">More</span></button></div>`;
}

/* ---------- the side panel: status groups and a client → project → document tree ---------- */
const TREE_KEY = 'studioDesk.tree', PANEL_KEY = 'studioDesk.panel';
const Tree = (() => { try { return new Set(JSON.parse(localStorage.getItem(TREE_KEY) || '[]')); } catch (e) { return new Set(); } })();
const saveTree = () => localStorage.setItem(TREE_KEY, JSON.stringify([...Tree].slice(-200)));
let panelQ = '';

function renderPanel() {
  const box = $('#panel-body'); if (!box || !S) return;
  const pr = S.profile;
  const curP = UI.view === 'project' ? projectById(UI.id) : null;
  const curC = UI.view === 'client' ? UI.id : curP ? curP.clientId : null;
  if (curC) Tree.add(curC);
  if (curP) Tree.add(curP.id);
  const ps = S.projects;
  const count = f => ps.filter(f).length;
  const due = count(hasOverdue);
  const timers = typeof timerRows === 'function' ? timerRows().filter(r => daysBetween(todayISO(), r.due) <= 3).length : 0;
  const nav = (href, icon, label, n, on, cls = '') => `<a class="pn-i ${on ? 'on' : ''} ${cls}" href="${href}">${ico(icon)}<span>${label}</span>${n ? `<em>${n}</em>` : ''}</a>`;
  const grp = (v, label, n, dot, cls = '') => `<button class="pn-i ${UI.view === 'projects' && UI.filter === v ? 'on' : ''} ${cls}" data-act="pgroup" data-v="${v}"><i class="dot c-${dot}"></i><span>${label}</span>${n ? `<em>${n}</em>` : ''}</button>`;

  const clients = [...S.clients].sort((a, b) => clientLabel(a).localeCompare(clientLabel(b)));
  const orphans = ps.filter(p => !S.clients.some(c => c.id === p.clientId));
  const projRow = p => {
    const open = Tree.has(p.id), docs = projectDocs(p), g = groupOf(p.status);
    const curTab = UI.tab === 'bill' ? `bill:${UI.billStage}` : UI.tab;
    return `<div class="tr-p ${open ? 'open' : ''}" data-q="${esc((p.title + ' ' + p.no).toLowerCase())}">
      <div class="tr-row ${curP && curP.id === p.id ? 'on' : ''}"><button class="tr-tg" data-act="tree" data-id="${p.id}" aria-label="Show documents">${ico('chev')}</button>
        <a href="#/project/${p.id}" title="${esc(p.title)}"><i class="dot c-${g.c}"></i><span>${esc(p.title || p.no)}</span></a><em>${docs.length}</em></div>
      <div class="tr-kids">${docs.map(d => `<button class="tr-row tr-doc ${curP && curP.id === p.id && (UI.etab === 'files' || UI.etab === 'quote') && curTab === d.tab ? 'on' : ''}" data-act="open-doc" data-pid="${p.id}" data-tab="${d.tab}">${ico('file')}<span>${esc(d.name)}</span>${d.a && d.a.paid ? ico('check', 'ok') : d.a && d.a.overdue ? '<i class="dot c-red"></i>' : ''}</button>`).join('')}</div></div>`;
  };
  const clientRow = (c, list) => {
    const open = Tree.has(c.id);
    return `<div class="tr-c ${open ? 'open' : ''}" data-q="${esc([clientLabel(c), c.name].join(' ').toLowerCase())}">
      <div class="tr-row ${curC === c.id && !curP ? 'on' : ''}"><button class="tr-tg" data-act="tree" data-id="${c.id}" aria-label="Show projects">${ico('chev')}</button>
        <a href="#/client/${c.id}">${ico('folder', 'fo')}<span>${esc(clientLabel(c) || 'Client')}</span></a><em>${list.length}</em></div>
      <div class="tr-kids">${list.map(projRow).join('') || '<div class="tr-none">No projects yet</div>'}</div></div>`;
  };

  box.innerHTML = `
    <div class="pn-head">
      <a class="pn-user" href="#/profile">${pr.logo ? `<img class="av" src="${pr.logo}" alt="">` : `<span class="av dark">${esc(initials(pr.studio || pr.name || 'FF'))}</span>`}
        <div><b>${esc(pr.studio || pr.name || 'Four Fold')}</b><small>${esc(pr.name && pr.studio ? pr.name : 'Studio')}</small></div></a>
      <button class="ib pn-x" data-act="panel-toggle" title="Hide panel">${ico('sidebar')}</button>
    </div>
    <div class="pn-tools">
      <label class="pn-search">${ico('search')}<input id="pn-q" placeholder="Search clients & projects" value="${esc(panelQ)}" autocomplete="off"></label>
      <button class="btn pri pn-new" data-act="new-project">${ico('plus')}New project</button>
    </div>
    <div class="pn-scroll">
      <div class="pn-sec">
        ${nav('#/dashboard', 'dash', 'Dashboard', 0, UI.view === 'dashboard')}
        ${nav('#/projects', 'folder', 'All projects', ps.length, UI.view === 'projects' && UI.filter === 'All')}
        ${nav('#/messages', 'clock', 'Follow-ups', timers, UI.view === 'messages', timers ? 'hot' : '')}
        ${nav('#/works', 'share', 'Share your skills', (S.works || []).length, UI.view === 'works')}
      </div>
      <div class="pn-sec"><div class="pn-h">Status</div>
        ${GROUPS.map(g => grp('g:' + g.k, g.label, count(p => g.s.includes(p.status)), g.c)).join('')}
        ${due ? grp('due', 'Payment due', due, 'red', 'hot') : ''}
      </div>
      <div class="pn-sec"><div class="pn-h">Clients<button class="ib" data-act="new-client" title="New client">${ico('plus')}</button></div>
        <div class="tree" id="pn-tree">${clients.map(c => clientRow(c, ps.filter(p => p.clientId === c.id))).join('')}
          ${orphans.length ? clientRow({ id: 'none', company: 'No client' }, orphans) : ''}
          ${!clients.length && !orphans.length ? '<div class="tr-none">Clients you add appear here as folders.</div>' : ''}</div>
      </div>
      <div class="pn-sec"><div class="pn-h">Library</div>
        ${nav('#/services', 'tag', 'Services & rates', 0, UI.view === 'services')}
        ${nav('#/hosting', 'globe', 'Domains & hosting', 0, UI.view === 'hosting')}
        ${nav('#/profile', 'sliders', 'Profile & settings', 0, UI.view === 'profile')}
      </div>
    </div>`;
  if (panelQ) filterPanel(panelQ);
}

function filterPanel(q) {
  panelQ = q; q = q.trim().toLowerCase();
  const tree = $('#pn-tree'); if (!tree) return;
  tree.classList.toggle('q', !!q);
  $$('.tr-c', tree).forEach(c => {
    const cm = !q || c.dataset.q.includes(q);
    let any = false;
    $$('.tr-p', c).forEach(p => { const pm = !q || cm || p.dataset.q.includes(q); p.hidden = !pm; any = any || pm; });
    c.hidden = !(cm || any);
  });
}

const isDrawer = () => window.innerWidth < 1180;
function closeDrawer() { document.body.classList.remove('pn-open'); }

function shellAction(act, a) {
  switch (act) {
    case 'tree': {
      const id = a.dataset.id, box = a.closest('.tr-p, .tr-c');
      Tree.has(id) ? Tree.delete(id) : Tree.add(id); saveTree();
      if (box) box.classList.toggle('open', Tree.has(id));
      return true;
    }
    case 'panel-toggle':
      if (isDrawer()) document.body.classList.toggle('pn-open');
      else { const off = document.body.classList.toggle('pn-off'); localStorage.setItem(PANEL_KEY, off ? 'off' : 'on'); setTimeout(fitPreview, 260); }
      return true;
    case 'panel-close': closeDrawer(); return true;
    case 'pgroup': UI.filter = a.dataset.v; closeDrawer(); if (UI.view !== 'projects') location.hash = '#/projects'; else rerenderView(); return true;
    case 'open-doc': {
      const pid = a.dataset.pid, t = a.dataset.tab;
      const tab = t.startsWith('bill:') ? { tab: 'bill', stage: t.slice(5) } : { tab: t, stage: null };
      closeDrawer();
      if (UI.view === 'project' && UI.id === pid) {
        UI.tab = tab.tab; UI.billStage = tab.stage;
        if (UI.etab !== 'quote') UI.etab = 'files';
        rerenderView();
      } else { UI.pending = { tab: tab.tab, stage: tab.stage, etab: 'files' }; location.hash = `#/project/${pid}`; }
      return true;
    }
    case 'fold': UI.fold[a.dataset.k] = !foldOpen(a.dataset.k); rerenderView(); return true;
    case 'mtab': UI.mtab = a.dataset.v; rerenderView(); return true;
    case 'pview': UI.pview = a.dataset.v; localStorage.setItem('studioDesk.pview', UI.pview); rerenderView(); return true;
  }
  return false;
}

/* collapsible cards: closed ones show just their title */
const FOLD_CLOSED = ['deliverables', 'hosting', 'doctext', 'templates'];
const foldOpen = k => (k in UI.fold ? UI.fold[k] : !FOLD_CLOSED.includes(k));
function fold(k, html, summary = '') {
  const open = foldOpen(k);
  const h = html.replace('<h3>', `<h3 class="fold-t" data-act="fold" data-k="${k}">${ico('chev', 'fold-c')}`);
  if (open) return h.replace('class="card"', 'class="card fold open"');
  const title = (html.match(/<h3>(.*?)<\/h3>/) || [])[1] || '';
  return `<section class="card fold"><div class="card-h"><h3 class="fold-t" data-act="fold" data-k="${k}">${ico('chev', 'fold-c')}${title}</h3>${summary ? `<span class="mut sm">${summary}</span>` : ''}</div></section>`;
}

/* ---------- folio items: documents and the project's links as 3D folders ---------- */
const FOLIO_LINKS = { 'Live site': 'site', 'Dummy / preview': 'site', 'Editor panel': 'editor', 'Other': 'site' };
const linkHref = u => /^https?:\/\//i.test(u) ? u : 'https://' + u;
const linkHost = u => String(u || '').replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, '');
function folioLinkItems(p) {
  return (p.links || []).filter(l => l.url && FOLIO_LINKS[l.kind]).map(l => ({
    kind: FOLIO_LINKS[l.kind], url: linkHref(l.url), label: l.kind === 'Dummy / preview' ? 'Preview' : l.kind, title: l.kind === 'Dummy / preview' ? 'Preview site' : l.kind,
    meta: linkHost(l.url), sub: l.note || linkHost(l.url), stat: l.kind === 'Editor panel' ? 'Edit' : 'Live', frame: linkHref(l.url) }));
}
function folioDocItem(p, d, extra = {}) {
  const i = docInfo(p, d);
  return { kind: 'doc', tab: d.tab, docKind: d.kind, label: d.name, title: d.name, meta: d.meta || '', sub: i.st, stat: i.amt, pct: i.pct,
    paperTitle: (d.kind === 'bill' ? 'Bill' : d.kind === 'hosting' ? 'Hosting' : d.name).toUpperCase(), paperAmt: i.amt, ...extra };
}
/* the green detail panel for a document; acts = buttons html */
function folioDocDetail(p, it, acts) {
  const line = it.pct != null ? `<div class="fd-line"><i style="width:${it.pct}%"></i></div><div class="fd-cap"><span>${it.pct}% paid</span><span>${esc(it.stat)}</span></div>` : `<div class="fd-cap" style="margin-top:14px"><span>${esc(it.meta)}</span><span>${esc(it.stat)}</span></div>`;
  return `<div class="fd-top"><div><h4>${esc(it.title)}</h4><p>${esc(p.title)}${it.meta ? ' · ' + esc(it.meta) : ''}</p></div><span class="fd-pill">${esc(it.sub)}</span></div>
    ${line}
    <div class="fd-row"><span class="fd-i">${Folio.icon('doc')}</span><div><b>${esc(clientLabel(clientOf(p)) || p.title)} — ${esc(it.title)}.pdf</b><small>${esc(p.no)} · ${esc(fmtDate(p.date, 'short'))}</small></div></div>
    <div class="fd-acts">${acts}</div>`;
}
function folioSiteDetail(it, acts = '') {
  return `<div class="fd-top"><div><h4>${esc(it.title)}</h4><p>${esc(it.meta)}</p></div><span class="fd-pill">${it.kind === 'editor' ? 'Content editor' : 'Live'}</span></div>
    <div class="fd-view"><span class="fo-shot fr" data-frame="${esc(it.url)}"><i class="fo-url">${esc(it.meta)}</i></span></div>
    <div class="fd-acts"><a class="fd-btn solid" href="${esc(it.url)}" target="_blank" rel="noopener">Open ${it.kind === 'editor' ? 'editor' : 'site'} ↗</a>${acts}</div>`;
}

/* the project Files tab */
function mountProjectFolio(p) {
  const el = $('#pj-folio'); if (!el || !window.Folio) return;
  const docs = projectDocs(p).map(d => folioDocItem(p, d)), links = folioLinkItems(p), items = [...links, ...docs];
  const curTab = UI.tab === 'bill' ? `bill:${UI.billStage}` : UI.tab;
  const prev = Folio.state('pj-' + p.id), di = items.findIndex(it => it.tab === curTab);
  const start = prev != null && items[prev] && !items[prev].tab ? prev : di >= 0 ? di : 0;   // a site you had open stays open
  Folio.mount(el, items, {
    key: 'pj-' + p.id, start, label: 'Project files',
    detail: it => it.kind === 'doc'
      ? folioDocDetail(p, it, `<button class="fd-btn solid" data-act="print">Save PDF</button><button class="fd-btn" data-act="msg-from-tab">Send</button><button class="fd-btn" data-act="fo-preview">Show preview</button>`)
      : folioSiteDetail(it, `<button class="fd-btn" data-act="copy-url" data-url="${esc(it.url)}">Copy link</button>`),
    onChange: it => { if (it.tab) openDocTab(it.tab, true); },
    onOpen: it => { if (it.url) window.open(it.url, '_blank', 'noopener'); else openDocTab(it.tab); }
  });
}

/* the client page: each project's files as a compact folder row */
function mountClientFolios() {
  if (!window.Folio) return;
  $$('[data-cpf]').forEach(el => {
    const p = projectById(el.dataset.cpf); if (!p) return;
    Folio.mount(el, [...folioLinkItems(p), ...projectDocs(p).map(d => folioDocItem(p, d))], {
      key: 'cp-' + p.id, label: p.title,
      onOpen: it => {
        if (it.url) return window.open(it.url, '_blank', 'noopener');
        if (it.tab.startsWith('bill:')) { UI.tab = 'bill'; UI.billStage = it.tab.slice(5); } else { UI.tab = it.tab; UI.billStage = null; }
        UI.etab = 'files'; location.hash = '#/project/' + p.id;
      }
    });
  });
}

function initShell() {
  renderRail();
  if (localStorage.getItem(PANEL_KEY) === 'off') document.body.classList.add('pn-off');
  UI.fold = UI.fold || {};
  UI.pview = localStorage.getItem('studioDesk.pview') || 'cards';
  document.addEventListener('input', e => { if (e.target.id === 'pn-q') filterPanel(e.target.value); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape') closeDrawer(); });
  window.addEventListener('resize', () => { if (!isDrawer()) closeDrawer(); });
}
