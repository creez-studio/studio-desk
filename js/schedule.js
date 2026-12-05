/* Studio Desk — send email from your own Gmail (now or at a set time, with the PDF attached),
   and WhatsApp messages at a set time: a reminder pops up and one tap opens the chat with the message ready.
   Scheduled emails are sent by the server, so they go out even when every device is off. */

const Mail = { loaded: false, loading: null, connected: false, address: '', fromName: '', queue: [], error: '', at: 0 };
const mailReady = () => !!window.SD_API && cloudMode() === 'owner';
const typing = () => /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName || '');

function loadMail(force) {
  if (!mailReady()) return Promise.resolve(Mail);
  if (Mail.loading) return Mail.loading;
  if (!force && Mail.loaded && Date.now() - Mail.at < 60000) return Promise.resolve(Mail);
  Mail.loading = api('/mail')
    .then(r => { Object.assign(Mail, r, { error: '' }); })
    .catch(e => { Mail.error = e.message; if (e.status === 401) signedOutByServer(); })
    .finally(() => { Mail.loaded = true; Mail.at = Date.now(); Mail.loading = null; reconcileMail(); paintMail(); });
  return Mail.loading;
}

/* redraw whatever shows Gmail state, without disturbing someone typing */
function paintMail() {
  if (typing()) return;
  if (UI.draft && UI.draft._msg && $('#modal-root').innerHTML) return renderSendModal();
  if (!$('#modal-root').innerHTML && ['profile', 'messages'].includes(UI.view)) rerenderView();
}

const blobBase64 = blob => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result).split(',')[1] || ''); r.onerror = () => rej(r.error); r.readAsDataURL(blob); });
const localStamp = ms => { const d = new Date(ms); return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16); };
const whenText = at => new Date(at).toLocaleString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
function defaultSendAt() { const d = new Date(Date.now() + 864e5); d.setHours(10, 0, 0, 0); return localStamp(d.getTime()); }
function leftText(at) {
  const ms = new Date(at) - Date.now(), a = Math.abs(ms);
  const d = Math.floor(a / 864e5), h = Math.floor(a % 864e5 / 36e5), m = Math.max(1, Math.floor(a % 36e5 / 6e4));
  const t = d ? `${d}d ${h}h` : h ? `${h}h ${m}m` : `${m}m`;
  return ms <= 0 ? 'due now' : 'in ' + t;
}

/* ---------- the list of scheduled sends (kept on each project, synced with the rest) ---------- */
const DRAFT_KEYS = ['templateId', 'stageId', 'channel', 'doc', 'linkIds', 'extraUrl', 'extraLabel', 'due', 'item', 'wa', 'email', 'subject', 'text'];
const scheduledAll = () => S.projects.flatMap(p => (p.scheduled || []).map(x => ({ p, x }))).sort((a, b) => a.x.at.localeCompare(b.x.at));
const findScheduled = id => { for (const p of S.projects) { const x = (p.scheduled || []).find(s => s.id === id); if (x) return { p, x }; } return null; };
function dropScheduled(id) { S.projects.forEach(p => { if (p.scheduled) p.scheduled = p.scheduled.filter(x => x.id !== id); }); }

function addScheduled(p, d, kind, at, mailId) {
  const tpl = tplById(d.templateId), c = clientOf(p);
  const draft = {}; DRAFT_KEYS.forEach(k => { draft[k] = clone(d[k]); });
  p.scheduled.push({ id: uid('sch'), kind, at, mailId: mailId || '', title: tpl.name, client: clientLabel(c), to: kind === 'email' ? d.email : d.wa, file: d.doc !== 'none' ? safeName(msgSpec(p, d).filename) + '.pdf' : '', draft, created: nowStamp() });
  p.updated = todayISO();
  Store.save(true);
}

/* an email the server has sent is moved to the sent log, which starts its timer */
function reconcileMail() {
  if (!Mail.connected && !Mail.queue.length) return;
  let changed = false;
  S.projects.forEach(p => (p.scheduled || []).forEach(x => {
    if (x.kind !== 'email' || x._gone) return;
    const q = Mail.queue.find(m => m.id === x.mailId);
    if (q && q.status === 'sent') { logSent(p, { ...x.draft }, 'gmail', q.sentAt ? localStamp(q.sentAt) : x.at); x._gone = true; changed = true; }
  }));
  if (changed) { S.projects.forEach(p => { p.scheduled = (p.scheduled || []).filter(x => !x._gone); }); Store.save(true); }
}

