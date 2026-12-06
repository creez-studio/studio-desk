/* Studio Desk — screens, forms and actions. */

const UI = { view: 'dashboard', id: null, etab: 'overview', fold: {}, mtab: 'timers', pview: 'cards', year: null, tab: 'quote', billStage: null, filter: 'All', q: '', draft: null, rcPrices: false, assignClientTo: null };
let S;

/* ---------- form control helpers ---------- */
function inp(root, k, v, o = {}) {
  const type = o.num ? 'number' : (o.type || 'text');
  return `<input type="${type}" class="${o.cls || ''}" data-root="${root}" data-k="${k}" value="${esc(v ?? '')}"${o.num ? ' data-num step="any"' : ''}${o.price ? ' data-price' : ''}${o.ph ? ` placeholder="${esc(o.ph)}"` : ''}${o.rr ? ' data-rr' : ''}${o.rrc ? ' data-rrc' : ''}${o.min != null ? ` min="${o.min}"` : ''}>`;
}
function sel(root, k, v, options, o = {}) {
  return `<select class="${o.cls || ''}" data-root="${root}" data-k="${k}"${o.rr ? ' data-rr' : ''}>${options.map(op => {
    const [val, lab] = Array.isArray(op) ? op : [op, op];
    return `<option value="${esc(val)}"${String(val) === String(v ?? '') ? ' selected' : ''}>${esc(lab)}</option>`;
  }).join('')}</select>`;
}
function chk(root, k, v, labelText, o = {}) {
  return `<label class="chk ${o.cls || ''}"><input type="checkbox" data-root="${root}" data-k="${k}"${v ? ' checked' : ''}${o.rr ? ' data-rr' : ''}${o.single ? ` data-single="${o.single}"` : ''}><span>${labelText || ''}</span></label>`;
}
function ta(root, k, v, o = {}) {
  const val = Array.isArray(v) ? v.join('\n') : (v ?? '');
  return `<textarea data-root="${root}" data-k="${k}" rows="${o.rows || 3}"${o.lines ? ' data-lines' : ''}${o.ph ? ` placeholder="${esc(o.ph)}"` : ''}>${esc(val)}</textarea>`;
}
const fld = (lab, ctrl, cls = '') => `<label class="fld ${cls}"><span>${lab}</span>${ctrl}</label>`;
const btn = (txt, act, attrs = '', cls = '') => `<button class="btn ${cls}" data-act="${act}" ${attrs}>${txt}</button>`;
const rowBtns = (root, path, i, len) => `<div class="row-btns">
  <button class="ib" title="Move up" data-act="row-move" data-root="${root}" data-path="${path}" data-i="${i}" data-dir="-1"${i === 0 ? ' disabled' : ''}>↑</button>
  <button class="ib" title="Move down" data-act="row-move" data-root="${root}" data-path="${path}" data-i="${i}" data-dir="1"${i === len - 1 ? ' disabled' : ''}>↓</button>
  <button class="ib del" title="Remove" data-act="row-del" data-root="${root}" data-path="${path}" data-i="${i}">×</button></div>`;

const statusPill = s => `<span class="spill s-${String(s || '').toLowerCase().replace(/\s+/g, '-')}">${esc(s || '')}</span>`;
const cur = () => projectById(UI.id);

function getRoot(name) {
  switch (name) {
    case 'p': return cur();
    default: if (name && name.startsWith('P:')) return projectById(name.slice(2)); if (name && name.startsWith('W:')) return workById(name.slice(2)); return null;
    case 'prof': return S.profile;
    case 'cat': return S.catalog;
    case 'lib': return S.hostingLibrary;
    case 'tpl': return S.templates;
    case 'draft': return UI.draft;
  }
}

