/* Studio Desk — the live status page a client opens from their private link (no sign-in),
   and the same visual progress, payments and timeline inside a client's own login. */

const SV_STEP = { 'Negotiating': 'Discussion', 'Quoted': 'Quotation', 'Dummy delivered': 'Preview shared', 'Advance paid': 'Advance paid',
  'In progress': 'Building', 'In review': 'Your review', 'Delivered': 'Delivered', 'Completed': 'Completed' };
const statusUrl = p => `${location.origin}${location.pathname}#/status/${p.statusKey}`;
const svDays = n => `${n} day${n === 1 ? '' : 's'}`;

/* how far the work is: ticked deliverables, or the status step when there are none */
function workPct(p) {
  if (['Delivered', 'Completed'].includes(p.status)) return 100;
  const dl = p.deliverables.filter(d => d.name);
  if (dl.length) return Math.round(dl.filter(d => d.done).length / dl.length * 100);
  const step = FLOW.indexOf(p.status);
  return step < 0 ? 0 : Math.round(step / (FLOW.length - 1) * 100);
}

function svHealth(p, m) {
  const today = todayISO();
  if (p.status === 'Completed') return ['ok', 'Completed'];
  if (p.status === 'Delivered' || p.deliveredDate) return ['ok', 'Delivered'];
  const lateWork = p.deliverables.some(d => d.name && !d.done && d.dueDate && d.dueDate < today);
  if (lateWork || (p.targetDate && p.targetDate < today)) return ['late', 'Running late'];
  if (!m.unpriced && m.alloc.some(a => a.overdue)) return ['due', 'Payment due'];
  if (FLOW.indexOf(p.status) < 3 && !m.received) return ['plain', 'Getting started'];
  return ['ok', 'On track'];
}

function svRing(pct, title, sub, cls) {
  const c = 2 * Math.PI * 34;
  return `<div class="sv-ring ${cls || ''}"><svg viewBox="0 0 80 80" aria-hidden="true"><circle cx="40" cy="40" r="34" class="bg"/>
    <circle cx="40" cy="40" r="34" class="fg" stroke-dasharray="${c.toFixed(1)}" stroke-dashoffset="${(c * (1 - pct / 100)).toFixed(1)}" transform="rotate(-90 40 40)"/>
    <text x="40" y="46" text-anchor="middle">${pct}%</text></svg><div><b>${title}</b><span>${sub}</span></div></div>`;
}

/* the dates each status was reached, from the "Status → X" updates */
function stepDates(p) {
  const out = {};
  p.updates.forEach(u => { const m = /^Status → (.+)$/.exec(u.title || ''); if (m && u.date) out[m[1]] = u.date; });
  return out;
}

function svJourney(p) {
  const step = FLOW.indexOf(p.status), when = stepDates(p);
  return `<ol class="sv-steps">${FLOW.map((s, i) => `<li class="${i < step ? 'done' : i === step ? 'now' : ''}"><i>${i < step || (i === step && i === FLOW.length - 1) ? '✓' : i + 1}</i>
    <b>${esc(SV_STEP[s] || s)}</b><span>${i === step ? 'Now' : when[s] && i < step ? esc(fmtDate(when[s], 'short')) : ''}</span></li>`).join('')}</ol>`;
}

