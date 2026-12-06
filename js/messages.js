/* Studio Desk — messages to clients (WhatsApp / email), PDF files, timers and date changes.
   Nothing is sent by itself: the app writes the message and opens WhatsApp or email with it ready. */

const MSG_DOCS = [['none', 'No file'], ['quote', 'Quotation'], ['bill', 'Bill for the stage'], ['invoice', 'Invoice'], ['hosting', 'Domain & hosting sheet']];
const MSG_LINKS = [['none', 'No links'], ['preview', 'Dummy / preview links'], ['final', 'Live site & handover links'], ['all', 'All links']];
const MSG_WAIT = [['', 'Nothing (just information)'], ['reply', 'A reply from the client'], ['payment', 'A payment']];
const MSG_FIELDS = ['client', 'company', 'project', 'no', 'stage', 'stageno', 'plan', 'amount', 'total', 'received', 'balance', 'due', 'links', 'file', 'deliverables', 'item', 'upi', 'lastpaid', 'lastpaiddate', 'myname', 'studio', 'statuslink'];

const tplById = id => S.templates.find(t => t.id === id) || S.templates[0];

/* ---------- filling a template ---------- */
function msgSpec(p, d) {
  if (d.doc === 'quote') return buildQuotation(p);
  if (d.doc === 'bill') return buildBill(p, d.stageId);
  if (d.doc === 'invoice') return buildInvoice(p);
  if (d.doc === 'hosting') return buildHostingSheet(p);
  return null;
}
const safeName = s => String(s || 'document').replace(/[\\/:*?"<>|]/g, '-');

function linksFor(p, d) {
  const picked = p.links.filter(l => l.url && d.linkIds.includes(l.id)).map(l => `${l.kind}: ${l.url}`);
  if (d.extraUrl) picked.push(`${d.extraLabel || 'Link'}: ${d.extraUrl}`);
  return picked.join('\n');
}

function msgContext(p, d) {
  const c = clientOf(p), pr = S.profile, m = money(p);
  const si = p.stages.findIndex(s => s.id === d.stageId);
  const st = p.stages[si], al = si >= 0 ? m.alloc[si] : null;
  const pays = paymentsSorted(p), last = pays[pays.length - 1];
  const dls = p.deliverables.filter(x => x.stageId === d.stageId && x.name);
  const spec = msgSpec(p, d);
  const pre = dls.filter(x => x.timing === 'before'), post = dls.filter(x => x.timing !== 'before'), li = a => a.map(x => '• ' + x.name).join('\n');
  const plan = st && p.stages.length > 1 ? `Payment plan · stage ${si + 1} of ${p.stages.length}:\n` + p.stages.map((s, i) => `${i + 1}. ${s.label} · ${num(s.pct)}%${m.total > 0 ? ' · ' + inr(m.alloc[i].due) : ''}${i === si ? '  ← this bill' : m.alloc[i].paid ? '  ✓ paid' : ''}`).join('\n') + `` + (m.total > 0 ? `\nTotal ${inr(m.total)} · received so far ${inr(m.received)}` : '') : '';
  return {
    client: (c.name || c.company || '').trim().split(/\s+/)[0] || 'there',
    company: c.company || c.name || '',
    project: p.title || '',
    no: p.no || '',
    stage: st ? st.label : '',
    amount: al ? inr(al.left > 0 ? al.left : al.due) : inr(m.balance),
    total: m.unpriced ? 'to be confirmed' : inr(m.total) + (m.hasTbd ? ' + extras' : ''),
    received: inr(m.received),
    balance: inr(Math.max(0, m.balance)),
    due: d.due ? fmtDate(d.due) : '',
    links: linksFor(p, d),
    file: spec ? safeName(spec.filename) + '.pdf' : '',
    deliverables: pre.length && post.length ? `Delivered before this payment:\n${li(pre)}\n\nWork after this payment:\n${li(post)}` : pre.length ? 'Delivered before this payment:\n' + li(pre) : post.length ? 'Work after this payment:\n' + li(post) : '',
    plan,
    stageno: st ? `${si + 1} of ${p.stages.length}` : '',
    item: d.item || (st ? st.label : p.title || ''),
    upi: pr.upi || '',
    lastpaid: last ? inr(last.amount) : '',
    lastpaiddate: last ? fmtDate(last.date) : '',
    myname: pr.name || '',
    studio: pr.studio || '',
    statuslink: p.statusKey && window.SD_API ? statusUrl(p) : '[make the status link under Tracking first]'
  };
}

function fillMsg(text, p, d) {
  const ctx = msgContext(p, d);
  /* a template line like "UPI: {upi}" is left out when its value is empty */
  const out = String(text || '').split('\n').map(line => {
    let empty = false;
    const res = line.replace(/\{(\w+)\}/g, (s, k) => { if (!(k in ctx)) return s; if (!ctx[k]) empty = true; return ctx[k]; });
    return empty && /:\s*$/.test(res) ? null : res;
  }).filter(l => l != null).join('\n').replace(/\n{3,}/g, '\n\n').trim();
  /* links picked in the window still go in when the template has no {links} spot: just above the sign-off */
  if (ctx.links && !/\{links\}/.test(text)) {
    const parts = out.split('\n\n');
    parts.splice(Math.max(1, parts.length - 1), 0, ctx.links);
    return parts.join('\n\n');
  }
  return out;
}

/* ---------- which message fits the project right now ---------- */
function guessTemplate(p) {
  const m = money(p), nd = nextDue(p, m);
  const sent = id => p.messages.some(x => x.templateId === id);
  if (['Lead', 'Negotiating', 'Quoted'].includes(p.status) && !m.received) return sent('t-quote') ? 't-dummy' : 't-quote';
  if (p.status === 'Dummy delivered' && !m.received) return m.unpriced || !sent('t-quote') ? 't-quote' : 't-bill';
  if (m.total > 0 && m.balance <= 0) return 't-invoice';
  if (['Delivered', 'Completed'].includes(p.status) && !sent('t-delivery')) return 't-delivery';
  if (nd) return nd.a.overdue ? 't-reminder' : 't-bill';
  return 't-quote';
}

function linkPick(p, mode) {
  const preview = ['Dummy / preview', 'Design file'], final = ['Live site', 'Editor panel', 'Repository', 'Drive / assets'];
  return p.links.filter(l => l.url && (mode === 'all' || (mode === 'preview' && preview.includes(l.kind)) || (mode === 'final' && final.includes(l.kind)))).map(l => l.id);
}

function addDays(iso, n) { const d = new Date(iso + 'T00:00:00'); d.setDate(d.getDate() + n); return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10); }

function dueFor(p, tpl, stageId) {
  if (!tpl.wait) return '';
  const st = p.stages.find(s => s.id === stageId);
  if (tpl.wait === 'payment' && st && st.dueDate && st.dueDate >= todayISO()) return st.dueDate;
  return addDays(todayISO(), Math.max(0, num(tpl.dueDays) || 0));
}

/* ---------- the send window ---------- */
function openSend(p, o = {}) {
  const c = clientOf(p), m = money(p), nd = nextDue(p, m);
  const tpl = tplById(o.templateId || guessTemplate(p));
  const stageId = o.stageId || nd?.s.id || p.stages[p.stages.length - 1]?.id || '';
  UI.draft = {
    _msg: true, pid: p.id, templateId: tpl.id, stageId,
    channel: o.channel || ((c.whatsapp || c.phone || c.phone2) || !c.email ? 'whatsapp' : 'email'),
    doc: o.doc || tpl.doc || 'none',
    linkIds: linkPick(p, tpl.links), extraUrl: '', extraLabel: '',
    due: o.due != null ? o.due : dueFor(p, tpl, stageId),
    item: o.item || '',
    wa: c.whatsapp || c.phone || c.phone2 || '', email: c.email || '',
    subject: '', text: '', edited: false, subjectEdited: false,
    when: 'now', sendAt: '', remindId: ''
  };
  renderSendModal();
}

function applyTemplate(d) {
  const p = projectById(d.pid), tpl = tplById(d.templateId);
  d.doc = tpl.doc || 'none';
  d.linkIds = linkPick(p, tpl.links);
  d.due = dueFor(p, tpl, d.stageId);
  d.edited = false; d.subjectEdited = false;
}

const canShareFiles = () => { try { return !!(navigator.canShare && navigator.canShare({ files: [new File(['x'], 'x.pdf', { type: 'application/pdf' })] })); } catch (e) { return false; } };

function renderSendModal() {
  const d = UI.draft, p = projectById(d.pid);
  if (!p) return closeModal();
  const c = clientOf(p), m = money(p), tpl = tplById(d.templateId);
  if (!d.edited) d.text = fillMsg(tpl.text, p, d);
  if (!d.subjectEdited) d.subject = fillMsg(tpl.subject || '{project}', p, d);
  const wa = d.channel === 'whatsapp';
  const spec = d.doc !== 'none' ? msgSpec(p, d) : null;
  const share = canShareFiles();
  const numbers = [...new Set([c.whatsapp, c.phone, c.phone2].filter(Boolean))];
  const stOpts = p.stages.map((s, i) => [s.id, `${i + 1}. ${s.label} · ${m.alloc[i].paid ? 'paid' : inr(m.alloc[i].left) + ' due'}`]);
  const links = p.links.filter(l => l.url);
  const later = d.when === 'later', gmail = !wa && mailReady() && Mail.connected;
  const whenTxt = later && d.sendAt ? whenText(d.sendAt) : '';
  let main, alt = '', hint = '';
  if (wa && later) { main = btn('Schedule reminder', 'msg-remind', '', 'pri'); hint = `At ${whenTxt || 'that time'} ${window.sdNativeReminders ? 'you get a notification' : 'a reminder pops up in Studio Desk (keep it open)'}. Tap it and WhatsApp opens with this message ready — you press send.`; }
  else if (wa) main = btn('Open WhatsApp', 'msg-wa', '', spec && share ? '' : 'pri');
  else if (gmail) { main = btn(later ? 'Schedule email' : 'Send email', 'msg-gsend', '', 'pri'); if (!later) alt = btn('Open email app', 'msg-mail', '', 'ghost'); hint = later ? `Goes out from ${esc(Mail.address)} at ${whenTxt || 'that time'}${spec ? ', PDF attached' : ''}, even if this device is off.` : `Sends from ${esc(Mail.address)}${spec ? ' with the PDF attached' : ''}.`; }
  else if (later) { main = mailReady() ? btn('Connect Gmail first', 'mail-setup', '', 'pri') : ''; hint = mailReady() ? 'To schedule emails, connect your Gmail once under My profile. Then they go out by themselves.' : 'Sign in to schedule emails from your Gmail.'; }
  else { main = btn('Open email app', 'msg-mail', '', spec && share ? '' : 'pri'); alt = btn('Gmail', 'msg-gmail'); if (mailReady() && Mail.loaded) hint = 'Tip: <a href="#/profile" data-act="mail-setup">connect your Gmail</a> to send from here with the PDF attached, and to schedule emails.'; }
  openModal(`<div class="modal-h"><h3>Message ${esc(clientLabel(c))}</h3><button class="ib" data-act="modal-close">×</button></div>
    <div class="modal-b msg-b">
      <div class="msg-top"><div class="seg"><label class="${wa ? 'on' : ''}" data-act="msg-channel" data-v="whatsapp">WhatsApp</label><label class="${!wa ? 'on' : ''}" data-act="msg-channel" data-v="email">Email</label></div>
        <div class="seg"><label class="${!later ? 'on' : ''}" data-act="msg-when" data-v="now">Send now</label><label class="${later ? 'on' : ''}" data-act="msg-when" data-v="later">Send later</label></div>
        ${later ? `<input type="datetime-local" class="msg-at" data-root="draft" data-k="sendAt" data-rrc value="${esc(d.sendAt)}" min="${localStamp(Date.now())}">` : ''}</div>
      <div class="frow">
        ${fld('Message', sel('draft', 'templateId', d.templateId, S.templates.map(t => [t.id, t.name]), { rr: true }), 'grow')}
        ${wa ? fld('WhatsApp number', `<input data-root="draft" data-k="wa" value="${esc(d.wa)}" placeholder="+91 …" list="msg-nums"><datalist id="msg-nums">${numbers.map(n => `<option value="${esc(n)}">`).join('')}</datalist>`)
             : fld('Email', inp('draft', 'email', d.email, { type: 'email', ph: 'client@email.com' }))}
      </div>
      <div class="frow">
        ${p.stages.length ? fld('Stage', sel('draft', 'stageId', d.stageId, stOpts, { rr: true }), 'grow') : ''}
        ${fld('Attach file', sel('draft', 'doc', d.doc, MSG_DOCS, { rr: true }))}
        ${fld(tpl.wait === 'payment' ? 'Pay by' : 'Reply by', inp('draft', 'due', d.due, { type: 'date', rrc: true }))}
      </div>
      <div class="sub-h">Links in the message</div>
      <div class="chips">${links.map(l => `<button class="chip ${d.linkIds.includes(l.id) ? 'on' : ''}" data-act="msg-link" data-id="${l.id}" title="${esc(l.url)}">${esc(l.kind)}</button>`).join('') || '<span class="mut sm">No saved links. Add one below, or save links under Tracking.</span>'}</div>
      <div class="frow tight">${fld('Add a link', inp('draft', 'extraUrl', d.extraUrl, { ph: 'https://…', rrc: true }), 'grow')}${fld('Label', inp('draft', 'extraLabel', d.extraLabel, { ph: 'e.g. Drive folder', rrc: true }))}</div>
      ${!wa ? fld('Subject', inp('draft', 'subject', d.subject)) : ''}
      <label class="fld"><span>Message text ${d.edited ? '<button class="lnkbtn" data-act="msg-reset">Rewrite from template</button>' : '<em class="mut">filled in from the template, edit freely</em>'}</span>
        <textarea data-root="draft" data-k="text" rows="11" class="msg-text">${esc(d.text)}</textarea></label>
      ${spec ? `<div class="msg-file"><span class="pdf-ic">PDF</span><div><b>${esc(safeName(spec.filename))}.pdf</b><div class="mut sm">${gmail ? 'Attached to the email automatically.' : wa && later ? 'When the reminder comes, use Share to send the PDF with the text.' : share && wa && window.SD_APP === 'mac' ? 'Share opens the WhatsApp chat with the text and copies the PDF — press ⌘V in the chat to attach it.' : share && wa && window.SD_APP === 'android' ? 'Share opens the client’s WhatsApp chat with the PDF and the text.' : share ? 'Share sends the PDF and the text together (phone, or Mac Safari).' : `Click <b>Download PDF</b>, then ${wa ? 'drag it into the WhatsApp chat' : 'attach it to the email'}. Browsers can't attach files to ${wa ? 'WhatsApp' : 'email'} links by themselves.`}</div></div></div>` : ''}
      ${hint ? `<div class="msg-hint sm">${hint}</div>` : ''}
    </div>
    <div class="modal-f">
      <div class="acts">${btn('Copy text', 'msg-copy', '', 'ghost')}${later ? '' : btn('Mark as sent', 'msg-mark', '', 'ghost')}</div>
      <div class="acts">
        ${spec && !later && !gmail ? btn('Download PDF', 'msg-pdf') : ''}
        ${spec && share && !later && !gmail ? `<button class="btn pri" data-act="msg-share" id="msg-share">Share PDF + text</button>` : ''}
        ${alt}${main}
      </div>
    </div>`, true);
  if (spec && share && !later && !gmail) preparePdf(d);
}

/* ---------- PDF files (for sharing / downloading without the print dialog) ---------- */
let _pdfLibs = null;
function loadScript(src) {
  return new Promise((res, rej) => { const s = document.createElement('script'); s.src = src; s.onload = res; s.onerror = () => rej(new Error('Could not load the PDF tool. Check the internet connection.')); document.head.appendChild(s); });
}
function pdfLibs() {
  if (window.jspdf && window.html2canvas) return Promise.resolve();
  return _pdfLibs || (_pdfLibs = Promise.all([
    loadScript('https://cdnjs.cloudflare.com/ajax/libs/html2canvas/1.4.1/html2canvas.min.js'),
    loadScript('https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js')
  ]).catch(e => { _pdfLibs = null; throw e; }));
}

async function specToPdfFile(spec, o = {}) {
  await pdfLibs();
  if (document.fonts && document.fonts.ready) await document.fonts.ready;
  const root = $('#pdf-root');
  renderDoc(root, spec);
  try {
    const pdf = new window.jspdf.jsPDF({ unit: 'mm', format: 'a4', compress: true });
    const pages = $$('.doc-page', root);
    for (let i = 0; i < pages.length; i++) {
      const canvas = await window.html2canvas(pages[i], { scale: o.scale || 2, backgroundColor: '#ffffff', logging: false, useCORS: true });
      if (i) pdf.addPage();
      pdf.addImage(canvas.toDataURL('image/jpeg', o.quality || 0.92), 'JPEG', 0, 0, 210, 297);
    }
    return new File([pdf.output('blob')], safeName(spec.filename) + '.pdf', { type: 'application/pdf' });
  } finally { root.innerHTML = ''; }
}

function pdfKey(d) { return [d.pid, d.doc, d.stageId, (projectById(d.pid) || {}).updated].join('|'); }

async function preparePdf(d) {
  const key = pdfKey(d);
  if (d.file && d.fileKey === key) return setShareBtn(d);
  if (d._busy === key) return;
  d._busy = key; d.file = null; setShareBtn(d);
  try {
    const f = await specToPdfFile(msgSpec(projectById(d.pid), d));
    if (pdfKey(d) === key) { d.file = f; d.fileKey = key; }
  } catch (e) { console.error(e); toast(e.message || 'Could not make the PDF', 'err'); }
  finally { if (d._busy === key) d._busy = null; if (UI.draft === d) setShareBtn(d); }
}
function setShareBtn(d) {
  const b = $('#msg-share'); if (!b) return;
  const ready = d.file && d.fileKey === pdfKey(d);
  b.disabled = !ready;
  b.textContent = ready ? 'Share PDF + text' : 'Preparing PDF…';
}

/* ---------- logging what was sent ---------- */
function nowStamp() { const d = new Date(); return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16); }

