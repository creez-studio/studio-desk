/* Studio Desk — project tracking (links, payments, updates, changes, reviews) and the Money overview. */

const FLOW = ['Negotiating', 'Quoted', 'Dummy delivered', 'Advance paid', 'In progress', 'In review', 'Delivered', 'Completed'];
const SHORT_LINK = { 'Dummy / preview': 'Dummy', 'Live site': 'Live', 'Editor panel': 'Editor', 'Repository': 'Repo', 'Design file': 'Design', 'Drive / assets': 'Assets' };
const stars = n => n ? '★'.repeat(n) + '☆'.repeat(5 - n) : '';
const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/* Work is "committed" once money came in or the build started — only then is the balance real pending money. */
function isCommitted(p) {
  if (p.status === 'Cancelled' || p.status === 'Lead') return false;
  return (p.payments || []).some(x => num(x.amount) > 0) || ['Advance paid', 'In progress', 'In review', 'Delivered', 'Completed'].includes(p.status);
}

function linkChips(p, max = 6) {
  return (p.links || []).filter(l => l.url).slice(0, max).map(l => `<a class="lk" href="${esc(l.url)}" target="_blank" rel="noopener" title="${esc(l.url)}">${esc(SHORT_LINK[l.kind] || l.kind || 'Link')} ↗</a>`).join('');
}

function stagePill(a) {
  if (a.paid) return `<span class="spill s-completed">Paid ${esc(fmtDate(a.doneDate, 'short'))}${a.late > 0 ? ` · ${a.late}d late` : ''}</span>`;
  if (a.overdue) return `<span class="spill s-late">Overdue ${a.late}d${a.got ? ` · ${inr(a.got)} in` : ''}</span>`;
  if (a.partial) return `<span class="spill s-advance-paid">${inr(a.got)} of ${inr(a.due)}</span>`;
  if (a.dueDate) { const d = daysBetween(todayISO(), a.dueDate); return `<span class="spill">Due in ${d}d</span>`; }
  return '<span class="spill">Not paid</span>';
}

function nextDue(p, m) {
  const i = m.alloc.findIndex(a => !a.paid && a.due > 0);
  return i < 0 ? null : { i, s: p.stages[i], a: m.alloc[i] };
}

function paymentLateness(m) {
  const map = {};
  m.alloc.forEach(a => {
    if (!a.dueDate) return;
    a.parts.forEach(pt => { const d = daysBetween(a.dueDate, pt.pay.date); if (map[pt.pay.id] == null || d > map[pt.pay.id]) map[pt.pay.id] = d; });
  });
  return map;
}

function autoStatusFromMoney(p) {
  const m = money(p);
  if (m.received > 0 && ['Lead', 'Negotiating', 'Quoted', 'Dummy delivered'].includes(p.status)) p.status = 'Advance paid';
  if (m.total > 0 && m.balance <= 0 && p.status === 'Delivered') p.status = 'Completed';
}

/* Every payment, every pending stage — used by the dashboard and the Money page. */
function financeData() {
  const pays = [], pending = [];
  let pipeline = 0;
  S.projects.forEach(p => {
    if (p.status === 'Cancelled') return;
    const m = money(p);
    const late = paymentLateness(m);
    paymentsSorted(p).forEach(x => pays.push({ x, p, late: late[x.id] }));
    if (isCommitted(p)) {
      m.alloc.forEach((a, i) => { if (a.left > 0) pending.push({ p, i, s: p.stages[i], a }); });
    } else if (p.status !== 'Lead') pipeline += Math.max(0, m.balance);
  });
  pays.sort((a, b) => (b.x.date || '').localeCompare(a.x.date || ''));
  pending.sort((a, b) => (b.a.overdue - a.a.overdue) || (a.a.dueDate || '9999').localeCompare(b.a.dueDate || '9999'));
  const pendingTotal = pending.reduce((s, r) => s + r.a.left, 0);
  const overdueTotal = pending.filter(r => r.a.overdue).reduce((s, r) => s + r.a.left, 0);
  return { pays, pending, pendingTotal, overdueTotal, pipeline };
}