/* start → delivery on one line, with today and every dated piece of work on it */
function svSchedule(p, m) {
  const today = todayISO(), start = p.startDate || p.date;
  const work = p.deliverables.filter(d => d.name && (d.done ? d.date : d.dueDate));
  const pays = p.stages.map((s, i) => ({ s, a: m.alloc[i] })).filter(x => x.s.dueDate && !m.unpriced);
  const dates = [start, p.targetDate, p.deliveredDate, today, ...work.map(d => d.done ? d.date : d.dueDate), ...pays.map(x => x.s.dueDate)].filter(Boolean).sort();
  if (!start || !(p.targetDate || p.deliveredDate || work.length || pays.length)) return '';
  const a = dates[0], z = dates[dates.length - 1], span = Math.max(1, daysBetween(a, z));
  const at = d => Math.min(100, Math.max(0, daysBetween(a, d) / span * 100)).toFixed(2);
  const end = p.deliveredDate || p.targetDate;
  let note = '';
  if (p.deliveredDate) {
    const late = p.targetDate ? daysBetween(p.targetDate, p.deliveredDate) : null;
    note = `<b class="ok">Delivered ${esc(fmtDate(p.deliveredDate, 'short'))}</b>${late > 0 ? ` <span class="mut">· ${svDays(late)} after the planned date</span>` : late != null ? ' <span class="mut">· on time</span>' : ''}`;
  } else if (p.targetDate) {
    const d = daysBetween(today, p.targetDate);
    note = d < 0 ? `<b class="acc">${svDays(-d)} past the planned delivery</b>` : d === 0 ? '<b>Delivery planned for today</b>' : `<b>${svDays(d)} to delivery</b> <span class="mut">· ${esc(fmtDate(p.targetDate, 'short'))}</span>`;
  } else note = '<span class="mut">Delivery date not set yet</span>';
  const dot = (d, cls, title) => `<i class="sv-dot ${cls}" style="left:${at(d)}%" title="${esc(title)}"></i>`;
  return `<div class="sv-sched">
    <div class="sv-line"><div class="sv-gone" style="width:${at(today < z ? today : z)}%"></div>
      ${work.map(d => dot(d.done ? d.date : d.dueDate, d.done ? 'done' : d.dueDate < today ? 'late' : 'next', `${d.name}: ${d.done ? 'done' : 'due'} ${fmtDate(d.done ? d.date : d.dueDate, 'short')}`)).join('')}
      ${pays.map(x => dot(x.s.dueDate, 'pay ' + (x.a.paid ? 'done' : x.a.overdue ? 'late' : 'next'), `Payment · ${x.s.label}: ${fmtDate(x.s.dueDate, 'short')}`)).join('')}
      ${end ? `<i class="sv-flag ${p.deliveredDate ? 'done' : ''}" style="left:${at(end)}%" title="${p.deliveredDate ? 'Delivered' : 'Planned delivery'}">⚑</i>` : ''}
      <i class="sv-today" style="left:${at(today)}%"><span>Today</span></i></div>
    <div class="sv-ends"><span>${esc(fmtDate(a, 'short'))}</span><span>${esc(fmtDate(z, 'short'))}</span></div>
    <p class="sm">${note}</p>
    <div class="sv-key sm mut"><span><i class="sv-dot done"></i>done</span><span><i class="sv-dot next"></i>coming</span><span><i class="sv-dot late"></i>late</span><span><i class="sv-dot pay next"></i>payment</span><span>⚑ delivery</span></div>
  </div>`;
}