function logSent(p, d, via, at) {
  const tpl = tplById(d.templateId), spec = d.doc !== 'none' ? msgSpec(p, d) : null;
  const st = p.stages.find(s => s.id === d.stageId);
  const wa = d.channel === 'whatsapp';
  /* an earlier message still waiting on the same stage is now followed up */
  p.messages.forEach(x => { if (x.status === 'Waiting' && x.stageId && x.stageId === d.stageId && x.wait === tpl.wait) x.status = 'Followed up'; });
  p.messages.push({
    id: uid('msg'), at: at || nowStamp(), channel: wa ? 'WhatsApp' : 'Email', via, to: wa ? d.wa : d.email,
    templateId: tpl.id, title: tpl.name, stageId: d.stageId || '', doc: d.doc, file: spec ? safeName(spec.filename) + '.pdf' : '',
    subject: wa ? '' : d.subject, text: d.text, due: tpl.wait ? d.due : '', wait: tpl.wait || '', status: tpl.wait && d.due ? 'Waiting' : 'Sent', doneDate: ''
  });
  if (st && tpl.wait === 'payment' && d.due) {
    if (!st.dueDate) st.dueDate = d.due;
    else if (st.dueDate !== d.due) { logDateChange(p, { kind: 'stage', refId: st.id, label: `Payment: ${st.label}`, from: st.dueDate, to: d.due, by: 'Me', reason: `Set while sending “${tpl.name}”` }); st.dueDate = d.due; }
  }
  if (st && d.doc === 'bill' && !st.billDate) st.billDate = todayISO();
  p.updates.push({ id: uid('up'), date: todayISO(), kind: 'Message', title: `${tpl.name} sent on ${wa ? 'WhatsApp' : 'email'}`, note: [spec ? 'PDF: ' + safeName(spec.filename) : '', tpl.wait && d.due ? `${tpl.wait === 'payment' ? 'pay' : 'reply'} by ${fmtDate(d.due, 'short')}` : ''].filter(Boolean).join(' · ') });
  p.updated = todayISO();
  Store.save(true);
  Folders.saveSent(p, spec, d.file && d.fileKey === pdfKey(d) ? d.file : null);
}