/* ---------- DASHBOARD ---------- */
function vDashboard() {
  const ps = S.projects;
  const f = financeData();
  const now = todayISO(), ym = now.slice(0, 7), yr = now.slice(0, 4);
  const month = f.pays.filter(r => (r.x.date || '').startsWith(ym)).reduce((s, r) => s + num(r.x.amount), 0);
  const year = f.pays.filter(r => (r.x.date || '').startsWith(yr)).reduce((s, r) => s + num(r.x.amount), 0);
  const active = ps.filter(p => !['Completed', 'Cancelled', 'Lead'].includes(p.status));
  const activity = ps.flatMap(p => (p.updates || []).map(u => ({ u, p }))).filter(r => r.u.date).sort((a, b) => b.u.date.localeCompare(a.u.date)).slice(0, 7);
  const hour = new Date().getHours();
  const hi = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';
  return `
  <div class="page-h"><div><h1>${hi}${S.profile.name ? ', ' + esc(S.profile.name.split(' ')[0]) : ''}</h1><p class="mut">${fmtDate(now)} · ${active.length} active projects · ${S.clients.length} clients</p></div>
    <div class="acts">${btn('New client', 'new-client')}${btn('+ New project', 'new-project', '', 'pri')}</div></div>
  <div class="stats">
    <div class="stat"><span>Earned in ${monthNames[+ym.slice(5) - 1]}</span><b class="ok">${inr(month)}</b></div>
    <div class="stat"><span>Earned in ${yr}</span><b>${inr(year)}</b></div>
    <div class="stat dark"><span>Pending from clients</span><b>${inr(f.pendingTotal)}</b>${f.overdueTotal ? `<em class="late-n">${inr(f.overdueTotal)} overdue</em>` : ''}</div>
    <div class="stat"><span>In discussion / quoted</span><b>${inr(f.pipeline)}</b></div>
  </div>
  <div class="grid2">
    <section class="card"><div class="card-h"><h3>Active projects</h3><a class="lnk" href="#/projects">All projects →</a></div>
      ${active.length ? `<div class="mini-list">${active.slice(0, 6).map(p => miniProject(p)).join('')}</div>` : emptyState('No active projects', 'Start one in under a minute.', btn('+ New project', 'new-project', '', 'pri'))}
    </section>
    <section class="card"><div class="card-h"><h3>Money to collect</h3><a class="lnk" href="#/money">Money →</a></div>
      ${f.pending.length ? `<div class="due">${f.pending.slice(0, 8).map(r => `<a class="due-r" href="#/project/${r.p.id}" data-tab-bill="${r.s.id}">
        <div><b>${esc(clientLabel(clientOf(r.p)))}</b><div class="mut sm">${esc(r.s.label)} ${stagePill(r.a)}</div></div><b>${inr(r.a.left)}</b></a>`).join('')}</div>`
      : '<p class="mut">Nothing pending on committed work.</p>'}
    </section>
  </div>
  ${(() => { const tr = timerRows(); return tr.length ? `<section class="card"><div class="card-h"><h3>Timers &amp; follow-ups</h3><a class="lnk" href="#/messages">Messages →</a></div><div class="tms">${tr.slice(0, 6).map(timerRowHtml).join('')}</div></section>` : ''; })()}
  <section class="card"><div class="card-h"><h3>Latest updates</h3></div>
    ${activity.length ? `<div class="tl">${activity.map(r => `<a class="tl-r k-${r.u.kind.toLowerCase().replace(/\W+/g, '-')}" href="#/project/${r.p.id}"><span class="tl-d">${esc(fmtDate(r.u.date, 'short'))}</span><span><b>${esc(clientLabel(clientOf(r.p)))}</b> — ${esc(r.u.title)}${r.u.note ? ` <span class="mut">· ${esc(r.u.note)}</span>` : ''}</span></a>`).join('')}</div>` : '<p class="mut">Updates you add to projects show here.</p>'}
  </section>`;
}

function miniProject(p) {
  const m = money(p), c = clientOf(p);
  const pc = m.total ? Math.min(100, Math.round(m.received / m.total * 100)) : 0;
  return `<div class="mini" data-href="#/project/${p.id}">
    <div class="mini-t"><div><b>${esc(clientLabel(c))}</b> <span class="mut sm">${esc(p.title)}</span></div>${statusPill(p.status)}</div>
    <div class="bar"><i style="width:${pc}%"></i></div>
    <div class="mini-f sm"><span>${m.unpriced ? '<b>Fee not fixed yet</b>' : `<b>${inr(m.received)}</b> <span class="mut">of ${inr(m.total)}</span>`}</span><span class="links">${linkChips(p, 4)}</span></div>
  </div>`;
}