function svTimeline(p, m) {
  const today = todayISO(), ev = [];
  const add = (date, state, title, note) => date && ev.push({ date, state, title, note: note || '' });
  add(p.startDate || p.date, 'done', 'Project started');
  p.updates.filter(u => u.kind !== 'Payment').forEach(u => {
    const s = /^Status → (.+)$/.exec(u.title || '');
    add(u.date, 'done', s ? `Stage: ${SV_STEP[s[1]] || s[1]}` : u.title || u.kind, u.note);
  });
  paymentsSorted(p).forEach(x => add(x.date, 'done pay', `Payment received · ${inr(x.amount)}`));
  p.deliverables.filter(d => d.name).forEach(d => {
    if (d.done) add(d.date, 'done', `Done: ${d.name}`);
    else if (d.dueDate) add(d.dueDate, d.dueDate < today ? 'late' : 'next', d.name, d.dueDate < today ? `${svDays(daysBetween(d.dueDate, today))} late` : 'Expected');
  });
  if (!m.unpriced) p.stages.forEach((s, i) => { const a = m.alloc[i]; if (!a.paid && s.dueDate) add(s.dueDate, a.overdue ? 'late pay' : 'next pay', `Payment due · ${s.label} · ${inr(a.left)}`, a.overdue ? `${svDays(a.late)} overdue` : ''); });
  if (p.targetDate && !p.deliveredDate) add(p.targetDate, p.targetDate < today ? 'late' : 'next', 'Planned delivery', p.targetDate < today ? `${svDays(daysBetween(p.targetDate, today))} late` : '');
  if (p.deliveredDate && !p.updates.some(u => u.title === 'Status → Delivered')) add(p.deliveredDate, 'done', 'Delivered');
  if (!ev.length) return '';
  ev.sort((x, y) => x.date.localeCompare(y.date) || (x.state.startsWith('done') ? -1 : 1));
  const cut = ev.findIndex(e => e.date > today || (e.date === today && !e.state.startsWith('done')));
  const row = e => `<li class="${e.state}"><i></i><div><span class="mut sm">${esc(fmtDate(e.date, 'short'))}</span><b>${esc(e.title)}</b>${e.note ? `<span class="sm ${e.state.startsWith('late') ? 'acc' : 'mut'}">${esc(e.note)}</span>` : ''}</div></li>`;
  const past = cut < 0 ? ev : ev.slice(0, cut), next = cut < 0 ? [] : ev.slice(cut);
  return `<ol class="sv-tl">${past.map(row).join('')}<li class="today"><i></i><div><b>Today · ${esc(fmtDate(today, 'short'))}</b></div></li>${next.map(row).join('')}</ol>`;
}

function svPayments(p, m) {
  if (m.unpriced) return '<p class="mut sm">The fee is not fixed yet. Payments show here once the quotation is agreed.</p>';
  const pc = m.total ? Math.min(100, Math.round(m.received / m.total * 100)) : 0;
  return `<div class="po-kpis"><div><span>Total</span><b>${inr(m.total)}</b></div><div><span>Paid</span><b class="ok">${inr(m.received)}</b></div><div><span>Balance</span><b class="${m.overdue ? 'acc' : ''}">${inr(Math.max(0, m.balance))}</b></div></div>
    <div class="sv-paybar" title="${pc}% paid">${p.stages.map((s, i) => { const a = m.alloc[i]; return `<div style="flex:${Math.max(1, a.due)}" class="${a.paid ? 'paid' : a.overdue ? 'late' : ''}"><i style="width:${a.due ? Math.min(100, a.got / a.due * 100) : 0}%"></i></div>`; }).join('')}</div>
    <div class="dls2">${p.stages.map((s, i) => `<div class="dl-r"><span class="stage-n">${i + 1}</span><div class="grow"><b>${esc(s.label)}</b> <span class="mut sm">${inr(m.alloc[i].due)}${s.dueDate && !m.alloc[i].paid ? ' · pay by ' + esc(fmtDate(s.dueDate, 'short')) : ''}</span></div>${stagePill(m.alloc[i])}</div>`).join('')}</div>`;
}

function svWork(p) {
  const today = todayISO(), stage = id => (p.stages.find(s => s.id === id) || {}).label || '';
  const dl = p.deliverables.filter(d => d.name);
  if (!dl.length) return '';
  return `<div class="dls2">${dl.map(d => {
    const late = !d.done && d.dueDate && d.dueDate < today;
    const pill = d.done ? `<span class="spill s-completed">Done${d.date ? ' ' + esc(fmtDate(d.date, 'short')) : ''}</span>`
      : late ? `<span class="spill s-late">${svDays(daysBetween(d.dueDate, today))} late</span>`
      : d.dueDate ? `<span class="spill">By ${esc(fmtDate(d.dueDate, 'short'))}</span>` : '<span class="spill">Coming up</span>';
    return `<div class="dl-r ${d.done ? 'done' : ''}"><span>${d.done ? '✓' : late ? '!' : '○'}</span><div class="grow">${esc(d.name)}${stage(d.stageId) ? ` <span class="mut sm">· ${esc(stage(d.stageId))}</span>` : ''}</div>${pill}</div>`;
  }).join('')}</div>`;
}