function logDateChange(p, x) {
  p.extensions.push({ id: uid('ex'), date: todayISO(), ...x });
  p.updates.push({ id: uid('up'), date: todayISO(), kind: 'Date change', title: `${x.label}: ${x.from ? fmtDate(x.from, 'short') + ' → ' : ''}${fmtDate(x.to, 'short')}`, note: [x.by === 'Client' ? 'Client asked' : '', x.reason].filter(Boolean).join(' · ') });
}

/* ---------- timers ---------- */
function cdState(due) {
  const ms = new Date(due + 'T23:59:59') - Date.now(), a = Math.abs(ms);
  const d = Math.floor(a / 864e5), h = Math.floor(a % 864e5 / 36e5), mi = Math.floor(a % 36e5 / 6e4);
  const t = d ? `${d}d ${h}h` : h ? `${h}h ${mi}m` : `${mi}m`;
  return { late: ms < 0, soon: ms >= 0 && ms < 2 * 864e5, text: ms < 0 ? `Overdue ${t}` : `${t} left` };
}
function cdHtml(due) {
  if (!due) return '<span class="mut sm">no date</span>';
  const s = cdState(due);
  return `<span class="cd ${s.late ? 'late' : s.soon ? 'soon' : ''}" data-cd="${esc(due)}" title="${esc(fmtDate(due))}">${s.text}</span>`;
}
setInterval(() => $$('.cd[data-cd]').forEach(el => { const s = cdState(el.dataset.cd); el.textContent = s.text; el.classList.toggle('late', s.late); el.classList.toggle('soon', s.soon); }), 30000);