/* ---------- PROJECTS (cards) ---------- */
function vProjects() {
  const q = UI.q.toLowerCase();
  const list = S.projects.filter(p => (UI.filter === 'All' || p.status === UI.filter) &&
    (!q || [p.title, p.no, clientLabel(clientOf(p)), clientOf(p).name].join(' ').toLowerCase().includes(q)))
    .sort((a, b) => (b.updated || '').localeCompare(a.updated || ''));
  const used = new Set(S.projects.map(p => p.status));
  return `
  <div class="page-h"><div><h1>Projects</h1><p class="mut">Progress, links, payments and changes for every client.</p></div>
    <div class="acts">${btn('+ New project', 'new-project', '', 'pri')}</div></div>
  <div class="filters">
    <input class="search" placeholder="Search client, project or number…" value="${esc(UI.q)}" data-ui="q">
    <div class="chips">${['All', ...PROJECT_STATUSES.filter(s => used.has(s))].map(s => `<button class="chip ${UI.filter === s ? 'on' : ''}" data-act="filter" data-v="${esc(s)}">${esc(s)}${s === 'All' ? '' : ` <span class="mut">${S.projects.filter(p => p.status === s).length}</span>`}</button>`).join('')}</div>
  </div>
  ${list.length ? `<div class="pgrid">${list.map(projectCard).join('')}</div>` : `<section class="card">${emptyState('No matching projects', 'Try another filter, or start a new project.', btn('+ New project', 'new-project', '', 'pri'))}</section>`}`;
}

function projectCard(p) {
  const m = money(p), c = clientOf(p);
  const pc = m.total ? Math.min(100, Math.round(m.received / m.total * 100)) : 0;
  const nd = nextDue(p, m);
  const lastU = [...p.updates].filter(u => u.date).sort((a, b) => b.date.localeCompare(a.date))[0];
  const rounds = Math.max(0, ...p.changes.map(x => num(x.round)));
  const rating = p.reviews.length ? Math.round(p.reviews.reduce((s, r) => s + num(r.rating), 0) / p.reviews.length) : 0;
  const step = FLOW.indexOf(p.status);
  return `<div class="pc" data-href="#/project/${p.id}">
    <div class="pc-top"><div><div class="pc-c">${esc(clientLabel(c))}</div><div class="mut sm">${esc(p.title)} · ${esc(p.no)}</div></div>${statusPill(p.status)}</div>
    <div class="flowdots" title="${esc(p.status)}">${FLOW.map((s, i) => `<i class="${step >= 0 && i <= step ? 'on' : ''}" title="${esc(s)}"></i>`).join('')}</div>
    <div class="pc-money"><div class="bar"><i style="width:${pc}%"></i></div>
      <div class="sm">${m.unpriced ? '<b>Fee not fixed yet</b> <span class="mut">· no payment</span>' : `<b>${inr(m.received)}</b> <span class="mut">received of ${inr(m.total)}${m.hasTbd ? '+' : ''}</span>${m.balance > 0 ? ` · <b class="${m.overdue ? 'acc' : ''}">${inr(m.balance)} ${isCommitted(p) ? 'pending' : 'not started'}</b>` : ' · <b class="ok">paid in full</b>'}`}</div></div>
    <div class="pc-meta sm">
      ${nd ? `<span>Next: ${esc(nd.s.label)} ${stagePill(nd.a)}</span>` : ''}
      <span>Changes ${p.changes.length}${rounds ? ` · round ${rounds}/${p.revisionsIncluded}` : ''}</span>
      ${rating ? `<span class="stars">${stars(rating)}</span>` : ''}
    </div>
    ${lastU ? `<div class="pc-last sm"><span class="mut">${esc(fmtDate(lastU.date, 'short'))}</span> ${esc(lastU.title)}</div>` : ''}
    <div class="pc-links">${linkChips(p) || '<span class="mut sm">No links yet</span>'}</div>
  </div>`;
}

/* ---------- PROJECT · TRACKING TAB ---------- */
function trackSections(p) {
  const m = money(p);
  return secOverview(p, m) + secMessages(p) + secLinks(p) + secStatusLink(p) + secPayments(p, m) + secUpdates(p) + secChanges(p) + secReviews(p) +
    `<section class="card"><div class="card-h"><h3>Private notes</h3><span class="mut sm">Never printed</span></div>${ta('p', 'privateNotes', p.privateNotes, { rows: 3, ph: 'What was agreed on calls, things to remember…' })}</section>`;
}