function svDelays(p) {
  const x = (p.extensions || []).filter(e => e.to);
  if (!x.length) return '';
  return `<section class="card"><div class="card-h"><h3>Delays &amp; new dates</h3><span class="mut sm">${x.length} change${x.length > 1 ? 's' : ''}</span></div>
    <div class="dls2">${[...x].reverse().map(e => { const d = e.from ? daysBetween(e.from, e.to) : null; return `<div class="dl-r"><div class="grow"><b>${esc(e.label)}</b><div class="sm">${e.from ? `<s class="mut">${esc(fmtDate(e.from, 'short'))}</s> → ` : ''}<b>${esc(fmtDate(e.to, 'short'))}</b>${d ? ` <span class="${d > 0 ? 'acc' : 'ok'}">(${d > 0 ? '+' : ''}${svDays(d)})</span>` : ''}</div></div><span class="mut sm">${e.byClient ? 'at your request' : 'rescheduled'} · ${esc(fmtDate(e.date, 'short'))}</span></div>`; }).join('')}</div></section>`;
}

/* everything visual about one project; used by the status link and inside a client's login */
function statusVisual(p, afterHero = '') {
  const m = money(p), [hc, ht] = svHealth(p, m), w = workPct(p);
  const pc = m.unpriced ? null : m.total ? Math.min(100, Math.round(m.received / m.total * 100)) : 0;
  const done = p.deliverables.filter(d => d.name && d.done).length, all = p.deliverables.filter(d => d.name).length;
  const sched = svSchedule(p, m), tl = svTimeline(p, m), work = svWork(p);
  return `<section class="card sv-hero">
      <div class="card-h"><div><h3>${esc(p.title)}</h3><div class="mut sm">${esc(p.no)}</div></div><span class="sv-health ${hc}">${esc(ht)}</span></div>
      <div class="sv-rings">${svRing(w, 'Work', all ? `${done} of ${all} done` : esc(SV_STEP[p.status] || p.status), 'work')}
        ${pc == null ? '<div class="sv-ring off"><div class="sv-nofee">₹</div><div><b>Payments</b><span>Fee not fixed yet</span></div></div>' : svRing(pc, 'Paid', `${inr(m.received)} of ${inr(m.total)}`, 'pay')}</div>
      ${svJourney(p)}
    </section>
    ${afterHero}
    ${sched ? `<section class="card"><div class="card-h"><h3>Schedule</h3></div>${sched}</section>` : ''}
    ${tl ? `<section class="card"><div class="card-h"><h3>Timeline</h3><span class="mut sm">Done · today · coming up</span></div>${tl}</section>` : ''}
    <section class="card"><div class="card-h"><h3>Payments</h3>${pc != null ? `<span class="mut sm">${pc}% paid</span>` : ''}</div>${svPayments(p, m)}</section>
    ${work ? `<section class="card"><div class="card-h"><h3>Work &amp; deliveries</h3><span class="mut sm">${done} of ${all} done</span></div>${work}</section>` : ''}
    ${svDelays(p)}`;
}