function agoText(at) {
  const ms = Date.now() - new Date(at.length > 10 ? at : at + 'T12:00'), m = Math.floor(ms / 6e4);
  if (m < 60) return m <= 1 ? 'just now' : `${m}m ago`;
  const h = Math.floor(m / 60); if (h < 24) return `${h}h ago`;
  const d = Math.floor(h / 24); return d === 1 ? 'yesterday' : `${d}d ago`;
}

/* A message waiting for a payment is settled once that stage is paid. */
function msgState(p, x) {
  if (x.status === 'Waiting' && x.wait === 'payment' && x.stageId) {
    const i = p.stages.findIndex(s => s.id === x.stageId);
    if (i >= 0 && money(p).alloc[i]?.paid) return 'Paid';
  }
  return x.status;
}

/* Every running clock: replies and payments we wait for, our own submission dates and delivery targets. */
function timerRows() {
  const rows = [];
  S.projects.forEach(p => {
    if (['Cancelled'].includes(p.status)) return;
    const m = money(p);
    const waitingStages = new Set();
    p.messages.forEach(x => {
      if (msgState(p, x) !== 'Waiting' || !x.due) return;
      if (x.stageId) waitingStages.add(x.stageId);
      const st = p.stages.find(s => s.id === x.stageId);
      rows.push({ p, due: x.due, kind: x.wait === 'payment' ? 'Payment' : 'Reply', label: x.title + (st && x.wait === 'payment' ? ` · ${st.label}` : ''), sub: `${x.channel} · sent ${agoText(x.at)}`, msg: x });
    });
    if (isCommitted(p)) p.stages.forEach((s, i) => {
      if (!s.dueDate || m.alloc[i].paid || waitingStages.has(s.id)) return;
      rows.push({ p, due: s.dueDate, kind: 'Payment', label: `${s.label} · ${inr(m.alloc[i].left)}`, sub: 'bill not sent yet', stage: s });
    });
    p.deliverables.forEach(dl => { if (!dl.done && dl.dueDate) rows.push({ p, due: dl.dueDate, kind: 'Submit', label: dl.name, sub: 'your deadline', dl }); });
    if (p.targetDate && !p.deliveredDate && !['Delivered', 'Completed'].includes(p.status)) rows.push({ p, due: p.targetDate, kind: 'Delivery', label: 'Project delivery target', sub: 'your deadline', target: true });
  });
  return rows.sort((a, b) => a.due.localeCompare(b.due));
}