function secOverview(p, m) {
  const step = FLOW.indexOf(p.status);
  const pc = m.total ? Math.min(100, Math.round(m.received / m.total * 100)) : 0;
  const nd = nextDue(p, m);
  const daysSince = p.updates.length ? daysBetween([...p.updates].map(u => u.date).filter(Boolean).sort().pop(), todayISO()) : null;
  return `<section class="card"><div class="card-h"><h3>Progress</h3>${daysSince != null ? `<span class="mut sm">Last update ${daysSince === 0 ? 'today' : daysSince + ' days ago'}</span>` : ''}</div>
    <div class="flow-steps">${FLOW.map((s, i) => `<button class="fs ${i === step ? 'cur' : i < step ? 'done' : ''}" data-act="set-status" data-v="${esc(s)}"><i></i><span>${esc(s)}</span></button>`).join('')}</div>
    ${step < 0 ? `<p class="sm">Current status: ${statusPill(p.status)}</p>` : ''}
    <div class="kpis">
      <div><span>Project total</span><b>${m.unpriced ? 'Not fixed' : inr(m.total)}${m.hasTbd && !m.unpriced ? '<span class="acc">+</span>' : ''}</b></div>
      <div><span>Received</span><b class="ok" data-calc="received">${inr(m.received)}</b></div>
      <div><span>${isCommitted(p) ? 'Pending' : 'Not started'}</span><b class="${m.overdue ? 'acc' : ''}" data-calc="balance">${inr(m.balance)}</b></div>
      <div><span>Next payment</span><b class="sm">${nd ? `${inr(nd.a.left)} ${stagePill(nd.a)}` : m.unpriced ? '<span class="mut">Fee not fixed</span>' : '<span class="ok">All paid</span>'}</b></div>
    </div>
    <div class="bar big"><i style="width:${pc}%"></i></div>
    <div class="frow">
      ${fld('Started', inp('p', 'startDate', p.startDate, { type: 'date' }))}
      ${fld('Target delivery', inp('p', 'targetDate', p.targetDate, { type: 'date' }))}
      ${fld('Delivered on', inp('p', 'deliveredDate', p.deliveredDate, { type: 'date' }))}
      ${fld('Revision rounds included', inp('p', 'revisionsIncluded', p.revisionsIncluded, { num: true, min: 0 }))}
    </div>
    ${p.targetDate && !p.deliveredDate ? (() => { const d = daysBetween(todayISO(), p.targetDate); return `<p class="sm ${d < 0 ? 'acc' : 'mut'}">${d < 0 ? `Delivery is ${-d} days past target` : `${d} days to target delivery`}</p>`; })() : ''}
  </section>`;
}

function secLinks(p) {
  return `<section class="card"><div class="card-h"><h3>Links</h3><span class="mut sm">Dummy, live site, editor panel, repository…</span></div>
    <div class="lrows">${p.links.map((l, i) => `<div class="lr">
      ${sel('p', `links.${i}.kind`, l.kind, LINK_KINDS, { rr: true })}
      ${inp('p', `links.${i}.url`, l.url, { ph: 'https://…', cls: 'grow' })}
      ${inp('p', `links.${i}.note`, l.note, { ph: 'note' })}
      ${l.url ? `<a class="ib open" href="${esc(l.url)}" target="_blank" rel="noopener" title="Open">↗</a>` : '<span class="ib"></span>'}
      <button class="ib del" data-act="row-del" data-root="p" data-path="links" data-i="${i}">×</button></div>`).join('') || '<p class="mut sm">No links yet.</p>'}</div>
    <div class="chips">${['Dummy / preview', 'Live site', 'Editor panel', 'Repository', 'Other'].map(k => `<button class="chip" data-act="link-add" data-v="${esc(k)}">+ ${esc(SHORT_LINK[k] || k)}</button>`).join('')}</div>
  </section>`;
}