/* ---------- reminders that are due, and telling the Mac / Android app about upcoming ones ---------- */
let lastNative = '', shownDue = new Set(), lastMailCheck = 0;
function scheduleTick() {
  if (!S || !S.projects) return;
  const now = Date.now(), all = scheduledAll();
  const wa = all.filter(r => r.x.kind === 'whatsapp');
  if (window.sdNativeReminders) {
    const items = wa.filter(r => new Date(r.x.at).getTime() > now - 60000).slice(0, 50)
      .map(r => ({ id: r.x.id, at: new Date(r.x.at).getTime(), title: `Send to ${r.x.client} on WhatsApp`, body: `${r.x.title} — tap to open the chat with the message ready` }));
    const key = JSON.stringify(items);
    if (key !== lastNative) { lastNative = key; window.sdNativeReminders(items); }
  }
  const due = wa.filter(r => new Date(r.x.at).getTime() <= now);
  paintRemindBar(due);
  due.forEach(r => { if (!shownDue.has(r.x.id)) { shownDue.add(r.x.id); if (window.sdNativeDue) window.sdNativeDue({ id: r.x.id, title: `Send to ${r.x.client} on WhatsApp`, body: r.x.title }); } });
  /* past-due emails: ask the server what happened to them, at most every 2 minutes */
  if (mailReady() && now - lastMailCheck > 120000 && all.some(r => r.x.kind === 'email' && new Date(r.x.at).getTime() < now - 30000)) { lastMailCheck = now; loadMail(true); }
}

function paintRemindBar(due) {
  let bar = $('#remind-bar');
  if (!due.length) { if (bar) bar.remove(); return; }
  if (!bar) { bar = document.createElement('div'); bar.id = 'remind-bar'; document.body.appendChild(bar); }
  const r = due[0];
  const html = `<span class="ch wa">WA</span><div class="grow"><b>Time to send: ${esc(r.x.title)}</b><div class="sm">${esc(r.x.client)}${due.length > 1 ? ` · and ${due.length - 1} more` : ''}</div></div>
    <button class="btn sm pri" data-act="rem-open" data-id="${r.x.id}">Open message</button><button class="btn sm ghost" data-act="rem-snooze" data-id="${r.x.id}">In 1 hour</button>`;
  if (bar.dataset.k !== r.x.id + due.length) { bar.innerHTML = html; bar.dataset.k = r.x.id + due.length; }
}

function openReminder(id) {
  const f = findScheduled(id);
  if (!f) { toast('That reminder was already sent or removed'); return; }
  openSend(f.p, { templateId: f.x.draft.templateId, stageId: f.x.draft.stageId, doc: f.x.draft.doc, channel: f.x.kind === 'email' ? 'email' : 'whatsapp' });
  Object.assign(UI.draft, clone(f.x.draft), { edited: true, subjectEdited: true, when: 'now', remindId: id });
  renderSendModal();
}

/* called by logSent's callers once a reminder's message has really gone */
function finishReminder(d) { if (d && d.remindId) { dropScheduled(d.remindId); shownDue.delete(d.remindId); Store.save(true); scheduleTick(); } }

/* ---------- sending through Gmail from the send window ---------- */
async function sendViaGmail(p, d, b) {
  if (!d.email) { toast('Add the email address first', 'err'); return; }
  const later = d.when === 'later', at = later ? new Date(d.sendAt).getTime() : 0;
  if (later && !(at > Date.now() + 60000)) { toast('Pick a time at least a few minutes from now', 'err'); return; }
  const label = b.textContent;
  b.disabled = true; b.textContent = d.doc !== 'none' ? 'Making the PDF…' : later ? 'Scheduling…' : 'Sending…';
  try {
    let attachment = null;
    if (d.doc !== 'none') {
      const f = await specToPdfFile(msgSpec(p, d), { scale: 1.6, quality: 0.85 });
      attachment = { name: f.name, data: await blobBase64(f) };
      b.textContent = later ? 'Scheduling…' : 'Sending…';
    }
    const r = await api('/mail/send', { to: d.email, subject: d.subject, text: d.text, attachment, sendAt: at, projectId: p.id, label: tplById(d.templateId).name + ' · ' + clientLabel(clientOf(p)) });
    if (later) addScheduled(p, d, 'email', d.sendAt, r.id); else logSent(p, d, 'gmail');
    finishReminder(d);
    closeModal(); rerenderView();
    toast(later ? `Email scheduled for ${whenText(at)}. It goes out from your Gmail by itself.` : 'Email sent from your Gmail');
    loadMail(true);
  } catch (e) {
    toast(e.message || 'Could not send the email', 'err');
    if (e.status === 401) signedOutByServer();
    if (document.body.contains(b)) { b.disabled = false; b.textContent = label; }
  }
}