function timerRowHtml(r) {
  const pid = `data-pid="${r.p.id}"`;
  const acts = r.msg ? btn('Follow up', 'msg-follow', `${pid} data-id="${r.msg.id}"`, 'sm') + btn('Done', 'msg-done', `${pid} data-id="${r.msg.id}"`, 'sm ghost')
    : r.stage ? btn('Send bill', 'msg-open', `${pid} data-stage="${r.stage.id}" data-template="t-bill"`, 'sm')
    : '';
  const ref = r.msg?.stageId || r.stage?.id || '';
  const dateBtn = r.dl ? `data-kind="deliverable" data-ref="${r.dl.id}"` : r.target ? 'data-kind="project"' : ref ? `data-kind="stage" data-ref="${ref}"` : '';
  return `<div class="tm-r" data-href="#/project/${r.p.id}">
    <span class="tm-k k-${r.kind.toLowerCase()}">${esc(r.kind)}</span>
    <div class="grow"><b>${esc(clientLabel(clientOf(r.p)))}</b> <span class="sm">${esc(r.label)}</span><div class="mut sm">${esc(r.sub)} · ${esc(fmtDate(r.due, 'short'))}</div></div>
    ${cdHtml(r.due)}
    <div class="acts">${acts}${dateBtn ? btn('Change date', 'date-change', `${pid} ${dateBtn}`, 'sm ghost') : ''}</div>
  </div>`;
}

/* ---------- tracking tab section ---------- */
function secMessages(p) {
  const m = money(p);
  const msgs = [...p.messages].sort((a, b) => b.at.localeCompare(a.at));
  const pid = `data-pid="${p.id}"`;
  const stageRows = p.stages.map((s, i) => {
    const al = m.alloc[i];
    const w = p.messages.filter(x => x.stageId === s.id && msgState(p, x) === 'Waiting').pop();
    return `<div class="dl-r"><span class="stage-n">${i + 1}</span>
      <div class="grow"><b>${esc(s.label)}</b> <span class="mut sm">${inr(al.due)}</span><div class="mut sm">${w ? `${esc(w.title)} sent ${esc(agoText(w.at))}` : al.paid ? '' : 'no bill sent yet'}</div></div>
      ${al.paid ? stagePill(al) : s.dueDate ? cdHtml(s.dueDate) : '<span class="mut sm">no pay-by date</span>'}
      <div class="acts">${al.paid ? '' : btn(w ? 'Remind' : 'Send bill', 'msg-open', `${pid} data-stage="${s.id}" data-template="${w || al.overdue ? 't-reminder' : 't-bill'}"`, 'sm')}${al.paid ? '' : btn(s.dueDate ? 'Change date' : 'Set date', 'date-change', `${pid} data-kind="stage" data-ref="${s.id}"`, 'sm ghost')}</div></div>`;
  }).join('');
  const dlRows = p.deliverables.map(dl => `<div class="dl-r ${dl.done ? 'done' : ''}"><span class="tm-k k-submit">${dl.done ? '✓' : 'Submit'}</span>
      <div class="grow">${esc(dl.name || 'Deliverable')}${dl.done && dl.date ? ` <span class="mut sm">done ${esc(fmtDate(dl.date, 'short'))}</span>` : ''}</div>
      ${dl.done ? '' : dl.dueDate ? cdHtml(dl.dueDate) : '<span class="mut sm">no date</span>'}
      <div class="acts">${dl.done ? '' : btn(dl.dueDate ? 'Change date' : 'Set date', 'date-change', `${pid} data-kind="deliverable" data-ref="${dl.id}"`, 'sm ghost')}</div></div>`).join('');
  const target = `<div class="dl-r"><span class="tm-k k-delivery">Delivery</span><div class="grow">Project delivery target</div>
      ${p.deliveredDate ? `<span class="spill s-completed">Delivered ${esc(fmtDate(p.deliveredDate, 'short'))}</span>` : p.targetDate ? cdHtml(p.targetDate) : '<span class="mut sm">no date</span>'}
      <div class="acts">${p.deliveredDate ? '' : btn(p.targetDate ? 'Change date' : 'Set date', 'date-change', `${pid} data-kind="project"`, 'sm ghost')}</div></div>`;
  return `<section class="card" id="sec-messages"><div class="card-h"><h3>Messages &amp; deadlines</h3>${btn('Send message', 'msg-open', pid, 'sm pri')}</div>
    <div class="sub-h">Payment stages · pay-by dates</div><div class="dls2">${stageRows || '<p class="mut sm">No payment stages.</p>'}</div>
    <div class="sub-h">Your submission dates</div><div class="dls2">${dlRows}${target}</div>
    <div class="sub-h">Sent messages <span class="mut">${msgs.length}</span></div>
    ${msgs.length ? `<div class="msgs">${msgs.map(x => msgRowHtml(p, x)).join('')}</div>` : '<p class="mut sm">Nothing sent yet. Messages you send from here are logged with their date and timer.</p>'}
    ${p.extensions.length ? `<div class="sub-h">Date changes <span class="mut">${p.extensions.length}</span></div>
      <div class="exts">${[...p.extensions].reverse().map(x => `<div class="ext-r sm"><span class="mut">${esc(fmtDate(x.date, 'short'))}</span><b>${esc(x.label)}</b><span>${x.from ? `${esc(fmtDate(x.from, 'short'))} → ` : ''}<b>${esc(fmtDate(x.to, 'short'))}</b>${x.from && x.to ? ` <span class="mut">(${daysBetween(x.from, x.to) > 0 ? '+' : ''}${daysBetween(x.from, x.to)}d)</span>` : ''}</span><span class="mut">${esc([x.by === 'Client' ? 'client asked' : 'my change', x.reason].filter(Boolean).join(' · '))}</span></div>`).join('')}</div>` : ''}
  </section>`;
}