function secPayments(p, m) {
  const late = paymentLateness(m);
  return `<section class="card"><div class="card-h"><h3>Payments received</h3>${btn('+ Record payment', 'pay-add', '', 'sm pri')}</div>
    ${p.payments.length ? `<div class="hrows"><div class="hr hd y"><span>Date</span><span>Amount ₹</span><span>Method</span><span>Reference</span><span>Note</span><span></span></div>
    ${p.payments.map((x, i) => `<div class="hr y">
      ${inp('p', `payments.${i}.date`, x.date, { type: 'date', rrc: true })}
      ${inp('p', `payments.${i}.amount`, x.amount, { num: true, rrc: true })}
      ${sel('p', `payments.${i}.method`, x.method, PAY_METHODS)}
      ${inp('p', `payments.${i}.ref`, x.ref, { ph: 'UPI ref / txn id' })}
      <div class="join">${inp('p', `payments.${i}.note`, x.note, { ph: 'from…' })}${late[x.id] > 0 ? `<span class="spill s-late" title="Days after the due date">${late[x.id]}d late</span>` : ''}</div>
      <button class="ib del" data-act="row-del" data-root="p" data-path="payments" data-i="${i}">×</button></div>`).join('')}</div>` : '<p class="mut sm">No payments yet. Record each payment as it arrives — part payments are fine.</p>'}
    <div class="sub-h">Payment stages</div>
    <div class="stl">${p.stages.map((s, i) => `<div class="stl-r"><span class="stage-n">${i + 1}</span><div class="grow"><b>${esc(s.label)}</b> <span class="mut sm">${+num(s.pct).toFixed(2)}% · ${inr(m.alloc[i].due)}</span></div>
      ${fld('Due date', inp('p', `stages.${i}.dueDate`, s.dueDate, { type: 'date', rrc: true }))}
      <div class="stl-s">${stagePill(m.alloc[i])}</div>
      ${btn('Bill', 'tab', `data-tab="bill:${s.id}"`, 'sm')}</div>`).join('') || '<p class="mut sm">No stages — add them under Quote &amp; billing.</p>'}</div>
    <p class="mut sm">Payments fill the stages in order. Set due dates to see what's overdue and how late clients pay.</p>
  </section>`;
}

function secUpdates(p) {
  const order = p.updates.map((u, i) => ({ u, i })).sort((a, b) => (b.u.date || '').localeCompare(a.u.date || ''));
  return `<section class="card"><div class="card-h"><h3>Stage-by-stage updates</h3>${btn('+ Add update', 'update-add', '', 'sm')}</div>
    <div class="tl edit">${order.map(({ u, i }) => `<div class="tl-e k-${String(u.kind).toLowerCase().replace(/\W+/g, '-')}">
      <div class="tl-e-top">${inp('p', `updates.${i}.date`, u.date, { type: 'date', cls: 'w140', rrc: true })}${sel('p', `updates.${i}.kind`, u.kind, UPDATE_KINDS, { rr: true })}${inp('p', `updates.${i}.title`, u.title, { cls: 'grow b', ph: 'What happened' })}
        <button class="ib del" data-act="row-del" data-root="p" data-path="updates" data-i="${i}">×</button></div>
      ${inp('p', `updates.${i}.note`, u.note, { ph: 'Details (optional)' })}</div>`).join('') || '<p class="mut sm">Log each step: dummy sent, feedback, launch, handover…</p>'}</div>
  </section>`;
}

function secChanges(p) {
  const done = p.changes.filter(c => c.status === 'Done').length;
  const rounds = Math.max(0, ...p.changes.map(x => num(x.round)));
  const charge = p.changes.reduce((s, c) => s + num(c.charge), 0);
  const over = rounds > num(p.revisionsIncluded);
  return `<section class="card"><div class="card-h"><h3>Changes &amp; revisions</h3>${btn('+ Add change', 'change-add', '', 'sm')}</div>
    <div class="kpis small">
      <div><span>Change requests</span><b>${p.changes.length}</b></div>
      <div><span>Done</span><b>${done}</b></div>
      <div><span>Rounds used</span><b class="${over ? 'acc' : ''}">${rounds} / ${num(p.revisionsIncluded)}</b></div>
      <div><span>Extra charges</span><b>${inr(charge)}</b></div>
    </div>
    ${over ? '<p class="sm acc">More rounds than included — consider charging for the extra ones.</p>' : ''}
    ${p.changes.length ? `<div class="hrows"><div class="hr hd c"><span>Date</span><span>Round</span><span>Change requested</span><span>Status</span><span>Charge ₹</span><span></span><span></span></div>
    ${p.changes.map((c, i) => `<div class="hr c ${c.status === 'Done' ? 'done' : ''}">
      ${inp('p', `changes.${i}.date`, c.date, { type: 'date' })}
      ${inp('p', `changes.${i}.round`, c.round, { num: true, min: 1, rrc: true })}
      ${inp('p', `changes.${i}.request`, c.request, { ph: 'e.g. Change hero photo, swap project order' })}
      ${sel('p', `changes.${i}.status`, c.status, CHANGE_STATUSES, { rr: true })}
      ${inp('p', `changes.${i}.charge`, c.charge, { num: true, ph: '0', rrc: true })}
      ${num(c.charge) > 0 ? (c.billed ? '<span class="spill s-completed">On bill</span>' : btn('Add to bill', 'change-bill', `data-i="${i}"`, 'sm')) : '<span></span>'}
      <button class="ib del" data-act="row-del" data-root="p" data-path="changes" data-i="${i}">×</button></div>`).join('')}</div>` : '<p class="mut sm">Log every change the client asks for, with its revision round.</p>'}
  </section>`;
}