/* ---------- Profile: connect Gmail ---------- */
function mailCard() {
  if (!window.SD_API) return '';
  const h = '<div class="card-h"><h3>Email from your Gmail</h3>' + (Mail.connected ? '<span class="spill s-completed">Connected</span>' : '') + '</div>';
  if (!mailReady()) return `<section class="card">${h}<p class="mut sm">Sign in to send and schedule emails from your Gmail.</p></section>`;
  if (!Mail.loaded) { loadMail(); return `<section class="card">${h}<p class="mut sm">Checking…</p></section>`; }
  if (Mail.error && !Mail.connected) return `<section class="card">${h}<p class="sm">${esc(Mail.error)}</p>${btn('Try again', 'mail-reload', '', 'sm')}</section>`;
  if (Mail.connected) return `<section class="card">${h}
    <p><b>${esc(Mail.fromName)}</b><br><span class="mut sm">${esc(Mail.address)}</span></p>
    <p class="mut sm">Emails you send or schedule from a project go out from this Gmail with the PDF attached, and appear in your Gmail “Sent” folder. Scheduled emails are sent within 5 minutes of the time you pick, even when all your devices are off.</p>
    <div class="acts">${btn('Send me a test email', 'mail-test', '', 'pri')}${btn('Disconnect', 'mail-disconnect', '', 'warn')}</div>
  </section>`;
  const pr = S.profile;
  return `<section class="card">${h}
    <p class="sm">Send and schedule emails from here, with the bill or quotation PDF attached. Google needs an <b>app password</b> for this — a separate password just for Studio Desk:</p>
    <ol class="sm steps">
      <li>Turn on <a href="https://myaccount.google.com/signinoptions/twosv" target="_blank" rel="noopener">2-Step Verification</a> for your Google account (skip if it is on).</li>
      <li>Open <a href="https://myaccount.google.com/apppasswords" target="_blank" rel="noopener">Google app passwords</a>, type <b>Studio Desk</b> as the name and click <b>Create</b>.</li>
      <li>Copy the 16-letter password Google shows and paste it below.</li>
    </ol>
    <div class="frow">${fld('Gmail address', `<input id="mail-addr" type="email" autocomplete="email" value="${esc(pr.email || '')}" placeholder="you@gmail.com">`)}${fld('Name people see', `<input id="mail-name" value="${esc(pr.studio || pr.name || '')}">`)}</div>
    <div class="frow">${fld('App password', '<input id="mail-pass" type="password" autocomplete="new-password" placeholder="xxxx xxxx xxxx xxxx">', 'grow')}</div>
    <div class="acts">${btn('Connect Gmail', 'mail-connect', '', 'pri')}</div>
    <p class="mut sm">It is not your Google password. It is stored encrypted on your Studio Desk server and used only to send the emails you ask for. You can cancel it any time on the same Google page.</p>
  </section>`;
}

/* ---------- Messages page: what is scheduled ---------- */
function secScheduled() {
  const all = scheduledAll();
  if (mailReady() && all.some(r => r.x.kind === 'email')) loadMail();
  const rows = all.map(({ p, x }) => {
    const q = x.kind === 'email' ? Mail.queue.find(m => m.id === x.mailId) : null;
    const st = q && q.status !== 'scheduled' && q.status !== 'sending' ? q.status : '';
    const pid = `data-pid="${p.id}" data-id="${x.id}"`;
    const acts = x.kind === 'whatsapp'
      ? btn('Open now', 'rem-open', pid, 'sm') + btn('Cancel', 'rem-cancel', pid, 'sm ghost warn')
      : st ? btn('Send again', 'rem-open', pid, 'sm') + btn('Remove', 'rem-cancel', pid, 'sm ghost') : btn('Cancel', 'mail-cancel', pid, 'sm ghost warn');
    return `<div class="tm-r" data-href="#/project/${p.id}">
      <span class="ch ${x.kind === 'whatsapp' ? 'wa' : 'em'}">${x.kind === 'whatsapp' ? 'WA' : '@'}</span>
      <div class="grow"><b>${esc(x.client)}</b> <span class="sm">${esc(x.title)}</span>
        <div class="mut sm">${esc(whenText(x.at))} · to ${esc(x.to || '—')}${x.file ? ' · ' + esc(x.file) : ''}${x.kind === 'whatsapp' ? ' · reminder, you press send' : ' · sends by itself'}</div>
        ${st ? `<div class="sm warn-t">${st === 'failed' ? 'Could not send: ' + esc(q.error || 'unknown error') : st === 'cancelled' ? 'Cancelled (Gmail was disconnected)' : esc(st)}</div>` : q && q.error ? `<div class="sm mut">Retrying: ${esc(q.error)}</div>` : ''}</div>
      ${st ? `<span class="spill">${st === 'failed' ? 'Not sent' : 'Cancelled'}</span>` : `<span class="cd ${new Date(x.at) <= Date.now() ? 'late' : ''}">${esc(q && q.status === 'sending' ? 'sending…' : leftText(x.at))}</span>`}
      <div class="acts">${acts}</div>
    </div>`;
  }).join('');
  return `<section class="card"><div class="card-h"><h3>Scheduled</h3><span class="mut sm">Emails go out by themselves · WhatsApp pops up a reminder</span></div>
    ${rows ? `<div class="tms">${rows}</div>` : '<p class="mut sm">Nothing scheduled. In the send window choose <b>Send later</b> and pick a time.</p>'}
    ${mailReady() && Mail.loaded && !Mail.connected ? `<p class="mut sm">To send and schedule emails by themselves, <a href="#/profile">connect your Gmail</a> under My profile.</p>` : ''}
  </section>`;
}