function msgRowHtml(p, x, showClient) {
  const st = p.stages.find(s => s.id === x.stageId);
  const state = msgState(p, x);
  const pid = `data-pid="${p.id}"`;
  const pill = state === 'Waiting' ? cdHtml(x.due) : state === 'Paid' ? '<span class="spill s-completed">Paid</span>' : state === 'Done' ? `<span class="spill s-completed">Done${x.doneDate ? ' ' + esc(fmtDate(x.doneDate, 'short')) : ''}</span>` : `<span class="spill">${esc(state)}</span>`;
  return `<details class="msg-r"><summary>
      <span class="ch ${x.channel === 'WhatsApp' ? 'wa' : 'em'}">${x.channel === 'WhatsApp' ? 'WA' : '@'}</span>
      <div class="grow">${showClient ? `<b>${esc(clientLabel(clientOf(p)))}</b> · ` : ''}<b>${esc(x.title)}</b>${st ? ` <span class="mut sm">· ${esc(st.label)}</span>` : ''}
        <div class="mut sm">${esc(x.at.replace('T', ' · '))} · ${esc(agoText(x.at))}${x.to ? ' · to ' + esc(x.to) : ''}${x.file ? ' · ' + esc(x.file) : ''}</div></div>
      ${pill}
    </summary>
    <div class="msg-body"><pre>${esc(x.text)}</pre>
      <div class="acts">${state === 'Waiting' ? btn('Follow up', 'msg-follow', `${pid} data-id="${x.id}"`, 'sm') + btn('Mark done (client replied / paid)', 'msg-done', `${pid} data-id="${x.id}"`, 'sm') : ''}
        ${state === 'Waiting' && x.stageId ? btn('Change date', 'date-change', `${pid} data-kind="stage" data-ref="${x.stageId}"`, 'sm ghost') : ''}
        ${btn('Send again', 'msg-again', `${pid} data-id="${x.id}"`, 'sm ghost')}${btn('Delete from log', 'msg-del', `${pid} data-id="${x.id}"`, 'sm ghost warn')}</div></div>
  </details>`;
}

/* ---------- change a date (extension) ---------- */
function openDateChange(p, kind, refId) {
  let label = '', from = '';
  if (kind === 'stage') { const s = p.stages.find(x => x.id === refId); if (!s) return; label = `Payment: ${s.label}`; from = s.dueDate || ''; }
  else if (kind === 'deliverable') { const dl = p.deliverables.find(x => x.id === refId); if (!dl) return; label = `Submit: ${dl.name || 'deliverable'}`; from = dl.dueDate || ''; }
  else { label = 'Project delivery'; from = p.targetDate || ''; }
  UI.draft = { _ext: true, pid: p.id, kind, refId: refId || '', label, from, to: from ? addDays(from, 7) : addDays(todayISO(), 7), by: from ? 'Client' : 'Me', reason: '' };
  renderDateModal();
}
function renderDateModal() {
  const d = UI.draft;
  openModal(`<div class="modal-h"><h3>${d.from ? 'Change date' : 'Set date'}</h3><button class="ib" data-act="modal-close">×</button></div>
    <div class="modal-b">
      <p><b>${esc(d.label)}</b>${d.from ? `<br><span class="mut sm">Current date ${esc(fmtDate(d.from))}</span>` : ''}</p>
      <div class="frow">${fld('New date', inp('draft', 'to', d.to, { type: 'date' }))}
        ${d.from ? fld('Asked by', sel('draft', 'by', d.by, [['Client', 'Client asked for more time'], ['Me', 'My change']])) : ''}</div>
      ${d.from ? fld('Reason (optional)', inp('draft', 'reason', d.reason, { ph: 'e.g. waiting for photos, salary date, travelling' })) : ''}
      <p class="mut sm">Any timer for this item restarts from the new date. ${d.from ? 'The change is kept in the project history.' : ''}</p>
    </div>
    <div class="modal-f"><span></span><div class="acts">${btn('Cancel', 'modal-close')}${btn('Save &amp; message client', 'ext-save-msg')}${btn('Save', 'ext-save', '', 'pri')}</div></div>`);
}
function saveDateChange() {
  const d = UI.draft, p = projectById(d.pid);
  if (!p || !d.to) { toast('Pick a date', 'err'); return null; }
  if (d.kind === 'stage') { const s = p.stages.find(x => x.id === d.refId); s.dueDate = d.to; p.messages.forEach(x => { if (x.stageId === s.id && x.status === 'Waiting') x.due = d.to; }); }
  else if (d.kind === 'deliverable') p.deliverables.find(x => x.id === d.refId).dueDate = d.to;
  else p.targetDate = d.to;
  if (d.from !== d.to) logDateChange(p, { kind: d.kind, refId: d.refId, label: d.label, from: d.from, to: d.to, by: d.from ? d.by : 'Me', reason: d.reason.trim() });
  p.updated = todayISO();
  Store.save(true);
  return { p, d };
}