/* ---------- routing ---------- */
function route() {
  const h = location.hash.replace(/^#\/?/, '') || 'dashboard';
  const [view, id] = h.split('/');
  if (view === 'remind') { history.replaceState(null, '', '#/messages'); route(); if (id) openReminder(id); return; }
  if (view !== UI.view || (id || null) !== UI.id) { UI.tab = 'quote'; UI.billStage = null; UI.etab = 'overview'; }
  if (UI.pending) {
    UI.tab = UI.pending.tab || 'quote'; UI.billStage = UI.pending.stage || null;
    UI.etab = UI.pending.etab || 'quote';
    UI.pending = null;
  }
  UI.view = view; UI.id = id || null;
  render();
  $('#main').scrollTop = 0;
}

function render() {
  const navKey = { project: 'projects', client: 'clients' }[UI.view] || UI.view;
  $$('[data-nav]').forEach(a => a.classList.toggle('on', a.dataset.nav === navKey));
  const views = { dashboard: vDashboard, projects: vProjects, money: vMoney, project: vProject, clients: vClients, client: vClient, hosting: vHosting, services: vServices, profile: vProfile, messages: vMessages, works: vWorks };
  const fn = views[UI.view] || vDashboard;
  $('#main').innerHTML = fn();
  $('#main').dataset.view = UI.view;
  renderPanel();
  if (UI.view === 'project' || UI.view === 'services') renderPreview();
  if (UI.view === 'project' && UI.etab === 'files') mountProjectFolio(cur());
  if (UI.view === 'works') updateShowLink();
  if (UI.view === 'client') mountClientFolios();
  // on narrow screens, slide the current status step and the open tab into view
  [['.flow-steps', '.fs.cur'], ['.ptabs', 'button.on']].forEach(([box, cur]) => {
    const b = $(box), c = b && b.querySelector(cur);
    if (!c || b.scrollWidth <= b.clientWidth) return;
    const br = b.getBoundingClientRect(), cr = c.getBoundingClientRect();
    b.scrollLeft += (cr.left - br.left) - (br.width - cr.width) / 2;
  });
}

function rerenderView() {
  const m = $('#main'), top = m.scrollTop;
  const ed = $('.editor'), edTop = ed ? ed.scrollTop : 0;
  render();
  m.scrollTop = top;
  const ed2 = $('.editor'); if (ed2) ed2.scrollTop = edTop;
}

function emptyState(t, s, action = '') { return `<div class="empty"><b>${t}</b><p class="mut">${s}</p>${action}</div>`; }

function projectTable(list) {
  return `<div class="tbl-wrap"><table class="list">
    <thead><tr><th>Project</th><th class="hide-sm">No.</th><th class="r">Total</th><th class="r">Received</th><th>Status</th></tr></thead>
    <tbody>${list.map(p => { const m = money(p); const c = clientOf(p); return `<tr data-href="#/project/${p.id}">
      <td><div class="cell-t">${esc(clientLabel(c))}</div><div class="mut sm">${esc(p.title)}</div></td>
      <td class="mono sm hide-sm">${esc(p.no)}</td>
      <td class="r">${inr(m.total)}${m.hasTbd ? '<span class="acc">+</span>' : ''}</td>
      <td class="r">${m.received ? inr(m.received) : '<span class="mut">—</span>'}</td>
      <td>${statusPill(p.status)}</td></tr>`; }).join('')}</tbody></table></div>`;
}

/* ---------- CLIENTS (folders) ---------- */
function clientNumbers(c) {
  const ps = S.projects.filter(p => p.clientId === c.id && p.status !== 'Cancelled');
  const ms = ps.map(money);
  const total = ms.reduce((a, m) => a + m.total, 0), received = ms.reduce((a, m) => a + m.received, 0);
  return { ps, total, received, pending: Math.max(0, total - received), due: ps.some(hasOverdue) };
}

function vClients() {
  return `
  <div class="page-h"><div><p class="eyebrow">${S.clients.length} client${S.clients.length === 1 ? '' : 's'}</p><h1>Clients</h1></div>
    <div class="acts">${btn(ico('plus') + 'New client', 'new-client', '', 'pri')}</div></div>
  ${secClientIntake()}
  <div class="fgrid">${S.clients.map(c => {
    const n = clientNumbers(c), pct = pctOf(n.received, n.total);
    return `<div class="folder ${n.due ? 'hot' : ''}" data-href="#/client/${c.id}">
      <div class="fo-top">${avatar(c)}<button class="ib" data-act="edit-client" data-id="${c.id}" title="Edit client">${ico('edit')}</button></div>
      <div class="fo-name"><b>${esc(c.company || c.name)}</b><span>${esc([c.company ? c.name : '', c.tagline].filter(Boolean).join(' · ') || 'Client')}</span></div>
      <div class="fo-stats"><div><em>${n.ps.length}</em><span>project${n.ps.length === 1 ? '' : 's'}</span></div><div><em>${inr(n.total)}</em><span>total work</span></div></div>
      <div class="fo-prog">${segBar(pct, 24, 'sm')}<span>${pct}%</span></div>
    </div>`; }).join('')}
    <button class="folder new" data-act="new-client">${ico('plus')}<span>New client</span></button>
  </div>`;
}

function vClient() {
  const c = S.clients.find(x => x.id === UI.id);
  if (!c) return `<section class="card">${emptyState('Client not found', 'It may have been deleted.', '<a class="btn" href="#/clients">Back to clients</a>')}</section>`;
  const n = clientNumbers(c), all = S.projects.filter(p => p.clientId === c.id).sort((a, b) => (b.updated || '').localeCompare(a.updated || ''));
  const real = v => v && !/^(no|none|nil|nill|na|n\/a|-|nothing)$/i.test(String(v).trim());
  const contact = [c.email && `<a href="mailto:${esc(c.email)}">${esc(c.email)}</a>`, c.phone && `<a href="tel:${esc(c.phone)}">${esc(c.phone)}</a>`, c.phone2 && esc(c.phone2),
    real(c.instagram) && `<a href="${esc(/^https?:/.test(c.instagram) ? c.instagram : 'https://' + c.instagram.replace(/^@/, 'instagram.com/'))}" target="_blank" rel="noopener">Instagram ↗</a>`,
    real(c.linkedin) && `<a href="${esc(/^https?:/.test(c.linkedin) ? c.linkedin : 'https://' + c.linkedin.replace(/^@/, 'linkedin.com/in/'))}" target="_blank" rel="noopener">LinkedIn ↗</a>`,
    real(c.website) && `<a href="${esc(/^https?:/.test(c.website) ? c.website : 'https://' + c.website)}" target="_blank" rel="noopener">${esc(c.website.replace(/^https?:\/\//, ''))} ↗</a>`].filter(Boolean);
  const today = todayISO(), dates = [];
  all.forEach(p => {
    const m = money(p), t = p.title || p.no;
    if (p.startDate) dates.push({ d: p.startDate, what: 'Work started', p: t, pid: p.id, st: '<span class="spill s-completed">Done</span>' });
    p.stages.forEach((s, i) => { if (s.dueDate) dates.push({ d: s.dueDate, what: `${s.label} · ${inr(m.alloc[i].due)}`, p: t, pid: p.id, st: stagePill(m.alloc[i]) }); });
    if (p.targetDate) dates.push({ d: p.targetDate, what: 'Delivery target', p: t, pid: p.id, st: p.deliveredDate ? '<span class="spill s-completed">Delivered</span>' : p.targetDate < today ? '<span class="spill s-late">Late</span>' : `<span class="spill">In ${daysBetween(today, p.targetDate)}d</span>` });
  });
  dates.sort((a, b) => a.d.localeCompare(b.d));
  return `
  <nav class="crumbs"><a href="#/clients">Clients</a>/<span>${esc(clientLabel(c))}</span></nav>
  <section class="card cl-head">
    ${avatar(c, 'xl')}
    <div class="grow"><h1>${esc(c.company || c.name)}</h1><p class="mut">${esc([c.company ? c.name : '', c.tagline].filter(Boolean).join(' · '))}</p>
      ${contact.length ? `<div class="cl-contacts">${contact.join('')}</div>` : ''}</div>
    <div class="acts">${btn(ico('edit') + 'Edit details', 'edit-client', `data-id="${c.id}"`)}${btn(ico('plus') + 'New project', 'new-project', `data-client="${c.id}"`, 'pri')}</div>
  </section>
  <div class="kpi-row">
    <div class="kpi"><div class="kpi-h"><span>Projects</span>${ico('folder')}</div><b class="kpi-v">${n.ps.length}</b><p class="kpi-f">${n.ps.filter(p => groupOf(p.status).k === 'active').length} in progress</p></div>
    <div class="kpi"><div class="kpi-h"><span>Total work</span>${ico('file')}</div><b class="kpi-v">${inr(n.total)}</b><p class="kpi-f">across all quotations</p></div>
    <div class="kpi"><div class="kpi-h"><span>Collected</span>${ico('money')}</div><b class="kpi-v">${inr(n.received)}</b><div class="kpi-bar">${tickBar(pctOf(n.received, n.total))}<em>${pctOf(n.received, n.total)}%</em></div></div>
    <div class="kpi dark"><div class="kpi-h"><span>Still to come</span>${ico('clock')}</div><b class="kpi-v">${inr(n.pending)}</b><p class="kpi-f">${n.due ? '<span class="tagc">Payment overdue</span>' : 'Nothing overdue'}</p></div>
  </div>
  <section class="card"><div class="card-h"><h3>Projects &amp; documents</h3><span class="mut sm">Swipe the folders · click the open one to view it</span></div>
    ${all.length ? all.map(p => { const w = workPct(p), m = money(p); return `<div class="cp-row">
      <a class="cp-info" href="#/project/${p.id}"><b>${esc(p.title || p.no)}</b><span class="sm mut">${esc(p.no)} · ${statusPill(p.status)}</span>
        <span class="prow-m"><span class="mut">Work</span>${segBar(w, 22, 'xs')}<b>${w}%</b></span>
        <span class="prow-m"><span class="mut">Paid</span><span class="bar"><i style="width:${pctOf(m.received, m.total)}%"></i></span><b>${pctOf(m.received, m.total)}%</b></span></a>
      <div class="fo-dark cp-folio" data-cpf="${p.id}"></div></div>`; }).join('')
    : emptyState('No projects yet', 'Start the first one for this client.', btn('+ New project', 'new-project', `data-client="${c.id}"`, 'pri'))}
  </section>
  <div class="cols">
    <section class="card flush"><div class="card-h pad"><h3>Key dates</h3></div>
      ${dates.length ? `<div class="tbl-wrap"><table class="list"><thead><tr><th>Date</th><th>What</th><th class="hide-sm">Project</th><th>State</th></tr></thead><tbody>
      ${dates.map(r => `<tr data-href="#/project/${r.pid}"><td class="sm">${esc(fmtDate(r.d, 'short'))}</td><td>${esc(r.what)}</td><td class="sm mut hide-sm">${esc(r.p)}</td><td>${r.st}</td></tr>`).join('')}</tbody></table></div>`
      : '<p class="mut sm pad">Start, payment and delivery dates appear here.</p>'}
    </section>
    <section class="card"><div class="card-h"><h3>Notes</h3><span class="mut sm">Private · never printed</span></div>
      ${c.notes ? `<p style="white-space:pre-wrap;margin:0">${esc(c.notes)}</p>` : '<p class="mut sm">No notes yet.</p>'}
      ${c.address || c.gstin ? `<div class="sub-h">Billing</div><p class="sm" style="white-space:pre-wrap;margin:0">${esc([c.address, c.gstin && 'GSTIN ' + c.gstin].filter(Boolean).join('\n'))}</p>` : ''}
    </section>
  </div>`;
}

/* ---------- PROJECT ---------- */
const PTABS = [['overview', 'Overview'], ['quote', 'Quote & price'], ['pay', 'Payments'], ['activity', 'Activity'], ['files', 'Documents']];

function vProject() {
  const p = cur();
  if (!p) return `<section class="card">${emptyState('Project not found', 'It may have been deleted.', '<a class="btn" href="#/projects">Back to projects</a>')}</section>`;
  if (!PTABS.some(t => t[0] === UI.etab)) UI.etab = 'overview';
  const c = clientOf(p), m = money(p), work = workPct(p), paid = pctOf(m.received, m.total);
  const split = UI.etab === 'quote' || UI.etab === 'files';
  const late = hasOverdue(p);
  const counts = { pay: late ? '!' : '', activity: (p.messages || []).filter(x => msgState(p, x) === 'Waiting').length || '', files: projectDocs(p).length };
  const body = {
    overview: () => `<div class="cols"><div>${secOverview(p, m)}${secLinks(p)}
        <section class="card"><div class="card-h"><h3>Private notes</h3><span class="mut sm">Never printed</span></div>${ta('p', 'privateNotes', p.privateNotes, { rows: 4, ph: 'What was agreed on calls, things to remember…' })}</section></div>
      <div>${secMoneyMini(p, m)}${secClientCard(p, c)}${secStatusLink(p)}${secFolder(p)}
        <section class="card danger"><div class="card-h"><h3>Project</h3></div><div class="acts">${btn('Duplicate', 'dup-project', '', 'sm')}${btn('Delete project', 'del-project', '', 'sm warn')}</div></section></div></div>`,
    quote: () => `${secClient(p, c)}${secScope(p)}${secPricing(p)}${secStages(p)}${fold('deliverables', secDeliverables(p), `${p.deliverables.length} items`)}${fold('hosting', secHosting(p), p.hosting.include ? 'On the quotation' : 'Not included')}${fold('doctext', secDocText(p), 'Notes, terms, invoice number')}`,
    pay: () => `${secPayments(p, m)}${secChanges(p)}`,
    activity: () => `<div class="cols"><div>${secMessages(p)}</div><div>${secUpdates(p)}${secReviews(p)}</div></div>`,
    files: () => docsGallery(p)
  }[UI.etab]();
  return `
  <div class="pj">
    <header class="pj-head">
      <nav class="crumbs"><a href="#/projects">Projects</a>/${p.clientId ? `<a href="#/client/${p.clientId}">${esc(clientLabel(c))}</a>/` : ''}<span>${esc(p.no)}</span></nav>
      <div class="pj-row">
        ${avatar(c)}
        <div class="pj-tt">${inp('p', 'title', p.title, { cls: 'pj-title', ph: 'Project name' })}
          <div class="pj-sub">${sel('p', 'status', p.status, PROJECT_STATUSES, { rr: true, cls: 'pill-sel' })}${p.clientId ? `<a href="#/client/${p.clientId}">${esc(clientLabel(c))}</a>` : '<span>No client yet</span>'}${late ? '<span class="spill s-late">Payment overdue</span>' : ''}</div></div>
        <div class="pj-prog">
          <div><span>Work</span>${segBar(work, 22, 'sm')}<b>${work}%</b></div>
          <div><span>Paid</span>${segBar(paid, 22, 'sm ok')}<b>${m.unpriced ? '—' : paid + '%'}</b></div>
        </div>
        <div class="acts">${split ? '' : btn(ico('send') + 'Send message', 'msg-open', `data-pid="${p.id}"`)}</div>
      </div>
      <nav class="ptabs">${PTABS.map(([k, l]) => `<button class="${UI.etab === k ? 'on' : ''}" data-act="etab" data-v="${k}">${l}${counts[k] ? `<em class="${counts[k] === '!' ? 'hot' : ''}">${counts[k]}</em>` : ''}</button>`).join('')}</nav>
    </header>
    <div class="pj-body ${split ? 'split' : 'full'}">
      <div class="editor">${body}</div>
      ${split ? previewPane(p) : ''}
    </div>
  </div>`;
}

function secMoneyMini(p, m) {
  const nd = nextDue(p, m);
  const pend = isCommitted(p) ? Math.max(0, m.balance) : 0, open = isCommitted(p) ? 0 : Math.max(0, m.balance);
  return `<section class="card"><div class="card-h"><h3>Money</h3>${btn(ico('plus') + 'Record payment', 'pay-add', '', 'sm')}</div>
    ${m.unpriced ? '<p class="mut sm">The fee is not fixed yet. Set prices under <a href="#" data-act="etab" data-v="quote">Quote &amp; price</a>.</p>' : `<div class="mini-money">
      ${donut([{ v: m.received, cls: 'd-ink' }, { v: pend, cls: m.overdue ? 'd-red' : 'd-hl' }, { v: open, cls: 'd-grey' }], pctOf(m.received, m.total) + '%', 'paid')}
      <div class="mm-rows">
        <div><span>Project total</span><b>${inr(m.total)}${m.hasTbd ? '<span class="acc">+</span>' : ''}</b></div>
        <div><span>Received</span><b class="ok" data-calc="received">${inr(m.received)}</b></div>
        <div><span>${isCommitted(p) ? 'Pending' : 'Not started'}</span><b class="${m.overdue ? 'acc' : ''}" data-calc="balance">${inr(m.balance)}</b></div>
      </div></div>
    <div class="mm-next">${nd ? `<span>Next: <b>${esc(nd.s.label)}</b> · ${inr(nd.a.left)}</span>${stagePill(nd.a)}` : '<span class="ok"><b>All paid</b></span>'}</div>`}
  </section>`;
}

function secClientCard(p, c) {
  if (!p.clientId) return `<section class="card"><div class="card-h"><h3>Client</h3></div><p class="mut sm">No client chosen.</p>${btn('Choose client', 'etab', 'data-v="quote"', 'sm')}</section>`;
  return `<section class="card"><div class="card-h"><h3>Client</h3><div class="acts">${btn('Edit', 'edit-client', `data-id="${p.clientId}"`, 'sm ghost')}<a class="btn sm ghost" href="#/client/${p.clientId}">Open ${ico('arrow')}</a></div></div>
    <div class="cl-mini">${avatar(c)}<div>${[`<b>${esc(c.company || c.name)}</b>`, c.company && c.name ? esc(c.name) : '', esc(c.email || ''), esc([c.phone, c.phone2].filter(Boolean).join(' · '))].filter(Boolean).join('<br>')}</div></div></section>`;
}

function docsGallery(p) {
  const nd = projectDocs(p).length, nl = folioLinkItems(p).length;
  return `<section class="fo-dark fo-wrap"><div class="fo-head"><div><h3>Files</h3><span>Swipe, drag or use ← → · the open file shows in the preview</span></div>
      <div class="fo-pills"><span>${ico('file')}Documents (${nd})</span><span>${ico('globe')}Sites (${nl})</span>${nl ? '' : '<a href="#" data-act="etab" data-v="overview">+ Add live site / editor links</a>'}</div></div>
    <div id="pj-folio"></div></section>
    <p class="mut sm" style="margin:14px 2px 0">Use <b>Send</b> or <b>Save PDF</b> above the preview. In the print dialog choose <b>Save as PDF</b>, paper <b>A4</b>, margins <b>None</b>, and turn on <b>Background graphics</b>.</p></section>`;
}

/* show one document in the preview; quiet = chosen in the folio, so don't jump the page */
function openDocTab(t, quiet) {
  if (t.startsWith('bill:')) { UI.tab = 'bill'; UI.billStage = t.slice(5); } else { UI.tab = t; UI.billStage = null; }
  if (!$('#pv-pages')) { UI.etab = 'files'; rerenderView(); return; }
  $$('.preview .tab').forEach(b => b.classList.toggle('on', b.dataset.tab === t));
  $$('.dcard').forEach(b => b.classList.toggle('on', b.dataset.tab === t));
  if (!quiet && $('#pj-folio')) mountProjectFolio(cur());
  renderPanel();
  renderPreview();
  if (!quiet && window.innerWidth < 1100) $('.preview')?.scrollIntoView({ behavior: 'smooth' });
}

function previewPane(p) {
  const tabs = [['quote', 'Quotation'], ...p.stages.map((s, i) => [`bill:${s.id}`, `Bill ${i + 1}${money(p).alloc[i]?.paid ? ' ✓' : ''}`]), ['invoice', 'Invoice'], ['hosting', 'Hosting sheet']];
  const curTab = UI.tab === 'bill' ? `bill:${UI.billStage}` : UI.tab;
  return `<aside class="preview">
    <div class="pv-bar">
      <div class="tabs">${tabs.map(([k, l]) => `<button class="tab ${k === curTab ? 'on' : ''}" data-act="tab" data-tab="${k}">${esc(l)}</button>`).join('')}</div>
      <div class="acts"><button class="btn" data-act="msg-from-tab">Send</button><button class="btn pri" data-act="print">Save PDF</button></div>
    </div>
    <div class="pv-scroll" id="pv-scroll"><div class="pv-sizer" id="pv-sizer"><div class="pv-pages" id="pv-pages"></div></div></div>
  </aside>`;
}

function secClient(p, c) {
  return `<section class="card"><div class="card-h"><h3>Client &amp; quotation</h3>
      <div class="acts">${p.clientId ? btn('Edit client', 'edit-client', `data-id="${p.clientId}"`, 'sm') : ''}${btn('+ New client', 'new-client', 'data-assign="1"', 'sm')}</div></div>
    <div class="pj-meta">${fld('Quotation no.', inp('p', 'no', p.no))}${fld('Date', inp('p', 'date', p.date, { type: 'date' }))}${fld('Valid (days)', inp('p', 'validDays', p.validDays, { num: true }))}</div>
    ${fld('Client', sel('p', 'clientId', p.clientId, [['', '— choose client —'], ...S.clients.map(x => [x.id, `${clientLabel(x)}${x.name && x.company ? ' — ' + x.name : ''}`])], { rr: true }))}
    ${p.clientId ? `<div class="client-mini">${c.logo ? `<img class="av" src="${c.logo}" alt="">` : `<div class="av">${esc(initials(c.company || c.name))}</div>`}
      <div class="sm">${[c.name, [c.company, c.tagline].filter(Boolean).join(' · '), c.email, [c.phone, c.phone2].filter(Boolean).join(' · '), c.instagram].filter(Boolean).map(esc).join('<br>')}</div></div>` : ''}
    ${window.SD_API ? chk('p', 'shared', p.shared !== false, 'Show this project in the client’s own login') : ''}
  </section>`;
}

function secScope(p) {
  const has = ref => p.items.some(it => it.ref === ref);
  const cat = S.catalog;
  return `<section class="card"><div class="card-h"><h3>Scope of work</h3><span class="mut sm">Tick to add or remove · edit any line below</span></div>
    <div class="sub-h">Packages</div>
    <div class="pk-pick">${cat.packages.map(pk => `<button class="pk ${has(pk.id) ? 'on' : ''}" data-act="toggle-ref" data-kind="package" data-ref="${pk.id}">
      <span class="pk-n">${esc(pk.name)}</span><span class="pk-t">${esc(pk.tagline)}</span><span class="pk-p">${inr(pk.price)}</span></button>`).join('')}</div>
    <div class="sub-h">Additional work</div>
    <div class="chips">${cat.addons.map(a => `<button class="chip ${has(a.id) ? 'on' : ''}" data-act="toggle-ref" data-kind="addon" data-ref="${a.id}">${esc(a.name)} <span class="mut">${a.mode === 'included' ? 'incl.' : a.mode === 'tbd' ? 'quote' : inr(a.price)}</span></button>`).join('')}</div>
    <div class="items">${p.items.map((it, i) => itemRow(p, it, i)).join('') || '<p class="mut">No items yet — pick a package or add custom work.</p>'}</div>
    <div class="acts">${btn('+ Custom work item', 'item-add-custom', '', 'sm')}</div>
  </section>`;
}

function itemRow(p, it, i) {
  const k = `items.${i}`;
  return `<div class="item ${it.kind}">
    <div class="item-top"><span class="kind">${it.kind === 'package' ? 'Package' : it.kind === 'addon' ? 'Add-on' : 'Custom'}</span>
      ${inp('p', k + '.name', it.name, { cls: 'grow b', ph: 'Work item' })}${rowBtns('p', 'items', i, p.items.length)}</div>
    <div class="item-grid">
      ${fld('Description', inp('p', k + '.desc', it.desc, { ph: 'Short line shown on documents' }), 'span2')}
      ${fld('Charge', sel('p', k + '.mode', it.mode, [['fixed', 'Priced'], ['included', 'Included (free)'], ['tbd', 'Additional charge (quote later)']], { rr: true }))}
      ${fld('Qty', inp('p', k + '.qty', it.qty, { num: true, min: 0 }))}
      ${fld('Unit', inp('p', k + '.unit', it.unit, { ph: 'page, month…' }))}
      ${fld('Rate ₹', inp('p', k + '.rate', it.rate, { num: true, min: 0 }))}
      <div class="fld amt"><span>Amount</span><b data-calc="line:${i}"></b></div>
    </div>
    ${it.kind === 'package' ? `<details class="feat"${(it.features || []).length < 1 ? ' open' : ''}><summary>Features on the quotation (${(it.features || []).length}) — one per line</summary>${ta('p', k + '.features', it.features || [], { rows: 6, lines: true })}</details>` : ''}
  </div>`;
}

function secPricing(p) {
  const manual = p.pricingMode === 'manual';
  return `<section class="card"><div class="card-h"><h3>Pricing</h3></div>
    <div class="seg">
      <label class="${!manual ? 'on' : ''}"><input type="radio" name="pm" value="auto" data-root="p" data-k="pricingMode" data-rr${!manual ? ' checked' : ''}>Calculate from items</label>
      <label class="${manual ? 'on' : ''}"><input type="radio" name="pm" value="manual" data-root="p" data-k="pricingMode" data-rr${manual ? ' checked' : ''}>Type the final amount</label>
    </div>
    ${manual ? `<div class="frow">
        ${fld('Final amount ₹', inp('p', 'manualTotal', p.manualTotal, { num: true, cls: 'big' }))}
        ${fld('Item prices on documents', sel('p', 'itemDisplay', p.itemDisplay, [['scale', 'Split across items by their share'], ['hide', 'Hide — show the total only']]))}
      </div><p class="mut sm">Calculated from items would be <b data-calc="auto"></b>. Payment stages split the final amount by percentage.</p>`
    : `<div class="frow">
        ${fld('Discount', `<div class="join">${inp('p', 'discount', p.discount, { num: true, min: 0 })}${sel('p', 'discountType', p.discountType, [['amt', '₹'], ['pct', '%']])}</div>`)}
        <div class="fld"><span>GST</span><div class="join">${chk('p', 'gstOn', p.gstOn, 'Add GST', { rr: true })}${p.gstOn ? inp('p', 'gstRate', p.gstRate, { num: true, cls: 'w70' }) + '<i class="mut">%</i>' : ''}</div></div>
      </div>`}
    <div class="sumbox">
      ${!manual ? `<div><span>Subtotal</span><b data-calc="subtotal"></b></div>
      <div><span>Discount</span><b data-calc="discount"></b></div>
      ${p.gstOn ? '<div><span>GST</span><b data-calc="gst"></b></div>' : ''}` : ''}
      <div class="big"><span>Total</span><b data-calc="total"></b></div>
      <div class="mut sm" data-calc="tbdnote"></div>
    </div>
  </section>`;
}

function secStages(p) {
  const m = money(p);
  return `<section class="card"><div class="card-h"><h3>Payment stages &amp; advance</h3></div>
    <div class="chips">${S.catalog.splitPresets.map((pr, i) => `<button class="chip" data-act="preset" data-i="${i}">${esc(pr.name)}</button>`).join('')}<span class="mut sm">quick split</span></div>
    <div class="stages">${p.stages.map((s, i) => `
      <div class="stage ${m.alloc[i].paid ? 'paid' : ''}">
        <div class="stage-top"><span class="stage-n">${i + 1}</span>
          ${inp('p', `stages.${i}.label`, s.label, { cls: 'grow', ph: 'Stage name' })}
          <div class="join">${inp('p', `stages.${i}.pct`, +num(s.pct).toFixed(4), { num: true, cls: 'w70' })}<i class="mut">%</i></div>
          <div class="join"><i class="mut">₹</i><input type="number" class="w110" data-amt-i="${i}" value="${m.amounts[i]}" step="any"></div>
          ${btn('Bill', 'tab', `data-tab="bill:${s.id}"`, 'sm')}
          <button class="ib del" title="Remove stage" data-act="row-del" data-root="p" data-path="stages" data-i="${i}">×</button>
        </div>
        <div class="stage-pay">
          ${fld('Due date', inp('p', `stages.${i}.dueDate`, s.dueDate, { type: 'date', rrc: true }))}
          ${fld('Bill date', inp('p', `stages.${i}.billDate`, s.billDate, { type: 'date' }))}
          <div class="fld"><span>Status</span><div class="stl-s">${stagePill(m.alloc[i])}</div></div>
        </div>
      </div>`).join('')}</div>
    <div class="stage-f"><span>Split <b data-calc="pctsum"></b> <em data-calc="pctwarn" class="warn"></em></span><span>Received <b data-calc="received"></b></span><span>Balance <b data-calc="balance"></b></span></div>
    <div class="acts">${btn('+ Add stage', 'stage-add', '', 'sm')}<span class="mut sm">Record money received under <a href="#" data-act="etab" data-v="pay">Payments</a>.</span></div>
  </section>`;
}

function secDeliverables(p) {
  const stOpts = p.stages.map((s, i) => [s.id, `${i + 1}. ${s.label}`]);
  return `<section class="card"><div class="card-h"><h3>Deliverables</h3><span class="mut sm">Tie each one to a payment — before or after it</span></div>
    <div class="dls">${p.deliverables.map((d, i) => `
      <div class="dlr ${d.done ? 'done' : ''}">
        ${chk('p', `deliverables.${i}.done`, d.done, '', { rr: true, cls: 'tick' })}
        ${inp('p', `deliverables.${i}.name`, d.name, { cls: 'grow', ph: 'Deliverable' })}
        ${sel('p', `deliverables.${i}.stageId`, d.stageId, stOpts.length ? stOpts : [['', 'no stages']], { rr: true })}
        ${sel('p', `deliverables.${i}.timing`, d.timing, [['before', 'Before payment'], ['after', 'After payment']], { rr: true })}
        ${d.done ? `<span title="Done on">${inp('p', `deliverables.${i}.date`, d.date, { type: 'date', cls: 'w140' })}</span>` : `<span title="Submission date (your deadline)">${inp('p', `deliverables.${i}.dueDate`, d.dueDate, { type: 'date', cls: 'w140' })}</span>`}
        ${rowBtns('p', 'deliverables', i, p.deliverables.length)}
      </div>`).join('') || '<p class="mut">No deliverables yet.</p>'}</div>
    <div class="acts">${btn('+ Add deliverable', 'row-add', 'data-root="p" data-path="deliverables" data-tpl="deliverable"', 'sm')}${btn('Load default list', 'dl-defaults', '', 'sm')}</div>
  </section>`;
}

function hostingRows(root, base, h) {
  const domains = h.domains || [], plans = h.plans || [];
  return `
    <div class="sub-h">Domains <span class="mut sm">(${domains.length})</span></div>
    <div class="hrows">${domains.length ? `<div class="hr hd d"><span>Rec.</span><span>Domain</span><span>Status</span><span>First year</span><span>Per year after</span><span>Note</span><span></span></div>` : ''}
    ${domains.map((d, i) => `<div class="hr d">
      ${chk(root, `${base}domains.${i}.recommended`, d.recommended, '', { single: `${base}domains`, rr: true })}
      ${inp(root, `${base}domains.${i}.name`, d.name, { ph: 'name.com' })}
      ${sel(root, `${base}domains.${i}.status`, d.status, ['Available', 'Taken'], { rr: true })}
      ${inp(root, `${base}domains.${i}.first`, d.first, { price: true, ph: '1499 / 1* / ≈ 199' })}
      ${inp(root, `${base}domains.${i}.renew`, d.renew, { price: true })}
      ${inp(root, `${base}domains.${i}.note`, d.note)}
      <button class="ib del" data-act="row-del" data-root="${root}" data-path="${base}domains" data-i="${i}">×</button></div>`).join('')}</div>
    <div class="acts">${btn('+ Domain', 'row-add', `data-root="${root}" data-path="${base}domains" data-tpl="domain"`, 'sm')}</div>
    <div class="sub-h">Hosting plans <span class="mut sm">(${plans.length})</span></div>
    <div class="hrows">${plans.length ? `<div class="hr hd p"><span>Rec.</span><span>Plan</span><span>Description</span><span>Monthly</span><span>Yearly</span><span>Renews at</span><span>Per</span><span></span></div>` : ''}
    ${plans.map((pl, i) => `<div class="hr p">
      ${chk(root, `${base}plans.${i}.recommended`, pl.recommended, '', { single: `${base}plans`, rr: true })}
      ${inp(root, `${base}plans.${i}.name`, pl.name)}
      ${inp(root, `${base}plans.${i}.desc`, pl.desc)}
      ${inp(root, `${base}plans.${i}.monthly`, pl.monthly, { price: true })}
      ${inp(root, `${base}plans.${i}.yearly`, pl.yearly, { price: true })}
      ${inp(root, `${base}plans.${i}.renews`, pl.renews, { price: true })}
      ${sel(root, `${base}plans.${i}.unit`, pl.unit, [['', '—'], ['mo', '/mo'], ['yr', '/yr']])}
      <button class="ib del" data-act="row-del" data-root="${root}" data-path="${base}plans" data-i="${i}">×</button></div>`).join('')}</div>
    <div class="acts">${btn('+ Hosting plan', 'row-add', `data-root="${root}" data-path="${base}plans" data-tpl="plan"`, 'sm')}</div>`;
}

function secHosting(p) {
  const h = p.hosting;
  return `<section class="card"><div class="card-h"><h3>Domain &amp; hosting list</h3>${chk('p', 'hosting.include', h.include, 'Add as page 2 of the quotation', { rr: true })}</div>
    <div class="xl-flow">
      <div><b>1</b> ${btn('Copy AI prompt', 'copy-prompt', '', 'sm')} <span class="mut sm">paste into ChatGPT / Claude</span></div>
      <div><b>2</b> ${btn('Download Excel template', 'xl-template', '', 'sm')} <span class="mut sm">attach it so they fill the same columns</span></div>
      <div><b>3</b> <label class="btn sm pri file">Import Excel<input type="file" accept=".xlsx,.xls,.csv" data-file="xl" data-target="project" hidden></label> <span class="mut sm">replaces the lists below</span></div>
    </div>
    <div class="frow">${fld('Checked on', inp('p', 'hosting.checked', h.checked, { type: 'date' }))}
      <div class="acts end">${btn('Export Excel', 'xl-export', '', 'sm')}${btn('Load my default plans', 'load-lib-plans', '', 'sm')}</div></div>
    ${hostingRows('p', 'hosting.', h)}
    <div class="frow">
      ${fld('Domain note', inp('p', 'hosting.domainNote', h.domainNote), 'grow')}
    </div>
    <div class="frow">${fld('Hosting note', inp('p', 'hosting.hostingNote', h.hostingNote), 'grow')}</div>
    <div class="frow">${fld('Ownership note', inp('p', 'hosting.ownershipNote', h.ownershipNote), 'grow')}
      ${fld('Yearly total text', inp('p', 'hosting.yearlyTotalText', h.yearlyTotalText, { ph: 'auto' }))}</div>
    <p class="mut sm">Yearly cost uses the recommended domain's renewal + recommended plan's yearly price: <b data-calc="ycost"></b></p>
  </section>`;
}

function secDocText(p) {
  return `<section class="card"><div class="card-h"><h3>Document text</h3></div>
    <div class="frow">${fld('Subtitle (under the title)', inp('p', 'subtitle', p.subtitle), 'grow')}</div>
    <div class="frow">${fld('Note in the total bar', inp('p', 'totalNote', p.totalNote), 'grow')}</div>
    <div class="frow">${fld('Invoice no.', inp('p', 'invoiceNo', p.invoiceNo, { ph: p.no + '-INV' }))}${fld('Invoice date', inp('p', 'invoiceDate', p.invoiceDate, { type: 'date' }))}</div>
    ${fld('Extra notes / terms (shown on quotation & invoice)', ta('p', 'notes', p.notes, { rows: 3 }))}
  </section>`;
}

/* ---------- HOSTING LIBRARY ---------- */
function vHosting() {
  const lib = S.hostingLibrary;
  const withH = S.projects.filter(p => p.hosting.domains.length || p.hosting.plans.length);
  return `
  <div class="page-h"><div><h1>Domains &amp; hosting</h1><p class="mut">Research with AI in Excel, import it, and it becomes the client's domain & hosting page.</p></div></div>
  <section class="card"><div class="card-h"><h3>How it works</h3></div>
    <ol class="flow">
      <li><b>Type the domains</b><span>Choose the project and type the names the client wants. The prompt fills itself in.</span></li>
      <li><b>Copy the prompt</b><span>${btn('Copy AI prompt', 'copy-prompt', '', 'sm')} ${btn('Download Excel template', 'xl-template', '', 'sm ghost')} — paste the prompt and attach the template in ChatGPT / Claude. It checks the web for availability and prices.</span></li>
      <li><b>Import the answer</b><span>Import the .xlsx they give back. It becomes the client's domain &amp; hosting page.</span></li>
    </ol>
    ${(() => { const h = hpState(); return `<div class="hp">
      <div class="hp-form">
        ${fld('Project', `<select id="imp-project">${S.projects.map(p => `<option value="${p.id}"${p.id === h.pid ? ' selected' : ''}>${esc(clientLabel(clientOf(p)))} — ${esc(p.no)}</option>`).join('')}</select>`)}
        <div class="frow">${fld('Brand name', `<input data-hp="brand" value="${esc(h.brand)}" placeholder="e.g. Space Motivate">`, 'grow')}${fld('What they do', `<input data-hp="what" value="${esc(h.what)}" placeholder="e.g. architecture studio">`, 'grow')}</div>
        ${fld('Domain names to check — one per line', `<textarea data-hp="domains" rows="4" placeholder="spacemotivate.com&#10;spacemotivate.in&#10;spacemotivate.studio">${esc(h.domains)}</textarea>`)}
        <div class="frow">${fld('Preferred endings', `<input data-hp="endings" value="${esc(h.endings)}">`, 'grow')}${fld('Anything else (optional)', `<input data-hp="note" value="${esc(h.note)}" placeholder="e.g. budget under ₹1,000 a year">`, 'grow')}</div>
        <div class="acts">${btn('Copy AI prompt', 'copy-prompt', '', 'pri')}${btn('Download Excel template', 'xl-template', '')}<label class="btn file">Import Excel<input type="file" accept=".xlsx,.xls,.csv" data-file="xl" data-target="select" hidden></label></div>
      </div>
      <div class="hp-pv">${fld('Prompt preview', `<textarea id="hp-preview" readonly rows="16">${esc(hpPrompt())}</textarea>`)}</div>
    </div>`; })()}
    <details class="xl-guide"><summary>Excel layout — how the sheet must look</summary>
      <p class="mut sm">One file, three sheets. Row 1 holds the headers spelled exactly like this; each row below is one domain or plan. Prices are plain numbers without ₹. Similar header names also work.</p>
      ${[['Domains', DOMAIN_COLS, DOMAIN_HELP], ['Hosting', HOSTING_COLS, HOSTING_HELP], ['Notes', ['Section', 'Note'], [['Domain, Hosting or Ownership', 'Domain'], ['One caveat per row', 'Prices + 18% GST']]]].map(([n, cols, help]) => `<div class="xl-sheet"><b class="sm">Sheet “${n}”</b>
        <div class="xl-scroll"><table class="xl"><tr><th></th>${cols.map((_, i) => `<th>${colLetter(i)}</th>`).join('')}</tr>
          <tr><th>1</th>${cols.map(c => `<td class="h">${esc(c)}</td>`).join('')}</tr>
          <tr><th>2</th>${help.map(x => `<td>${esc(x[1])}</td>`).join('')}</tr>
          <tr class="what"><th></th>${help.map(x => `<td>${esc(x[0])}</td>`).join('')}</tr></table></div></div>`).join('')}
    </details>
  </section>
  <section class="card"><div class="card-h"><h3>My default hosting plans</h3><div class="acts">${btn('Export Excel', 'xl-export-lib', '', 'sm')}<label class="btn sm file">Import plans<input type="file" accept=".xlsx,.xls,.csv" data-file="xl" data-target="lib" hidden></label></div></div>
    <p class="mut sm">Loaded into every new project. Update prices here when they change.</p>
    ${hostingRows('lib', '', { domains: null, plans: lib.plans }).replace(/<div class="sub-h">Domains[\s\S]*?<div class="sub-h">Hosting plans/, '<div class="sub-h">Hosting plans')}
    <div class="frow">${fld('Default hosting note', inp('lib', 'hostingNote', lib.hostingNote), 'grow')}</div>
    <div class="frow">${fld('Default domain note', inp('lib', 'domainNote', lib.domainNote), 'grow')}</div>
    <div class="frow">${fld('Ownership note', inp('lib', 'ownershipNote', lib.ownershipNote), 'grow')}</div>
  </section>
  <section class="card flush"><div class="card-h pad"><h3>Client domains &amp; hosting</h3></div>
    ${withH.length ? `<div class="tbl-wrap"><table class="list"><thead><tr><th>Client</th><th>Recommended domain</th><th>Hosting</th><th class="r">Yearly running</th><th>Checked</th></tr></thead><tbody>
    ${withH.map(p => { const y = yearlyCost(p.hosting); return `<tr data-href="#/project/${p.id}"><td><b>${esc(clientLabel(clientOf(p)))}</b><div class="mut sm">${esc(p.no)}</div></td>
      <td>${y.dom ? esc(y.dom.name) : '<span class="mut">—</span>'}</td><td>${y.plan ? esc(y.plan.name) : '<span class="mut">—</span>'}</td>
      <td class="r">${inr(y.total)}</td><td class="sm">${esc(fmtDate(p.hosting.checked, 'short'))}</td></tr>`; }).join('')}</tbody></table></div>`
    : '<p class="mut pad">No project has a domain list yet.</p>'}
  </section>`;
}

/* ---------- SERVICES & RATES ---------- */
function vServices() {
  const cat = S.catalog;
  return `
  <div class="pj"><div class="pj-body split">
    <div class="editor">
      <div class="page-h"><div><h1>Services &amp; rates</h1><p class="mut">Your packages and add-ons. New projects copy from here; changing it never alters old quotations.</p></div></div>
      <section class="card"><div class="card-h"><h3>Packages</h3>${btn('+ Package', 'row-add', 'data-root="cat" data-path="packages" data-tpl="package"', 'sm')}</div>
        ${cat.packages.map((pk, i) => `<div class="item package">
          <div class="item-top"><span class="kind">Package</span>${inp('cat', `packages.${i}.name`, pk.name, { cls: 'grow b' })}${rowBtns('cat', 'packages', i, cat.packages.length)}</div>
          <div class="item-grid">${fld('Tagline', inp('cat', `packages.${i}.tagline`, pk.tagline), 'span2')}${fld('Price ₹', inp('cat', `packages.${i}.price`, pk.price, { num: true }))}</div>
          <details class="feat"><summary>Features (${pk.features.length}) — one per line</summary>${ta('cat', `packages.${i}.features`, pk.features, { rows: 7, lines: true })}</details>
        </div>`).join('')}
        ${fld('Price range note', inp('cat', 'rangeNote', cat.rangeNote))}
      </section>
      <section class="card"><div class="card-h"><h3>Add-ons &amp; extra work</h3>${btn('+ Add-on', 'row-add', 'data-root="cat" data-path="addons" data-tpl="addon"', 'sm')}</div>
        <div class="hrows">${cat.addons.map((a, i) => `<div class="hr a">
          ${inp('cat', `addons.${i}.name`, a.name, { cls: 'b' })}${inp('cat', `addons.${i}.desc`, a.desc, { ph: 'description' })}
          <div class="join"><i class="mut">₹</i>${inp('cat', `addons.${i}.price`, a.price, { num: true })}</div>${inp('cat', `addons.${i}.unit`, a.unit, { ph: 'unit' })}
          ${sel('cat', `addons.${i}.mode`, a.mode, [['fixed', 'Priced'], ['included', 'Included'], ['tbd', 'Quote later']])}
          ${rowBtns('cat', 'addons', i, cat.addons.length)}</div>`).join('')}</div>
      </section>
      <section class="card"><div class="card-h"><h3>Payment split presets</h3>${btn('+ Preset', 'row-add', 'data-root="cat" data-path="splitPresets" data-tpl="preset"', 'sm')}</div>
        ${cat.splitPresets.map((pr, i) => `<div class="preset">
          <div class="item-top">${inp('cat', `splitPresets.${i}.name`, pr.name, { cls: 'grow b' })}${rowBtns('cat', 'splitPresets', i, cat.splitPresets.length)}</div>
          ${pr.stages.map((s, j) => `<div class="frow tight">${inp('cat', `splitPresets.${i}.stages.${j}.label`, s.label, { cls: 'grow' })}<div class="join">${inp('cat', `splitPresets.${i}.stages.${j}.pct`, s.pct, { num: true, cls: 'w70' })}<i class="mut">%</i></div>
            <button class="ib del" data-act="row-del" data-root="cat" data-path="splitPresets.${i}.stages" data-i="${j}">×</button></div>`).join('')}
          ${btn('+ stage', 'row-add', `data-root="cat" data-path="splitPresets.${i}.stages" data-tpl="presetStage"`, 'sm ghost')}
        </div>`).join('')}
      </section>
      <section class="card"><div class="card-h"><h3>Default deliverables</h3>${btn('+ Deliverable', 'row-add', 'data-root="cat" data-path="deliverables" data-tpl="dlTemplate"', 'sm')}</div>
        ${cat.deliverables.map((d, i) => `<div class="frow tight">${inp('cat', `deliverables.${i}.name`, d.name, { cls: 'grow' })}
          ${sel('cat', `deliverables.${i}.stage`, d.stage, [['first', 'First payment'], ['last', 'Last payment']])}
          ${sel('cat', `deliverables.${i}.timing`, d.timing, [['before', 'Before'], ['after', 'After']])}
          ${rowBtns('cat', 'deliverables', i, cat.deliverables.length)}</div>`).join('')}
      </section>
      <section class="card"><div class="card-h"><h3>How it works (4 steps on quotations)</h3>${btn('+ Step', 'row-add', 'data-root="cat" data-path="steps" data-tpl="step"', 'sm')}</div>
        ${cat.steps.map((s, i) => `<div class="frow tight">${inp('cat', `steps.${i}.title`, s.title, { cls: 'b' })}${inp('cat', `steps.${i}.desc`, s.desc, { cls: 'grow' })}${rowBtns('cat', 'steps', i, cat.steps.length)}</div>`).join('')}
      </section>
      <section class="card"><div class="card-h"><h3>Rate card text</h3></div>
        ${fld('Intro', ta('cat', 'intro', cat.intro, { rows: 3 }))}
        ${cat.whatIBuild.map((w, i) => `<div class="frow tight">${inp('cat', `whatIBuild.${i}.title`, w.title, { cls: 'b' })}${inp('cat', `whatIBuild.${i}.desc`, w.desc, { cls: 'grow' })}</div>`).join('')}
        ${fld('Included in every package — one per line', ta('cat', 'included', cat.included, { rows: 6, lines: true }))}
        ${fld('Not included — one per line', ta('cat', 'notIncluded', cat.notIncluded, { rows: 3, lines: true }))}
        ${fld('Payment terms — one per line', ta('cat', 'paymentTerms', cat.paymentTerms, { rows: 5, lines: true }))}
      </section>
    </div>
    <aside class="preview">
      <div class="pv-bar"><div class="tabs"><button class="tab on">Rate card</button></div>
        <label class="chk sm"><input type="checkbox" data-ui="rcPrices"${UI.rcPrices ? ' checked' : ''}><span>Show add-on prices</span></label>
        <button class="btn pri" data-act="print">Save PDF</button></div>
      <div class="pv-scroll" id="pv-scroll"><div class="pv-sizer" id="pv-sizer"><div class="pv-pages" id="pv-pages"></div></div></div>
    </aside>
  </div></div>`;
}

/* ---------- PROFILE ---------- */
function vProfile() {
  const pr = S.profile;
  return `
  <div class="page-h"><div><p class="eyebrow">Printed on every document</p><h1>Profile &amp; settings</h1></div></div>
  ${secFolderSettings()}
  <div class="grid2">
    <section class="card"><div class="card-h"><h3>You</h3></div>
      <div class="logo-up">${pr.logo ? `<img src="${pr.logo}" alt="">` : '<div class="av big">' + esc(initials(pr.studio || pr.name)) + '</div>'}
        <div class="acts"><label class="btn sm file">Upload logo<input type="file" accept="image/*" data-file="logo" data-root="prof" hidden></label>${pr.logo ? btn('Remove', 'logo-remove', 'data-root="prof"', 'sm ghost') : ''}</div></div>
      <div class="frow">${fld('Name', inp('prof', 'name', pr.name))}${fld('Studio', inp('prof', 'studio', pr.studio))}</div>
      <div class="frow">${fld('Email', inp('prof', 'email', pr.email, { type: 'email' }))}${fld('Phone', inp('prof', 'phone', pr.phone))}</div>
      <div class="frow">${fld('Location', inp('prof', 'location', pr.location))}${fld('Website', inp('prof', 'website', pr.website))}</div>
      <div class="frow">${fld('GSTIN (optional)', inp('prof', 'gstin', pr.gstin))}</div>
    </section>
    <section class="card"><div class="card-h"><h3>Payments</h3></div>
      <div class="frow">${fld('UPI ID', inp('prof', 'upi', pr.upi))}${fld('Bank', inp('prof', 'bank', pr.bank))}</div>
      <div class="frow">${fld('Account name', inp('prof', 'accountName', pr.accountName))}${fld('Account no.', inp('prof', 'accountNo', pr.accountNo))}${fld('IFSC', inp('prof', 'ifsc', pr.ifsc))}</div>
      ${chk('prof', 'showAccount', pr.showAccount, 'Print full account details on documents')}
      <div class="frow">${fld('Note when details are hidden', inp('prof', 'bankNote', pr.bankNote), 'grow')}</div>
      <div class="frow">${fld('Thank-you line on invoices', inp('prof', 'thanks', pr.thanks), 'grow')}</div>
    </section>
    <section class="card"><div class="card-h"><h3>Documents</h3></div>
      <div class="frow">${fld('Number prefix', inp('prof', 'prefix', pr.prefix))}${fld('Quotation valid (days)', inp('prof', 'validDays', pr.validDays, { num: true }))}
        ${fld('Accent colour', `<input type="color" data-root="prof" data-k="accent" value="${esc(pr.accent)}">`)}</div>
      <p class="mut sm">Numbers look like <b>${esc(pr.prefix)}-${new Date().getFullYear()}-NM01</b> — prefix, year, client initials, count.</p>
    </section>
    ${accountCard()}
    ${mailCard()}
    ${backupCard()}
  </div>`;
}

/* ---------- modals ---------- */
function openModal(html, wide) {
  const existing = $('#modal-root .modal');
  if (existing) {
    const body = $('.modal-b', existing), top = body ? body.scrollTop : 0;
    existing.className = `modal ${wide ? 'wide' : ''}`;
    existing.innerHTML = html;
    const b2 = $('.modal-b', existing); if (b2) b2.scrollTop = top;
    return;
  }
  $('#modal-root').innerHTML = `<div class="modal-bg" data-act="modal-close-bg"><div class="modal ${wide ? 'wide' : ''}" role="dialog">${html}</div></div>`;
  const f = $('#modal-root input:not([type=hidden]):not([type=file]), #modal-root select');
  if (f) setTimeout(() => f.focus(), 30);
}
function closeModal() { $('#modal-root').innerHTML = ''; UI.draft = null; }

function clientModal(id, assign) {
  const c = id ? S.clients.find(x => x.id === id) : null;
  UI.draft = c ? clone(c) : { id: uid('c'), name: '', company: '', tagline: '', email: '', whatsapp: '', phone: '', phone2: '', instagram: '', website: '', address: '', gstin: '', notes: '', logo: '', created: todayISO() };
  UI.draft._assign = !!assign;
  UI.draft._new = !c;
  renderClientModal();
}
function renderClientModal() {
  const d = UI.draft;
  openModal(`<div class="modal-h"><h3>${d._new ? 'New client' : 'Edit client'}</h3><button class="ib" data-act="modal-close">×</button></div>
    <div class="modal-b">
      <div class="logo-up">${d.logo ? `<img src="${d.logo}" alt="">` : `<div class="av big">${esc(initials(d.company || d.name))}</div>`}
        <div class="acts"><label class="btn sm file">Upload logo<input type="file" accept="image/*" data-file="logo" data-root="draft" hidden></label>${d.logo ? btn('Remove', 'logo-remove', 'data-root="draft"', 'sm ghost') : ''}<span class="mut sm">Shown in the circle on documents</span></div></div>
      <div class="frow">${fld('Contact name', inp('draft', 'name', d.name, { ph: 'Full name' }))}${fld('Company / brand', inp('draft', 'company', d.company, { ph: 'Brand name' }))}</div>
      <div class="frow">${fld('Tagline', inp('draft', 'tagline', d.tagline, { ph: 'what they do' }), 'grow')}</div>
      <div class="frow">${fld('Email', inp('draft', 'email', d.email, { type: 'email' }))}${fld('WhatsApp number', inp('draft', 'whatsapp', d.whatsapp, { ph: 'leave empty to use Phone' }))}</div>
      <div class="frow">${fld('Phone', inp('draft', 'phone', d.phone))}${fld('Phone 2', inp('draft', 'phone2', d.phone2))}</div>
      <div class="frow">${fld('Instagram', inp('draft', 'instagram', d.instagram, { ph: 'instagram.com/…' }))}${fld('LinkedIn', inp('draft', 'linkedin', d.linkedin, { ph: 'linkedin.com/in/…' }))}</div>
      <div class="frow">${fld('Website', inp('draft', 'website', d.website))}</div>
      <div class="frow">${fld('Address', ta('draft', 'address', d.address, { rows: 2 }), 'grow')}${fld('GSTIN', inp('draft', 'gstin', d.gstin))}</div>
      ${fld('Private notes (not printed)', ta('draft', 'notes', d.notes, { rows: 2 }))}
      ${inviteBlock(d)}
    </div>
    <div class="modal-f">${!d._new ? btn('Delete client', 'del-client', `data-id="${d.id}"`, 'warn ghost') : '<span></span>'}<div class="acts">${btn('Cancel', 'modal-close')}${btn('Save client', 'client-save', '', 'pri')}</div></div>`);
  if (!d._new && cloudMode() === 'owner') loadAccess(d.id);
}

function newProjectModal(clientId) {
  UI.draft = { clientId: clientId || (S.clients[0] && !clientId ? '' : clientId) || '', newClient: !S.clients.length, nc: { name: '', company: '', email: '', phone: '' }, title: '', packages: [], addons: [], preset: 0 };
  renderNewProjectModal();
}
function renderNewProjectModal() {
  const d = UI.draft, cat = S.catalog;
  const est = (() => {
    const fake = normaliseProject({ items: [...cat.packages.filter(p => d.packages.includes(p.id)).map(itemFromPackage), ...cat.addons.filter(a => d.addons.includes(a.id)).map(itemFromAddon)] });
    return totals(fake);
  })();
  openModal(`<div class="modal-h"><h3>New project</h3><button class="ib" data-act="modal-close">×</button></div>
    <div class="modal-b">
      <div class="sub-h">Client</div>
      <div class="seg">
        <label class="${!d.newClient ? 'on' : ''}"><input type="radio" name="nc" value="0" data-act-radio="np-client-mode"${!d.newClient ? ' checked' : ''}>Existing client</label>
        <label class="${d.newClient ? 'on' : ''}"><input type="radio" name="nc" value="1" data-act-radio="np-client-mode"${d.newClient ? ' checked' : ''}>New client</label>
      </div>
      ${d.newClient ? `<div class="frow">${fld('Contact name', inp('draft', 'nc.name', d.nc.name))}${fld('Company / brand', inp('draft', 'nc.company', d.nc.company))}</div>
        <div class="frow">${fld('Email', inp('draft', 'nc.email', d.nc.email))}${fld('Phone', inp('draft', 'nc.phone', d.nc.phone))}</div><p class="mut sm">Add the logo and other details later from Clients.</p>`
      : sel('draft', 'clientId', d.clientId, [['', '— choose client —'], ...S.clients.map(c => [c.id, `${clientLabel(c)}${c.name && c.company ? ' — ' + c.name : ''}`])])}
      <div class="frow">${fld('Project name (optional)', inp('draft', 'title', d.title, { ph: 'e.g. Portfolio website' }), 'grow')}</div>
      <div class="sub-h">Package</div>
      <div class="pk-pick">${cat.packages.map(pk => `<button class="pk ${d.packages.includes(pk.id) ? 'on' : ''}" data-act="np-toggle" data-list="packages" data-id="${pk.id}">
        <span class="pk-n">${esc(pk.name)}</span><span class="pk-t">${esc(pk.tagline)}</span><span class="pk-p">${inr(pk.price)}</span></button>`).join('')}</div>
      <div class="sub-h">Additional work</div>
      <div class="chips">${cat.addons.map(a => `<button class="chip ${d.addons.includes(a.id) ? 'on' : ''}" data-act="np-toggle" data-list="addons" data-id="${a.id}">${esc(a.name)} <span class="mut">${a.mode === 'included' ? 'incl.' : a.mode === 'tbd' ? 'quote' : inr(a.price)}</span></button>`).join('')}</div>
      <div class="sub-h">Payment split</div>
      <div class="chips">${cat.splitPresets.map((pr, i) => `<button class="chip ${d.preset === i ? 'on' : ''}" data-act="np-preset" data-i="${i}">${esc(pr.name)}</button>`).join('')}</div>
    </div>
    ${['mac', 'fsa'].includes(Folders.kind()) ? `<label class="chk np-folder"><input type="checkbox"${d.folder === true || (d.folder !== false && Folders.auto()) ? ' checked' : ''} onchange="UI.draft.folder=this.checked"><span>Create the project folder (Website, Documents, Reviews, References, Logos &amp; Images)</span></label>
      <p class="mut sm np-folder">Saved in <b>${esc(Folders.rootName() || 'a folder you choose')}</b> · <a href="#" data-act="folder-root">Change location</a></p>` : ''}
    <div class="modal-f"><div class="est">Estimate <b>${inr(est.total)}</b>${est.hasTbd ? '<span class="acc"> + extras</span>' : ''}</div>
      <div class="acts">${btn('Cancel', 'modal-close')}${btn('Create &amp; open quotation', 'np-create', '', 'pri')}</div></div>`, true);
}

/* ---------- preview ---------- */
let _pvT = null;
function schedulePreview() { clearTimeout(_pvT); _pvT = setTimeout(renderPreview, 180); }

function currentSpec() {
  if (UI.view === 'services') return buildRateCard({ addonPrices: UI.rcPrices });
  const p = cur(); if (!p) return null;
  if (UI.tab === 'bill') return buildBill(p, UI.billStage);
  if (UI.tab === 'invoice') return buildInvoice(p);
  if (UI.tab === 'hosting') return buildHostingSheet(p);
  return buildQuotation(p);
}

function renderPreview() {
  const box = $('#pv-pages');
  if (!box) return;
  const spec = currentSpec(); if (!spec) return;
  renderDoc(box, spec);
  fitPreview();
  updateCalcs();
}

function fitPreview() {
  const wrap = $('#pv-scroll'), box = $('#pv-pages'), sizer = $('#pv-sizer');
  if (!wrap || !box) return;
  const k = Math.min(1, (wrap.clientWidth - 28) / 794);
  box.style.transform = `scale(${k})`;
  sizer.style.width = 794 * k + 'px';
  sizer.style.height = box.offsetHeight * k + 'px';
}

/* Live numbers inside the form, refreshed without re-rendering inputs. */
function updateCalcs() {
  if (UI.view !== 'project') return;
  const p = cur(); if (!p) return;
  const m = money(p), la = lineAmounts(p), y = yearlyCost(p.hosting);
  const vals = {
    subtotal: inr(m.subtotal), discount: m.discount ? '−' + inr(m.discount) : '₹0', gst: inr(m.gst), total: inr(m.total), auto: inr(m.auto),
    received: inr(m.received), balance: inr(m.balance), pctsum: +m.pctSum.toFixed(2) + '%',
    pctwarn: Math.abs(m.pctSum - 100) > 0.01 ? `should be 100% (${m.pctSum > 100 ? 'over' : 'short'} by ${+Math.abs(100 - m.pctSum).toFixed(2)}%)` : '',
    tbdnote: m.hasTbd ? `+ ${m.tbd.map(t => t.name).join(', ')} quoted separately` : '',
    ycost: `${y.dom ? y.dom.name : 'no domain picked'} ${inr(y.dVal)} + ${y.plan ? y.plan.name : 'no plan picked'} ${inr(y.hVal)} = ${inr(y.total)} / year`
  };
  $$('[data-calc]').forEach(el => {
    const k = el.dataset.calc;
    if (k.startsWith('line:')) {
      const i = +k.slice(5), it = p.items[i]; if (!it) return;
      el.textContent = it.mode === 'included' ? 'Included' : it.mode === 'tbd' ? 'Quote later' : (la[i] == null ? inr(itemBase(it)) : inr(la[i]));
    } else if (k in vals) el.textContent = vals[k];
  });
  $$('[data-amt-i]').forEach(el => { if (el !== document.activeElement) el.value = m.amounts[+el.dataset.amtI] ?? 0; });
}

/* ---------- change handling ---------- */
function committed(rootName) {
  if (rootName === 'draft') return;
  if (rootName === 'p' || rootName.startsWith('P:')) { const p = getRoot(rootName); if (p) p.updated = todayISO(); }
  if (rootName === 'prof') document.documentElement.style.setProperty('--acc', S.profile.accent);
  Store.save();
  updateCalcs();
  schedulePreview();
}

function onField(e) {
  const el = e.target;
  if (el.dataset.file !== undefined) { if (e.type === 'change') onFile(el); return; }
  if (el.dataset.ui) return onUiField(el, e);
  if (el.dataset.actRadio) { if (e.type === 'change') onRadioAct(el); return; }
  if (el.dataset.amtI !== undefined) { if (e.type === 'input') onStageAmount(el); return; }
  if (!el.dataset.k) return;
  const toggle = el.type === 'checkbox' || el.type === 'radio' || el.tagName === 'SELECT' || el.type === 'color';
  if (toggle && e.type !== 'change' && el.type !== 'color') return;
  if (!toggle && e.type === 'change') { if (el.dataset.rrc !== undefined) rerenderAfter(el.dataset.root); return; }
  if (!toggle && e.type !== 'input') return;
  const rootName = el.dataset.root || 'p';
  const root = getRoot(rootName); if (!root) return;
  let v;
  if (el.type === 'checkbox') v = el.checked;
  else if (el.type === 'radio') { if (!el.checked) return; v = el.value; }
  else v = el.value;
  if (el.dataset.num !== undefined) v = v === '' ? '' : Number(v);
  if (el.dataset.price !== undefined && typeof v === 'string') v = /^\s*\d[\d,]*(\.\d+)?\s*$/.test(v) ? Number(v.replace(/,/g, '')) : v;
  if (el.dataset.lines !== undefined) v = v.split('\n').map(s => s.trim()).filter(Boolean);
  if (el.dataset.single && v === true) (getPath(root, el.dataset.single) || []).forEach(x => (x.recommended = false));
  setPath(root, el.dataset.k, v);
  fieldHooks(rootName, root, el.dataset.k, v);
  committed(rootName);
  if (el.dataset.rr !== undefined) rerenderAfter(rootName);
}

/* Fields inside the message / date windows redraw the window, everything else redraws the page. */
function rerenderAfter(rootName) {
  if (rootName === 'draft' && UI.draft && UI.draft._msg) return renderSendModal();
  if (rootName === 'draft' && UI.draft && UI.draft._ext) return renderDateModal();
  rerenderView();
}

function fieldHooks(rootName, root, k, v) {
  if (rootName.startsWith('W:')) return workFieldHook(root, k, v);
  if (rootName === 'draft' && root._msg) {
    if (k === 'text') root.edited = true;
    if (k === 'subject') root.subjectEdited = true;
    if (k === 'templateId') applyTemplate(root);
    if (k === 'stageId') root.due = dueFor(projectById(root.pid), tplById(root.templateId), v);
  }
  if ((rootName === 'p' || rootName.startsWith('P:')) && k === 'status') {
    root.updates.push({ id: uid('up'), date: todayISO(), kind: /Delivered/.test(v) ? 'Delivered' : 'Milestone', title: `Status → ${v}`, note: '' });
    if (v === 'Delivered' && !root.deliveredDate) root.deliveredDate = todayISO();
  }
  if (rootName !== 'p') return;
  const p = root;
  let m;
  if (/^payments\./.test(k)) autoStatusFromMoney(p);
  if ((m = k.match(/^deliverables\.(\d+)\.done$/)) && v) { const d = p.deliverables[+m[1]]; if (!d.date) d.date = todayISO(); }
  if ((m = k.match(/^stages\.(\d+)\.pct$/))) balanceLastStage(p, +m[1]);
  if (k === 'pricingMode' && v === 'manual' && !num(p.manualTotal)) p.manualTotal = totals(p).auto;
  if (k === 'clientId') { const c = S.clients.find(x => x.id === v); if (c && /^(.*?)\s*website$/i.test(p.title || '')) p.title = `${clientLabel(c)} website`; }
}

function onStageAmount(el) {
  const p = cur(); if (!p) return;
  const i = +el.dataset.amtI;
  const total = totals(p).total;
  const pct = total ? num(el.value) / total * 100 : 0;
  p.stages[i].pct = Math.round(pct * 10000) / 10000;
  const pi = $(`[data-k="stages.${i}.pct"]`); if (pi) pi.value = +pct.toFixed(4);
  balanceLastStage(p, i);
  committed('p');
}

/* Keep the split at 100%: when an earlier stage changes, the last stage takes the difference. */
function balanceLastStage(p, changed) {
  const last = p.stages.length - 1;
  if (last < 1 || changed === last) return;
  const others = p.stages.slice(0, last).reduce((a, s) => a + num(s.pct), 0);
  if (others > 100) return;
  p.stages[last].pct = Math.round((100 - others) * 10000) / 10000;
  const el = $(`[data-k="stages.${last}.pct"]`); if (el) el.value = +p.stages[last].pct.toFixed(4);
}

function onUiField(el, e) {
  if (el.dataset.ui.startsWith('sh-')) return shareField(el, e);
  if (el.dataset.ui.startsWith('bk')) { if (e.type === 'change') backupSetting(el); return; }
  if (el.dataset.ui === 'q' && e.type === 'input') {
    UI.q = el.value;
    const pos = el.selectionStart;
    rerenderView();
    const s = $('[data-ui="q"]'); if (s) { s.focus(); s.setSelectionRange(pos, pos); }
  }
  if (el.dataset.ui === 'rcPrices' && e.type === 'change') { UI.rcPrices = el.checked; schedulePreview(); }
}

function onRadioAct(el) {
  if (el.dataset.actRadio === 'np-client-mode') { UI.draft.newClient = el.value === '1'; renderNewProjectModal(); }
}

async function onFile(el) {
  const file = el.files && el.files[0];
  if (!file) return;
  const kind = el.dataset.file;
  try {
    if (kind === 'logo') {
      const url = await readImage(file);
      const rootName = el.dataset.root;
      getRoot(rootName).logo = url;
      if (rootName === 'draft') renderClientModal(); else { committed(rootName); rerenderView(); }
    } else if (kind === 'xl') {
      const wb = await readWorkbookFile(file);
      const res = parseHostingWorkbook(wb);
      if (!res.domains.length && !res.plans.length) { toast('No Domains or Hosting rows found — check the sheet names and header row.', 'err'); return; }
      const target = el.dataset.target;
      if (target === 'lib') {
        if (!res.plans.length) return toast('No hosting plans found in that file.', 'err');
        S.hostingLibrary.plans = res.plans;
        if (res.notes.hosting) S.hostingLibrary.hostingNote = res.notes.hosting;
        committed('lib'); rerenderView();
        toast(`Imported ${res.plans.length} hosting plans`);
        return;
      }
      const p = target === 'select' ? projectById($('#imp-project').value) : cur();
      if (!p) return toast('Choose a project first.', 'err');
      if (res.domains.length) p.hosting.domains = res.domains;
      if (res.plans.length) p.hosting.plans = res.plans;
      if (res.notes.domain) p.hosting.domainNote = res.notes.domain;
      if (res.notes.hosting) p.hosting.hostingNote = res.notes.hosting;
      if (res.notes.ownership) p.hosting.ownershipNote = res.notes.ownership;
      p.hosting.checked = todayISO();
      p.hosting.include = true;
      p.updated = todayISO();
      Store.save();
      toast(`Imported ${res.domains.length} domains and ${res.plans.length} hosting plans`);
      if (target === 'select') { UI.pending = { tab: 'hosting' }; location.hash = `#/project/${p.id}`; }
      else { UI.tab = 'hosting'; rerenderView(); }
    } else if (kind === 'backup') {
      const txt = await file.text();
      const d = JSON.parse(txt);
      if (!d.profile || !Array.isArray(d.projects)) throw new Error('Not a Studio Desk backup file.');
      if (!confirm(`Restore this backup? It replaces everything in this browser (${d.projects.length} projects, ${(d.clients || []).length} clients).`)) return;
      Store.replace(d); S = Store.data;
      document.documentElement.style.setProperty('--acc', S.profile.accent);
      toast('Backup restored'); rerenderView();
    }
  } catch (err) {
    console.error(err);
    toast(err.message || 'Could not read that file', 'err');
  } finally { el.value = ''; }
}

const TPL = {
  deliverable: () => { const p = cur(); return { id: uid('dl'), name: '', stageId: p.stages[0]?.id || '', timing: 'after', done: false, date: '', dueDate: '' }; },
  domain: () => ({ name: '', status: 'Available', first: '', renew: '', registrar: '', recommended: false, note: '' }),
  plan: () => ({ name: '', desc: '', monthly: '', yearly: '', renews: '', unit: 'mo', recommended: false, note: '' }),
  package: () => ({ id: uid('pk'), name: 'New package', tagline: '', price: 0, features: [] }),
  addon: () => ({ id: uid('ad'), name: 'New add-on', desc: '', price: 0, unit: '', mode: 'fixed' }),
  preset: () => ({ name: 'New split', stages: [{ label: 'Advance to start', pct: 50 }, { label: 'On handover', pct: 50 }] }),
  presetStage: () => ({ label: 'Stage', pct: 0 }),
  dlTemplate: () => ({ name: '', stage: 'first', timing: 'after' }),
  step: () => ({ title: '', desc: '' })
};

/* ---------- click actions ---------- */
function onClick(e) {
  const tr = e.target.closest('[data-href]');
  if (tr && !e.target.closest('a,button,input,select,textarea,label')) { location.hash = tr.dataset.href; return; }
  const dueLink = e.target.closest('[data-tab-bill]');
  if (dueLink) { e.preventDefault(); UI.pending = { tab: 'bill', stage: dueLink.dataset.tabBill }; location.hash = dueLink.getAttribute('href'); return; }
  const a = e.target.closest('[data-act]');
  if (!a) return;
  const act = a.dataset.act;
  if (act === 'modal-close-bg') { if (e.target === a) closeModal(); return; }
  e.preventDefault();
  const p = cur();
  switch (act) {
    case 'modal-close': closeModal(); break;
    case 'new-client': clientModal(null, a.dataset.assign); break;
    case 'edit-client': clientModal(a.dataset.id); break;
    case 'client-save': {
      const d = UI.draft;
      if (!d.name.trim() && !d.company.trim()) return toast('Add a name or company', 'err');
      const assign = d._assign; const isNew = d._new;
      delete d._assign; delete d._new;
      const i = S.clients.findIndex(c => c.id === d.id);
      if (i >= 0) S.clients[i] = d; else S.clients.unshift(d);
      if (assign && p) p.clientId = d.id;
      Store.save(true); closeModal(); rerenderView();
      toast(isNew ? 'Client added' : 'Client saved');
      break;
    }
    case 'del-client': {
      const id = a.dataset.id;
      const n = S.projects.filter(x => x.clientId === id).length;
      if (!confirm(n ? `This client has ${n} project(s). Delete the client AND those projects?` : 'Delete this client?')) return;
      S.clients = S.clients.filter(c => c.id !== id);
      S.projects = S.projects.filter(x => x.clientId !== id);
      Store.save(true); closeModal(); rerenderView(); toast('Client deleted');
      break;
    }
    case 'logo-remove': { const r = getRoot(a.dataset.root); r.logo = ''; if (a.dataset.root === 'draft') renderClientModal(); else { committed(a.dataset.root); rerenderView(); } break; }
    case 'new-project': newProjectModal(a.dataset.client); break;
    case 'np-toggle': { const list = UI.draft[a.dataset.list]; const i = list.indexOf(a.dataset.id); i >= 0 ? list.splice(i, 1) : list.push(a.dataset.id); renderNewProjectModal(); break; }
    case 'np-preset': UI.draft.preset = +a.dataset.i; renderNewProjectModal(); break;
    case 'np-create': {
      const d = UI.draft;
      let clientId = d.clientId;
      if (d.newClient) {
        if (!d.nc.name.trim() && !d.nc.company.trim()) return toast('Add the client name or company', 'err');
        const c = { id: uid('c'), name: d.nc.name.trim(), company: d.nc.company.trim(), tagline: '', email: d.nc.email.trim(), whatsapp: '', phone: d.nc.phone.trim(), phone2: '', instagram: '', website: '', address: '', gstin: '', notes: '', logo: '', created: todayISO() };
        S.clients.unshift(c); clientId = c.id;
      }
      if (!clientId) return toast('Choose a client', 'err');
      if (!d.packages.length && !d.addons.length) return toast('Pick a package or some work', 'err');
      const np = newProject({ clientId, title: d.title.trim(), packages: d.packages, addons: d.addons, presetIndex: d.preset });
      closeModal();
      if (['mac', 'fsa'].includes(Folders.kind()) && (d.folder === true || (d.folder !== false && Folders.auto()))) Folders.create(np, true);
      UI.pending = { tab: 'quote', etab: 'quote' };
      location.hash = `#/project/${np.id}`;
      toast('Quotation ready — check it and Save PDF');
      break;
    }
    case 'filter': UI.filter = a.dataset.v; rerenderView(); break;
    case 'toggle-ref': {
      const ref = a.dataset.ref;
      const i = p.items.findIndex(it => it.ref === ref);
      if (i >= 0) p.items.splice(i, 1);
      else if (a.dataset.kind === 'package') {
        const pk = S.catalog.packages.find(x => x.id === ref);
        const lastPkg = p.items.map(it => it.kind).lastIndexOf('package');
        p.items.splice(lastPkg + 1, 0, itemFromPackage(pk));
      } else p.items.push(itemFromAddon(S.catalog.addons.find(x => x.id === ref)));
      committed('p'); rerenderView(); break;
    }
    case 'item-add-custom': p.items.push({ id: uid('it'), kind: 'custom', ref: '', name: 'Custom work', desc: '', qty: 1, rate: 0, unit: '', mode: 'fixed' }); committed('p'); rerenderView(); break;
    case 'row-add': { const r = getRoot(a.dataset.root); let arr = getPath(r, a.dataset.path); if (!arr) { setPath(r, a.dataset.path, []); arr = getPath(r, a.dataset.path); } arr.push(TPL[a.dataset.tpl]()); committed(a.dataset.root); rerenderView(); break; }
    case 'row-del': {
      const r = getRoot(a.dataset.root); const arr = getPath(r, a.dataset.path); const i = +a.dataset.i;
      if (a.dataset.root === 'p' && a.dataset.path === 'stages') {
        const s = arr[i];
        if (money(r).alloc[i]?.got > 0 && !confirm('Money has been received against this stage. Remove the stage anyway? (Payments stay recorded.)')) return;
        arr.splice(i, 1);
        r.deliverables.forEach(d => { if (d.stageId === s.id) d.stageId = r.stages[Math.min(i, r.stages.length - 1)]?.id || ''; });
        if (UI.billStage === s.id) { UI.tab = 'quote'; UI.billStage = null; }
      } else arr.splice(i, 1);
      committed(a.dataset.root); rerenderView(); break;
    }
    case 'row-move': {
      const r = getRoot(a.dataset.root); const arr = getPath(r, a.dataset.path); const i = +a.dataset.i, j = i + +a.dataset.dir;
      if (j < 0 || j >= arr.length) return;
      [arr[i], arr[j]] = [arr[j], arr[i]];
      committed(a.dataset.root); rerenderView(); break;
    }
    case 'preset': {
      const pr = S.catalog.splitPresets[+a.dataset.i];
      if (p.payments.length && !confirm('Payments are recorded. Replace the payment stages? (Payments stay recorded.)')) return;
      const old = p.stages; const fresh = stagesFromPreset(pr);
      p.deliverables.forEach(d => { const oi = old.findIndex(s => s.id === d.stageId); d.stageId = (oi <= 0 ? fresh[0] : oi === old.length - 1 ? fresh[fresh.length - 1] : fresh[Math.min(oi, fresh.length - 1)])?.id || ''; });
      p.stages = fresh; UI.tab = 'quote'; UI.billStage = null;
      committed('p'); rerenderView(); break;
    }
    case 'stage-add': p.stages.push({ id: uid('st'), label: 'Stage ' + (p.stages.length + 1), pct: Math.max(0, 100 - money(p).pctSum), dueDate: '', billDate: '' }); committed('p'); rerenderView(); break;
    case 'dl-defaults': if (p.deliverables.length && !confirm('Replace the deliverables with your default list?')) return; p.deliverables = deliverablesFor(p.stages); committed('p'); rerenderView(); break;
    case 'tab': openDocTab(a.dataset.tab); break;
    case 'fo-preview': $('.preview')?.scrollIntoView({ behavior: 'smooth' }); break;
    case 'copy-url': navigator.clipboard.writeText(a.dataset.url).then(() => toast('Link copied'), () => toast('Could not copy', 'err')); break;
    case 'print': { const spec = currentSpec(); if (spec) printSpec(spec); break; }
    case 'copy-prompt': copyText(UI.view === 'hosting' ? hpPrompt() : aiPrompt(UI.view === 'project' ? p : null)); break;
    case 'xl-template': {
      const base = UI.view === 'project' && p ? { ...p.hosting, domains: p.hosting.domains } : { ...S.hostingLibrary, domains: [] };
      const hp = UI.view === 'hosting' ? hpState() : null, hpP = hp && hp.pid ? projectById(hp.pid) : null;
      const wanted = hp ? String(hp.domains || '').split(/[\s,]+/).map(s => s.trim().toLowerCase()).filter(Boolean) : [];
      const who = UI.view === 'project' && p ? clientLabel(clientOf(p)) + ' - ' : hp && hp.brand ? hp.brand + ' - ' : '';
      downloadWorkbook(hostingToWorkbook(base, { withPrompt: hp ? hpPrompt() : aiPrompt(UI.view === 'project' ? p : null), example: true, wanted }), `${who}Domain & Hosting template`);
      break;
    }
    case 'xl-export': downloadWorkbook(hostingToWorkbook(p.hosting), `${clientLabel(clientOf(p))} - Domain & Hosting`); break;
    case 'xl-export-lib': downloadWorkbook(hostingToWorkbook({ ...S.hostingLibrary, domains: [] }), 'My hosting plans'); break;
    case 'load-lib-plans': p.hosting.plans = clone(S.hostingLibrary.plans); if (!p.hosting.hostingNote) p.hosting.hostingNote = S.hostingLibrary.hostingNote; committed('p'); rerenderView(); toast('Default plans loaded'); break;
    case 'dup-project': {
      const c = clone(p); c.id = uid('p'); c.no = nextQuoteNo(clientOf(p)); c.title = p.title + ' (copy)'; c.status = 'Quoted'; c.date = todayISO(); c.created = c.updated = todayISO(); c.invoiceNo = ''; c.invoiceDate = '';
      const map = {}; c.stages.forEach(s => { const nid = uid('st'); map[s.id] = nid; s.id = nid; s.dueDate = ''; s.billDate = ''; });
      c.payments = []; c.updates = []; c.changes = []; c.reviews = []; c.links = []; c.messages = []; c.extensions = []; c.deliveredDate = ''; c.startDate = todayISO(); c.privateNotes = '';
      c.deliverables.forEach(d => { d.id = uid('dl'); d.stageId = map[d.stageId] || ''; d.done = false; d.date = ''; d.dueDate = ''; });
      S.projects.unshift(c); Store.save(true); location.hash = `#/project/${c.id}`; toast('Project duplicated'); break;
    }
    case 'del-project': if (!confirm(`Delete ${p.no} — ${p.title}? This cannot be undone.`)) return; S.projects = S.projects.filter(x => x.id !== p.id); Store.save(true); location.hash = '#/projects'; toast('Project deleted'); break;
    case 'backup-export': downloadBlob(new Blob([JSON.stringify(S, null, 1)], { type: 'application/json' }), backupName()); break;
    default: if (folderAction(act, a, p) || intakeAction(act, a) || shellAction(act, a) || worksAction(act, a) || trackerAction(act, a, p) || statusAction(act, a, p) || scheduleAction(act, a, p) || messageAction(act, a, p) || backupAction(act) || cloudAction(act, a)) return; break;
    case 'reset-all': if (!confirm('Erase all clients, projects and settings and start again? If you are signed in, your online copy is erased too. Export a backup first.')) return; Store.replace(seedData()); S = Store.data; location.hash = '#/dashboard'; rerenderView(); toast('Reset done'); break;
  }
}

/* ---------- boot ---------- */
function boot() {
  const mode = cloudMode();
  if (mode === 'status') { bootStatus(); return; }
  if (mode === 'gate') { showGate(); window.addEventListener('hashchange', () => showGate()); return; }
  if (mode === 'client') { if (/^#\/(join|setup)\//.test(location.hash)) return showGate(); bootPortal(); return; }
  S = Store.load();
  document.documentElement.style.setProperty('--acc', S.profile.accent);
  initShell();
  document.addEventListener('input', onField);
  document.addEventListener('change', onField);
  document.addEventListener('click', onClick);
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && $('#modal-root').innerHTML) closeModal(); });
  window.addEventListener('hashchange', route);
  window.addEventListener('resize', () => fitPreview());
  /* only flush unsaved typing: an idle tab must not overwrite newer data */
  window.addEventListener('beforeunload', () => { if (Store.pending) Store.save(true); });
  route();
  initBackup();
  if (mode === 'owner') initSync();
  initSchedule();
  /* an invite or setup link opened while the app is already showing */
  window.addEventListener('hashchange', () => { if (/^#\/(join|setup|status)\//.test(location.hash)) location.reload(); });
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => schedulePreview());
}
boot();

/* apps and long-open tabs: when a newer version is published, fetch it fresh and reload once */
(function autoUpdate() {
  if (location.protocol === 'file:') return;
  const mine = ((document.querySelector('script[src*="app.js?v="]') || {}).src || '').match(/v=(\d+)/);
  if (!mine) return;
  const page = location.href.split('#')[0];
  const check = () => fetch(page, { cache: 'no-store' }).then(r => r.text()).then(async t => {
    const v = (t.match(/app\.js\?v=(\d+)/) || [])[1];
    if (!v || +v <= +mine[1] || sessionStorage.ffUpd === v) return;
    sessionStorage.ffUpd = v;
    await fetch(page, { cache: 'reload' }).catch(() => {});
    location.reload();
  }).catch(() => {});
  setTimeout(check, 4000);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') check(); });
})();