function secReviews(p) {
  const avg = p.reviews.length ? (p.reviews.reduce((s, r) => s + num(r.rating), 0) / p.reviews.length) : 0;
  return `<section class="card"><div class="card-h"><h3>Client reviews &amp; feedback</h3>${avg ? `<span class="stars">${stars(Math.round(avg))} <span class="mut sm">${avg.toFixed(1)}</span></span>` : ''}${btn('+ Add review', 'review-add', '', 'sm')}</div>
    ${p.reviews.map((r, i) => `<div class="rev">
      <div class="frow tight">${inp('p', `reviews.${i}.date`, r.date, { type: 'date', cls: 'w140' })}${inp('p', `reviews.${i}.from`, r.from, { ph: 'From', cls: 'grow' })}
        ${sel('p', `reviews.${i}.rating`, r.rating, [[5, '★★★★★'], [4, '★★★★☆'], [3, '★★★☆☆'], [2, '★★☆☆☆'], [1, '★☆☆☆☆'], [0, 'No rating']], { rr: true })}
        ${chk('p', `reviews.${i}.testimonial`, r.testimonial, 'OK to show as testimonial')}
        <button class="ib del" data-act="row-del" data-root="p" data-path="reviews" data-i="${i}">×</button></div>
      ${ta('p', `reviews.${i}.text`, r.text, { rows: 2, ph: 'What the client said' })}</div>`).join('') || '<p class="mut sm">Save what clients say — on WhatsApp, calls or reviews.</p>'}
  </section>`;
}