/* ---------- Messages page ---------- */
function vMessages() {
  const rows = timerRows();
  const all = S.projects.flatMap(p => p.messages.map(x => ({ p, x }))).sort((a, b) => b.x.at.localeCompare(a.x.at));
  const late = rows.filter(r => cdState(r.due).late).length;
  const sched = typeof scheduledAll === 'function' ? scheduledAll().length : 0;
  const tabs = [['timers', 'Follow-ups', rows.length], ['scheduled', 'Scheduled', sched], ['sent', 'Sent', all.length], ['templates', 'Templates', S.templates.length]];
  if (!tabs.some(t => t[0] === UI.mtab)) UI.mtab = 'timers';
  const body = {
    timers: () => `<section class="card"><div class="card-h"><h3>Follow-ups</h3><span class="mut sm">Waiting on clients, and your own deadlines</span></div>
      ${rows.length ? `<div class="tms">${rows.map(timerRowHtml).join('')}</div>` : '<p class="mut sm">No running timers. Send a bill or set a date on a project to start one.</p>'}</section>`,
    scheduled: () => secScheduled() || '<section class="card"><p class="mut sm">Nothing scheduled. Choose <b>Send later</b> when you send a message.</p></section>',
    sent: () => `<section class="card"><div class="card-h"><h3>Sent messages</h3></div>
      ${all.length ? `<div class="msgs">${all.map(r => msgRowHtml(r.p, r.x, true)).join('')}</div>` : '<p class="mut sm">Open a project and click <b>Send</b>.</p>'}</section>`,
    templates: () => `<section class="card"><div class="card-h"><h3>Message templates</h3><div class="acts">${btn('+ New template', 'tpl-add', '', 'sm')}${btn('Restore defaults', 'tpl-reset', '', 'sm ghost')}</div></div>
      <p class="mut sm">Words in braces are filled in for each client: ${MSG_FIELDS.map(f => `<code>{${f}}</code>`).join(' ')}. A line like <code>UPI: {upi}</code> is left out when it has no value.</p>
      <div class="tpls">${S.templates.map((t, i) => `<details class="tpl"><summary><b>${esc(t.name)}</b> <span class="mut sm">${esc((MSG_DOCS.find(x => x[0] === t.doc) || MSG_DOCS[0])[1])}${t.wait ? ` · waits for ${t.wait} · ${num(t.dueDays)} days` : ''}</span></summary>
        <div class="frow">${fld('Name', inp('tpl', `${i}.name`, t.name), 'grow')}${fld('Attach file', sel('tpl', `${i}.doc`, t.doc, MSG_DOCS))}${fld('Links', sel('tpl', `${i}.links`, t.links, MSG_LINKS))}</div>
        <div class="frow">${fld('Then wait for', sel('tpl', `${i}.wait`, t.wait, MSG_WAIT))}${fld('Days to reply / pay', inp('tpl', `${i}.dueDays`, t.dueDays, { num: true, min: 0 }))}${fld('Email subject', inp('tpl', `${i}.subject`, t.subject), 'grow')}</div>
        ${fld('Message', ta('tpl', `${i}.text`, t.text, { rows: 10 }))}
        <div class="acts">${btn('Delete template', 'tpl-del', `data-i="${i}"`, 'sm ghost warn')}</div></details>`).join('')}</div>
    </section>`
  }[UI.mtab]();
  return `
  <div class="page-h"><div><p class="eyebrow">Bills, reminders and deliveries on WhatsApp or email</p><h1>Messages</h1></div></div>
  <div class="kpi-row">
    <div class="kpi"><div class="kpi-h"><span>Running timers</span>${ico('clock')}</div><b class="kpi-v">${rows.length}</b></div>
    <div class="kpi ${late ? 'dark' : ''}"><div class="kpi-h"><span>Overdue</span>${ico('alert')}</div><b class="kpi-v">${late}</b></div>
    <div class="kpi"><div class="kpi-h"><span>Messages sent</span>${ico('send')}</div><b class="kpi-v">${all.length}</b></div>
    <div class="kpi"><div class="kpi-h"><span>This month</span>${ico('chat')}</div><b class="kpi-v">${all.filter(r => r.x.at.startsWith(todayISO().slice(0, 7))).length}</b></div>
  </div>
  <nav class="ptabs subtabs">${tabs.map(([k, l, n]) => `<button class="${UI.mtab === k ? 'on' : ''}" data-act="mtab" data-v="${k}">${l}${n ? `<em>${n}</em>` : ''}</button>`).join('')}</nav>
  ${body}`;
}