/* ---------- the page behind a status link ---------- */
let svTimer = 0, svSig = '';
async function bootStatus() {
  document.body.classList.add('gated');
  const root = $('#auth-root') || document.body.appendChild(Object.assign(document.createElement('div'), { id: 'auth-root' }));
  const code = (location.hash.match(/^#\/status\/([0-9a-f]{32})/) || [])[1];
  Store.save = () => {};                              // this page never writes over the data saved in this browser
  window.addEventListener('hashchange', () => location.reload());
  root.onclick = portalClick;
  $('#modal-root').onclick = e => { if (e.target.closest('[data-act="modal-close"]') || e.target.dataset.act === 'modal-close-bg') closeModal(); };
  window.addEventListener('resize', fitDocView);
  if (!code) { root.innerHTML = '<div class="auth"><h2>Link not complete</h2><p>Copy the whole link from the message and open it again.</p></div>'; return; }
  root.innerHTML = '<p class="portal-wait">Loading your project…</p>';
  const load = async quiet => {
    try {
      const r = await api('/status', { code });
      const sig = JSON.stringify(r.data);
      if (sig === svSig && $('.portal')) return;
      svSig = sig;
      Store.data = migrate(r.data); S = Store.data;
      document.documentElement.style.setProperty('--acc', S.profile.accent || '#e53935');
      if (!$('#doc-view')) renderStatusPage(r.updated);
    } catch (e) {
      if (!quiet || e.status === 410) root.innerHTML = `<div class="auth"><h2>${e.status === 410 ? 'Link not active' : 'Could not load'}</h2><p>${esc(e.message)}</p>${e.status === 410 ? '' : '<button class="btn pri" data-portal="reload">Try again</button>'}</div>`;
    }
  };
  await load(false);
  clearInterval(svTimer);
  svTimer = setInterval(() => { if (document.visibilityState === 'visible') load(true); }, 60000);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') load(true); });
}

function renderStatusPage(updated) {
  const pr = S.profile, p = S.projects[0], c = S.clients[0] || {};
  if (!p) return;
  document.title = `${p.title} · status`;
  const wa = waNumber(pr.phone);
  document.body.classList.add('fo-page');
  $('#auth-root').innerHTML = `<div class="portal dk">
    <header class="po-h po-bar"><div class="sv-brand">${pr.logo ? `<img src="${esc(pr.logo)}" alt="">` : `<span class="brand-mark">${esc(initials(pr.studio || pr.name))}</span>`}<div><b>${esc(pr.studio || pr.name)}</b><div class="mut sm">Project status${c.company || c.name ? ' · ' + esc(c.company || c.name) : ''}</div></div></div>
      <span class="po-date">${esc(fmtDate(todayISO()))}</span>
      <span class="sv-live sm"><i></i>Live</span></header>
    ${portalProject(p)}
    <section class="card"><div class="card-h"><h3>Questions?</h3></div><p class="sm">${esc(pr.name)}</p>
      <div class="acts">${wa ? `<a class="btn sm pri" href="https://wa.me/${wa}" target="_blank" rel="noopener">WhatsApp</a>` : ''}${pr.email ? `<a class="btn sm" href="mailto:${esc(pr.email)}">Email</a>` : ''}</div>
      ${updated ? `<p class="mut sm">Last updated ${esc(bkWhen(updated))}. This page refreshes on its own.</p>` : ''}</section>
  </div>`;
  mountPortalFolios();
}

/* ---------- the client's files as 3D folders: live site, editor, quotation, bills, invoice ---------- */
function portalDocs(p) {
  const m = money(p), h = p.hosting || {}, out = [];
  if (m.unpriced) return out;
  out.push({ kind: 'quote', name: 'Quotation', meta: p.no, stage: '' });
  p.stages.forEach((s, i) => { if (s.billDate || m.alloc[i].got > 0) out.push({ kind: 'bill', name: `Bill ${i + 1}`, meta: s.label, a: m.alloc[i], stage: s.id }); });
  if (p.invoiceDate || m.balance <= 0) out.push({ kind: 'invoice', name: 'Invoice', meta: p.no, stage: '' });
  if (h.include && (h.domains || []).length) out.push({ kind: 'hosting', name: 'Domain & hosting', meta: `${h.domains.length} domain${h.domains.length > 1 ? 's' : ''}`, stage: '' });
  return out;
}
function portalFiles(p) {
  const nd = portalDocs(p).length, nl = folioLinkItems(p).length;
  if (!nd && !nl) return '';
  return `<section class="fo-dark fo-wrap po-files"><div class="fo-head"><div><h3>Your files</h3><span>Swipe or use the arrows · tap the open folder to view it</span></div>
      <div class="fo-pills">${nl ? `<span>${Folio.icon('site')}Sites (${nl})</span>` : ''}${nd ? `<span>${Folio.icon('doc')}Documents (${nd})</span>` : ''}</div></div>
    <div class="po-folio" data-p="${esc(p.id)}"></div></section>`;
}
function portalOpenDoc(p, kind, stage) {
  openDocView(kind === 'bill' ? buildBill(p, stage) : kind === 'invoice' ? buildInvoice(p) : kind === 'hosting' ? buildHostingSheet(p) : buildQuotation(p));
}
function mountPortalFolios() {
  if (!window.Folio) return;
  $$('.po-folio').forEach(el => {
    const p = projectById(el.dataset.p); if (!p) return;
    const items = [...folioLinkItems(p), ...portalDocs(p).map(d => folioDocItem(p, d, { stage: d.stage }))];
    Folio.mount(el, items, {
      key: 'po-' + p.id, label: 'Your files',
      detail: it => it.kind === 'doc'
        ? folioDocDetail(p, it, `<button class="fd-btn solid" data-portal="doc" data-p="${esc(p.id)}" data-kind="${it.docKind}" data-stage="${esc(it.stage)}">Open ${esc(it.title)}</button>`)
        : folioSiteDetail(it),
      onOpen: it => it.url ? window.open(it.url, '_blank', 'noopener') : portalOpenDoc(p, it.docKind, it.stage)
    });
  });
}

/* ---------- owner: the link card in a project's Tracking tab ---------- */
function secStatusLink(p) {
  const c = clientOf(p), who = esc((c.name || c.company || 'the client').split(' ')[0]);
  const head = '<div class="card-h"><h3>Client status link</h3><span class="mut sm">Live page · no sign-in</span></div>';
  if (cloudMode() !== 'owner') return `<section class="card">${head}<p class="mut sm">Sign in to make a live status link for ${who}.</p></section>`;
  if (!p.statusKey) return `<section class="card">${head}<p class="sm">One private link where ${who} sees the work progress, stages, payments, delivery dates and delays as a visual timeline. It updates when you change this project.</p>
    <div class="acts">${btn('Create status link', 'status-create', '', 'sm pri')}</div></section>`;
  return `<section class="card">${head}
    <div class="bk-row"><input class="grow" id="status-link" readonly value="${esc(statusUrl(p))}" onclick="this.select()"></div>
    <div class="acts">${btn('Copy', 'status-copy', '', 'sm pri')}${btn('WhatsApp', 'status-wa', '', 'sm')}<a class="btn sm" href="${esc(statusUrl(p))}" target="_blank" rel="noopener">Preview ↗</a>${btn('New link', 'status-new', '', 'sm ghost')}${btn('Turn off', 'status-off', '', 'sm ghost warn')}</div>
    <p class="mut sm">Anyone with this link can see this project’s progress and payments, but nothing else. Your edits appear on it a few seconds after they sync. <b>New link</b> stops the old one.</p></section>`;
}

function statusAction(act, a, p) {
  if (!act.startsWith('status-') || !p) return false;
  const newKey = () => toHex(crypto.getRandomValues(new Uint8Array(16)));
  switch (act) {
    case 'status-create': p.statusKey = newKey(); committed('p'); rerenderView(); toast('Status link ready'); break;
    case 'status-new': if (!confirm('Make a new link? The old link stops working.')) break; p.statusKey = newKey(); committed('p'); rerenderView(); toast('New link made. Send it again.'); break;
    case 'status-off': if (!confirm('Turn off the status link? It stops working right away.')) break; delete p.statusKey; committed('p'); rerenderView(); toast('Status link turned off'); break;
    case 'status-copy': navigator.clipboard.writeText(statusUrl(p)).then(() => toast('Link copied'), () => { $('#status-link').select(); toast('Select and copy the link', 'err'); }); break;
    case 'status-wa': {
      const c = clientOf(p);
      const text = `Hi ${(c.name || c.company || '').split(' ')[0]},\n\nHere is your live page for ${p.title}:\n${statusUrl(p)}\n\nIt shows the work done, what comes next, delivery dates and payments, and it updates as the work moves. Save it to check anytime.\n\n${S.profile.name}`;
      window.open(`https://wa.me/${waNumber(c.whatsapp || c.phone || '')}?text=${encodeURIComponent(text)}`, '_blank', 'noopener');
      break;
    }
  }
  return true;
}