/* ---------- MONEY ---------- */
function vMoney() {
  const f = financeData();
  const years = [...new Set([todayISO().slice(0, 4), ...f.pays.map(r => (r.x.date || '').slice(0, 4)).filter(Boolean)])].sort().reverse();
  const yr = UI.year && years.includes(UI.year) ? UI.year : years[0];
  const ypays = f.pays.filter(r => (r.x.date || '').startsWith(yr));
  const months = monthNames.map((n, i) => {
    const key = `${yr}-${String(i + 1).padStart(2, '0')}`;
    const rows = ypays.filter(r => r.x.date.startsWith(key));
    const lates = rows.filter(r => r.late != null).map(r => r.late);
    return { n, key, amount: rows.reduce((s, r) => s + num(r.x.amount), 0), count: rows.length, late: lates.length ? Math.round(lates.reduce((a, b) => a + b, 0) / lates.length) : null };
  });
  const yearTotal = months.reduce((s, m) => s + m.amount, 0);
  const activeMonths = months.filter(m => m.amount > 0).length;
  const best = months.reduce((b, m) => (m.amount > b.amount ? m : b), months[0]);
  const lateAll = f.pays.filter(r => r.late != null).map(r => r.late);
  const avgLate = lateAll.length ? Math.round(lateAll.reduce((a, b) => a + b, 0) / lateAll.length) : null;
  const byYear = years.map(y => ({ y, amount: f.pays.filter(r => (r.x.date || '').startsWith(y)).reduce((s, r) => s + num(r.x.amount), 0), n: f.pays.filter(r => (r.x.date || '').startsWith(y)).length }));
  const cm = todayISO().slice(0, 7);

  const max = Math.max(1, ...months.map(m => m.amount));
  const W = 1000, H = 170, pad = 20, bw = (W - pad * 2) / 12;
  const chart = `<svg class="chart" viewBox="0 0 ${W} ${H + 46}" role="img" aria-label="Money received per month in ${yr}">
    <line x1="${pad}" y1="${H}" x2="${W - pad}" y2="${H}" class="ax"/>
    ${months.map((m, i) => {
      const h = m.amount ? Math.max(3, (m.amount / max) * (H - 34)) : 0;
      const x = pad + i * bw + bw * 0.18, w = bw * 0.64;
      return `<g><title>${m.n} ${yr}: ${inr(m.amount)} from ${m.count} payment(s)${m.late != null ? `, avg ${m.late} days ${m.late >= 0 ? 'late' : 'early'}` : ''}</title>
        ${h ? `<rect x="${x}" y="${H - h}" width="${w}" height="${h}" rx="4" class="${m.key === cm ? 'cur' : ''}"/>
        <text x="${x + w / 2}" y="${H - h - 7}" class="v">${m.amount >= 1000 ? '₹' + (m.amount / 1000).toFixed(m.amount % 1000 ? 1 : 0) + 'k' : inr(m.amount)}</text>` : ''}
        <text x="${x + w / 2}" y="${H + 17}" class="m">${m.n}</text>
        ${m.late != null ? `<text x="${x + w / 2}" y="${H + 35}" class="l ${m.late > 0 ? 'bad' : ''}">${m.late > 0 ? '+' + m.late + 'd' : 'on time'}</text>` : ''}</g>`;
    }).join('')}
  </svg>`;

  return `
  <div class="page-h"><div><h1>Money</h1><p class="mut">What came in, what's pending, and how late payments arrive.</p></div>
    <div class="chips">${years.map(y => `<button class="chip ${y === yr ? 'on' : ''}" data-act="year" data-v="${y}">${y}</button>`).join('')}</div></div>
  <div class="stats six">
    <div class="stat"><span>Earned in ${yr}</span><b class="ok">${inr(yearTotal)}</b></div>
    <div class="stat"><span>This month</span><b>${inr(months.find(m => m.key === cm)?.amount || 0)}</b></div>
    <div class="stat"><span>Average / earning month</span><b>${inr(activeMonths ? yearTotal / activeMonths : 0)}</b></div>
    <div class="stat dark"><span>Pending</span><b>${inr(f.pendingTotal)}</b></div>
    <div class="stat"><span>Overdue</span><b class="${f.overdueTotal ? 'acc' : ''}">${inr(f.overdueTotal)}</b></div>
    <div class="stat"><span>Average delay</span><b>${avgLate == null ? '—' : avgLate > 0 ? avgLate + ' days' : 'on time'}</b><em class="mut">${avgLate == null ? 'set stage due dates' : 'after due date'}</em></div>
  </div>
  <section class="card"><div class="card-h"><h3>Received per month · ${yr}</h3><span class="mut sm">${best.amount ? `Best month ${best.n} · ${inr(best.amount)}` : 'No payments this year yet'} · bottom row = average days late</span></div>${chart}</section>
  <div class="grid2">
    <section class="card flush"><div class="card-h pad"><h3>Pending payments</h3><span class="mut sm">${inr(f.pendingTotal)} across ${new Set(f.pending.map(r => r.p.id)).size} projects</span></div>
      ${f.pending.length ? `<div class="tbl-wrap"><table class="list"><thead><tr><th>Client</th><th>Stage</th><th>Due</th><th class="r">Pending</th></tr></thead><tbody>
      ${f.pending.map(r => `<tr data-href="#/project/${r.p.id}"><td><b>${esc(clientLabel(clientOf(r.p)))}</b><div class="mut sm">${esc(r.p.title)}</div></td>
        <td class="sm">${esc(r.s.label)}<div>${stagePill(r.a)}</div></td><td class="sm">${r.a.dueDate ? esc(fmtDate(r.a.dueDate, 'short')) : '<span class="mut">no date</span>'}</td><td class="r"><b>${inr(r.a.left)}</b></td></tr>`).join('')}
      </tbody></table></div>` : '<p class="mut pad">Nothing pending.</p>'}
      ${f.pipeline ? `<p class="mut sm pad">Plus ${inr(f.pipeline)} quoted on projects that haven't started (no advance yet).</p>` : ''}
    </section>
    <section class="card flush"><div class="card-h pad"><h3>By year</h3></div>
      <div class="tbl-wrap"><table class="list"><thead><tr><th>Year</th><th class="r">Payments</th><th class="r">Earned</th></tr></thead><tbody>
      ${byYear.map(y => `<tr><td><b>${y.y}</b></td><td class="r">${y.n}</td><td class="r"><b>${inr(y.amount)}</b></td></tr>`).join('')}</tbody></table></div>
    </section>
  </div>
  <section class="card flush" style="margin-top:16px"><div class="card-h pad"><h3>All payments · ${yr}</h3><span class="mut sm">${ypays.length} payments</span></div>
    ${ypays.length ? `<div class="tbl-wrap"><table class="list"><thead><tr><th>Date</th><th>Client · project</th><th>Method</th><th>Reference</th><th>Timing</th><th class="r">Amount</th></tr></thead><tbody>
    ${ypays.map(r => `<tr data-href="#/project/${r.p.id}"><td class="sm">${esc(fmtDate(r.x.date, 'short'))}</td><td><b>${esc(clientLabel(clientOf(r.p)))}</b><div class="mut sm">${esc(r.p.title)}</div></td>
      <td class="sm">${esc(r.x.method || '')}</td><td class="sm mono">${esc(r.x.ref || '')}</td>
      <td class="sm">${r.late == null ? '<span class="mut">—</span>' : r.late > 0 ? `<span class="spill s-late">${r.late}d late</span>` : '<span class="spill s-completed">on time</span>'}</td>
      <td class="r"><b>${inr(r.x.amount)}</b></td></tr>`).join('')}</tbody></table></div>` : '<p class="mut pad">No payments recorded in this year.</p>'}
  </section>`;
}

/* ---------- actions ---------- */
function trackerAction(act, a, p) {
  switch (act) {
    case 'etab': UI.etab = a.dataset.v; rerenderView(); $('.editor') && ($('.editor').scrollTop = 0); return true;
    case 'set-status': p.status = a.dataset.v; p.updates.push({ id: uid('up'), date: todayISO(), kind: a.dataset.v === 'Delivered' || a.dataset.v === 'Dummy delivered' ? 'Delivered' : 'Milestone', title: `Status → ${a.dataset.v}`, note: '' });
      if (a.dataset.v === 'Delivered' && !p.deliveredDate) p.deliveredDate = todayISO();
      committed('p'); rerenderView(); return true;
    case 'link-add': p.links.push({ id: uid('ln'), kind: a.dataset.v, url: '', note: '' }); committed('p'); rerenderView();
      setTimeout(() => { const el = $(`[data-k="links.${p.links.length - 1}.url"]`); el && el.focus(); }, 0); return true;
    case 'pay-add': {
      const m = money(p); const nd = nextDue(p, m);
      p.payments.push({ id: uid('pay'), date: todayISO(), amount: nd ? nd.a.left : 0, method: 'UPI', ref: '', note: '' });
      autoStatusFromMoney(p); committed('p'); rerenderView();
      setTimeout(() => { const el = $(`[data-k="payments.${p.payments.length - 1}.amount"]`); el && (el.focus(), el.select()); }, 0); return true;
    }
    case 'update-add': p.updates.push({ id: uid('up'), date: todayISO(), kind: 'Milestone', title: '', note: '' }); committed('p'); rerenderView();
      setTimeout(() => { const el = $(`[data-k="updates.${p.updates.length - 1}.title"]`); el && el.focus(); }, 0); return true;
    case 'change-add': {
      const round = Math.max(1, ...p.changes.map(x => num(x.round)));
      p.changes.push({ id: uid('ch'), date: todayISO(), round, request: '', status: 'Requested', charge: '', billed: false }); committed('p'); rerenderView();
      setTimeout(() => { const el = $(`[data-k="changes.${p.changes.length - 1}.request"]`); el && el.focus(); }, 0); return true;
    }
    case 'change-bill': {
      const c = p.changes[+a.dataset.i];
      p.items.push({ id: uid('it'), kind: 'custom', ref: '', name: 'Extra change' + (c.round ? ` (round ${c.round})` : ''), desc: c.request || '', qty: 1, rate: num(c.charge), unit: '', mode: 'fixed' });
      if (p.pricingMode === 'manual') p.manualTotal = num(p.manualTotal) + num(c.charge);
      c.billed = true; committed('p'); rerenderView(); toast('Added to the quote — the total and stages update'); return true;
    }
    case 'review-add': p.reviews.push({ id: uid('rv'), date: todayISO(), from: clientOf(p).name || '', rating: 5, text: '', testimonial: false }); committed('p'); rerenderView(); return true;
    case 'year': UI.year = a.dataset.v; rerenderView(); return true;
  }
  return false;
}