/* ---------- actions ---------- */
function messageAction(act, a, p0) {
  const p = a.dataset.pid ? projectById(a.dataset.pid) : (UI.draft && UI.draft.pid ? projectById(UI.draft.pid) : p0);
  const done = msg => { closeModal(); rerenderView(); if (msg) toast(msg); };
  const d = UI.draft;
  switch (act) {
    case 'msg-open': if (!p) return true; openSend(p, { templateId: a.dataset.template, stageId: a.dataset.stage, doc: a.dataset.doc }); return true;
    case 'msg-from-tab': {
      const doc = UI.tab === 'bill' ? 'bill' : UI.tab;
      let t = { quote: 't-quote', invoice: 't-invoice', hosting: 't-hosting' }[doc];
      if (doc === 'bill') { const i = p.stages.findIndex(s => s.id === UI.billStage); const al = money(p).alloc[i]; t = al?.paid || al?.partial ? 't-received' : al?.overdue ? 't-reminder' : 't-bill'; }
      openSend(p, { templateId: t, stageId: UI.billStage || undefined, doc });
      return true;
    }
    case 'msg-channel': d.channel = a.dataset.v; renderSendModal(); return true;
    case 'msg-link': { const i = d.linkIds.indexOf(a.dataset.id); i >= 0 ? d.linkIds.splice(i, 1) : d.linkIds.push(a.dataset.id); renderSendModal(); return true; }
    case 'msg-reset': d.edited = false; d.subjectEdited = false; renderSendModal(); return true;
    case 'msg-copy': navigator.clipboard.writeText(d.text).then(() => toast('Message copied'), () => toast('Copy failed — select the text and copy', 'err')); return true;
    case 'msg-pdf': {
      const spec = msgSpec(p, d); if (!spec) return true;
      const go = f => { downloadBlob(f, f.name); toast('PDF saved to your Downloads'); };
      if (d.file && d.fileKey === pdfKey(d)) go(d.file);
      else { toast('Making the PDF…'); specToPdfFile(spec).then(f => { d.file = f; d.fileKey = pdfKey(d); go(f); }).catch(e => toast(e.message || 'Could not make the PDF', 'err')); }
      return true;
    }
    case 'msg-share': {
      if (!d.file) return true;
      const tpl = tplById(d.templateId);
      navigator.share({ files: [d.file], text: d.text, title: tpl.name, sdPhone: d.channel === 'whatsapp' ? waNumber(d.wa) : '' }).then(() => { logSent(p, d, 'share'); finishReminder(d); done(window.SD_APP === 'mac' && d.channel === 'whatsapp' && waNumber(d.wa) ? 'Logged. In WhatsApp press ⌘V to attach the PDF, then send.' : 'Sent and logged — the timer has started'); })
        .catch(e => { if (e && e.name !== 'AbortError') toast('Sharing failed — use Download PDF instead', 'err'); });
      return true;
    }
    case 'msg-wa': {
      const n = waNumber(d.wa);
      if (!n) { toast('Add the WhatsApp number first', 'err'); return true; }
      window.open(`https://wa.me/${n}?text=${encodeURIComponent(d.text)}`, '_blank', 'noopener');
      logSent(p, d, 'whatsapp'); finishReminder(d);
      done(d.doc !== 'none' && !(d.file && canShareFiles()) ? 'Logged. Attach the downloaded PDF in the chat, then press send.' : 'Logged — press send in WhatsApp');
      return true;
    }
    case 'msg-mail': case 'msg-gmail': {
      if (!d.email) { toast('Add the email address first', 'err'); return true; }
      const e = encodeURIComponent;
      const url = act === 'msg-gmail' ? `https://mail.google.com/mail/?view=cm&fs=1&to=${e(d.email)}&su=${e(d.subject)}&body=${e(d.text)}` : `mailto:${d.email}?subject=${e(d.subject)}&body=${e(d.text)}`;
      if (act === 'msg-gmail') window.open(url, '_blank', 'noopener'); else location.href = url;
      logSent(p, d, act === 'msg-gmail' ? 'gmail' : 'email'); finishReminder(d);
      done(d.doc !== 'none' ? 'Logged. Attach the downloaded PDF to the email, then send.' : 'Logged — press send in your email');
      return true;
    }
    case 'msg-mark': logSent(p, d, 'manual'); finishReminder(d); done('Logged as sent — the timer has started'); return true;
    case 'msg-done': { const x = p.messages.find(m => m.id === a.dataset.id); if (x) { x.status = 'Done'; x.doneDate = todayISO(); } p.updated = todayISO(); Store.save(true); rerenderView(); toast('Marked done'); return true; }
    case 'msg-follow': { const x = p.messages.find(m => m.id === a.dataset.id); if (!x) return true;
      openSend(p, { templateId: x.wait === 'payment' ? 't-reminder' : x.templateId, stageId: x.stageId || undefined, channel: x.channel === 'Email' ? 'email' : 'whatsapp' }); return true; }
    case 'msg-again': { const x = p.messages.find(m => m.id === a.dataset.id); if (!x) return true;
      openSend(p, { templateId: x.templateId, stageId: x.stageId || undefined, doc: x.doc, channel: x.channel === 'Email' ? 'email' : 'whatsapp' }); return true; }
    case 'msg-del': if (!confirm('Remove this message from the log? (It is not unsent from WhatsApp or email.)')) return true;
      p.messages = p.messages.filter(m => m.id !== a.dataset.id); Store.save(true); rerenderView(); return true;
    case 'date-change': if (!p) return true; openDateChange(p, a.dataset.kind, a.dataset.ref); return true;
    case 'ext-save': if (saveDateChange()) done('Date saved — the timer uses the new date'); return true;
    case 'ext-save-msg': { const r = saveDateChange(); if (!r) return true; rerenderView();
      openSend(r.p, { templateId: 't-extension', stageId: r.d.kind === 'stage' ? r.d.refId : undefined, due: r.d.to, item: r.d.label.replace(/^(Payment|Submit): /, '') });
      return true; }
    case 'tpl-add': S.templates.push({ id: uid('t'), name: 'New message', doc: 'none', links: 'none', wait: 'reply', dueDays: 3, subject: '{project}', text: 'Hi {client},\n\n\n\n{myname}' }); Store.save(true); rerenderView(); return true;
    case 'tpl-del': if (!confirm('Delete this template?')) return true; S.templates.splice(+a.dataset.i, 1); if (!S.templates.length) S.templates = clone(DEFAULT_TEMPLATES); Store.save(true); rerenderView(); return true;
    case 'tpl-reset': if (!confirm('Replace all templates with the original ones?')) return true; S.templates = clone(DEFAULT_TEMPLATES); Store.save(true); rerenderView(); return true;
  }
  return false;
}

function waNumber(s) {
  let n = String(s || '').replace(/\D/g, '');
  if (n.length === 11 && n[0] === '0') n = n.slice(1);
  if (n.length === 10) n = '91' + n;
  return n;
}