/* ---------- actions ---------- */
function scheduleAction(act, a) {
  const id = a.dataset.id;
  switch (act) {
    case 'msg-when': UI.draft.when = a.dataset.v; if (UI.draft.when === 'later' && !UI.draft.sendAt) UI.draft.sendAt = defaultSendAt(); renderSendModal(); return true;
    case 'msg-gsend': sendViaGmail(projectById(UI.draft.pid), UI.draft, a); return true;
    case 'msg-remind': {
      const d = UI.draft, p = projectById(d.pid), at = new Date(d.sendAt).getTime();
      if (!waNumber(d.wa)) { toast('Add the WhatsApp number first', 'err'); return true; }
      if (!(at > Date.now())) { toast('Pick a time in the future', 'err'); return true; }
      addScheduled(p, d, 'whatsapp', d.sendAt); finishReminder(d);
      closeModal(); rerenderView(); scheduleTick();
      toast(`Reminder set for ${whenText(at)}. ${window.sdNativeReminders ? 'You get a notification then.' : 'It pops up here then (keep Studio Desk open).'}`);
      return true;
    }
    case 'mail-setup': closeModal(); location.hash = '#/profile'; return true;
    case 'mail-reload': loadMail(true); return true;
    case 'mail-connect': {
      const address = $('#mail-addr').value.trim(), fromName = $('#mail-name').value.trim(), appPassword = $('#mail-pass').value;
      if (!address || !appPassword) { toast('Enter the Gmail address and the app password', 'err'); return true; }
      a.disabled = true; a.textContent = 'Checking with Gmail…';
      api('/mail/connect', { address, fromName, appPassword })
        .then(r => { Object.assign(Mail, r); toast('Gmail connected'); rerenderView(); loadMail(true); })
        .catch(e => { toast(e.message, 'err'); a.disabled = false; a.textContent = 'Connect Gmail'; });
      return true;
    }
    case 'mail-disconnect':
      if (!confirm('Disconnect Gmail? Scheduled emails that have not gone out yet are cancelled.')) return true;
      api('/mail/disconnect', {}).then(() => { Mail.connected = false; toast('Gmail disconnected'); loadMail(true); }).catch(e => toast(e.message, 'err'));
      return true;
    case 'mail-test':
      a.disabled = true;
      api('/mail/send', { to: Mail.address, subject: 'Studio Desk test email', text: `Hi,\n\nThis is a test from Studio Desk. Emails to clients will look like this and come from ${Mail.address}.\n\n${S.profile.name || ''}` })
        .then(() => toast('Test email sent to ' + Mail.address)).catch(e => toast(e.message, 'err')).finally(() => { a.disabled = false; });
      return true;
    case 'mail-cancel': {
      const f = findScheduled(id); if (!f) return true;
      if (!confirm('Cancel this scheduled email?')) return true;
      api('/mail/cancel', { id: f.x.mailId }).catch(e => { if (e.status !== 409) throw e; toast(e.message); })
        .then(() => { dropScheduled(id); Store.save(true); rerenderView(); toast('Scheduled email cancelled'); loadMail(true); })
        .catch(e => toast(e.message, 'err'));
      return true;
    }
    case 'rem-cancel': if (!confirm('Remove this from the schedule?')) return true; dropScheduled(id); Store.save(true); rerenderView(); scheduleTick(); return true;
    case 'rem-open': openReminder(id); return true;
    case 'rem-snooze': {
      const f = findScheduled(id); if (!f) return true;
      f.x.at = localStamp(Date.now() + 36e5); shownDue.delete(id); Store.save(true); scheduleTick(); rerenderView(); toast('Reminder moved to ' + whenText(f.x.at));
      return true;
    }
  }
  return false;
}

function initSchedule() {
  S.projects.forEach(p => { if (!p.scheduled) p.scheduled = []; });
  if (mailReady()) loadMail();
  setInterval(scheduleTick, 10000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) scheduleTick(); });
  setTimeout(scheduleTick, 500);
}
