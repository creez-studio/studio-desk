/* Four Fold — client details: a form link for clients, Excel import / export / template, and the client sheet
   saved in each project folder. Answers sent through the form link arrive here on their own. */

const CLIENT_COLS = [
  ['name', 'Contact name'], ['company', 'Company / brand'], ['email', 'Email'], ['phone', 'Phone'], ['whatsapp', 'WhatsApp'],
  ['website', 'Website'], ['instagram', 'Instagram'], ['linkedin', 'LinkedIn'], ['address', 'Address'], ['gstin', 'GSTIN'],
  ['package', 'Package'], ['type', 'Website type'], ['pages', 'Pages'], ['features', 'Features'], ['budget', 'Budget'], ['deadline', 'Deadline'],
  ['references', 'Reference sites'], ['requirements', 'Requirements'], ['notes', 'Notes']
];
const CONTACT_KEYS = ['name', 'company', 'email', 'phone', 'whatsapp', 'website', 'instagram', 'linkedin', 'address', 'gstin'];
const BRIEF_KEYS = ['package', 'type', 'pages', 'features', 'budget', 'deadline', 'references', 'requirements'];
const formUrl = key => new URL('form.html', location.href.split('#')[0]).href + (key ? '#' + key : '');
const digits = s => String(s || '').replace(/\D/g, '').slice(-10);

/* a sheet row (any header spelling) → our fields */
function rowToEntry(row) {
  const e = {}, norm = s => String(s || '').toLowerCase().replace(/[^a-z]/g, '');
  const keyOf = {};
  CLIENT_COLS.forEach(([k, label]) => { keyOf[norm(k)] = k; keyOf[norm(label)] = k; });
  Object.assign(keyOf, { contact: 'name', fullname: 'name', yourname: 'name', companyname: 'company', brand: 'company', business: 'company', mobile: 'phone', phonenumber: 'phone', emailaddress: 'email', mail: 'email', requirement: 'requirements', message: 'requirements', brief: 'requirements', referencesites: 'references' });
  Object.entries(row).forEach(([h, v]) => { const k = keyOf[norm(h)]; if (k && v !== '' && v != null) e[k] = String(v).trim(); });
  return e;
}

/* add or update a client from one entry; the brief goes into the client's notes with the date */
function upsertClient(e, when) {
  if (!e.name && !e.company) return null;
  const em = (e.email || '').toLowerCase(), ph = digits(e.phone || e.whatsapp);
  let c = S.clients.find(x => (em && (x.email || '').toLowerCase() === em) || (ph.length >= 8 && [x.phone, x.whatsapp, x.phone2].some(n => digits(n) === ph)))
    || S.clients.find(x => e.company && (x.company || '').toLowerCase() === e.company.toLowerCase() && (!e.name || (x.name || '').toLowerCase() === e.name.toLowerCase()));
  const added = !c;
  if (!c) { c = { id: uid('c'), name: '', company: '', tagline: '', email: '', whatsapp: '', phone: '', phone2: '', instagram: '', linkedin: '', website: '', address: '', gstin: '', notes: '', logo: '' }; S.clients.unshift(c); }
  if (typeof e.logo === 'string' && e.logo.length <= 300000 && /^data:image\/(png|jpeg|webp);base64,/.test(e.logo)) c.logo = e.logo;
  CONTACT_KEYS.forEach(k => { if (e[k]) c[k] = e[k]; });
  if (!c.whatsapp && e.phone) c.whatsapp = e.phone;
  const brief = BRIEF_KEYS.filter(k => e[k]).map(k => `${CLIENT_COLS.find(x => x[0] === k)[1]}: ${e[k]}`);
  if (e.notes) brief.push(e.notes);
  if (brief.length) {
    const block = `— Client form ${fmtDate(when || todayISO(), 'short')} —\n${brief.join('\n')}`;
    if (!String(c.notes || '').includes(block)) c.notes = [c.notes, block].filter(Boolean).join('\n\n');
  }
  return { c, added };
}
function applyEntries(entries, how) {
  let a = 0, u = 0;
  entries.forEach(x => {
    const e = x.entry || x, r = upsertClient(e, x.when); if (!r) return;
    r.added ? a++ : u++;
    const l = e.link && (S.profile.formLinks || []).find(k => k.key === e.link);   // personal link: note who filled it
    if (l) { l.filled = x.when || todayISO(); l.clientId = r.c.id; }
  });
  if (a || u) { Store.save(true); rerenderView(); toast(`${how}: ${a} new client${a === 1 ? '' : 's'}${u ? `, ${u} updated` : ''}`); }
  return a + u;
}

/* ---------- Excel ---------- */
function clientRows(list) {
  return list.map(c => {
    const r = {};
    CLIENT_COLS.forEach(([k, label]) => { if (!BRIEF_KEYS.includes(k)) r[label] = c[k] || ''; });
    const ps = S.projects.filter(p => p.clientId === c.id);
    r.Projects = ps.map(p => p.title || p.no).join(', ');
    r['Total work'] = ps.reduce((t, p) => t + (money(p).total || 0), 0);
    r.Received = ps.reduce((t, p) => t + (money(p).received || 0), 0);
    return r;
  });
}
function sheetBlob(rows, name, widths) {
  const ws = XLSX.utils.json_to_sheet(rows);
  ws['!cols'] = (widths || Object.keys(rows[0] || {}).map(() => 22)).map(w => ({ wch: w }));
  const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, ws, name);
  return new Blob([XLSX.write(wb, { bookType: 'xlsx', type: 'array' })], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
}
const exportClients = list => downloadBlob(sheetBlob(clientRows(list), 'Clients'), `Clients ${todayISO()}.xlsx`);
function downloadTemplate() {
  const row = {}; CLIENT_COLS.filter(([k]) => k !== 'gstin' && k !== 'notes').forEach(([, label]) => { row[label] = ''; });
  downloadBlob(sheetBlob([row], 'Client details'), 'Client details form.xlsx');
}
async function importClientsFile(file) {
  try {
    const wb = XLSX.read(await file.arrayBuffer(), { type: 'array' });
    const rows = wb.SheetNames.flatMap(n => XLSX.utils.sheet_to_json(wb.Sheets[n], { defval: '' }));
    const n = applyEntries(rows.map(rowToEntry).filter(e => e.name || e.company), 'Imported');
    if (!n) toast('No client rows found — the sheet needs a name or company column', 'err');
  } catch (e) { toast('Could not read that file', 'err'); }
}

/* ---------- answers from the form link ---------- */
let intakeBusy = false;
async function pullIntake() {
  if (intakeBusy || typeof cloudMode !== 'function' || cloudMode() !== 'owner' || !S.profile.formKey) return;
  intakeBusy = true;
  try {
    const r = await api('/intake');
    if (r.items && r.items.length) {
      applyEntries(r.items.map(x => ({ entry: x.entry, when: new Date(x.created).toISOString().slice(0, 10) })), 'Client form');
      await api('/intake/done', { ids: r.items.map(x => x.id) });
    }
  } catch (e) { /* offline: try again later */ }
  intakeBusy = false;
}
setTimeout(pullIntake, 5000);
setInterval(() => { if (document.visibilityState === 'visible') pullIntake(); }, 120000);
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') pullIntake(); });

/* ---------- Clients page card ---------- */
function secClientIntake() {
  const owner = typeof cloudMode === 'function' && cloudMode() === 'owner', key = S.profile.formKey;
  return `<section class="card in-card"><div class="card-h"><h3>Client details</h3><span class="mut sm">Form link · Excel</span></div>
    <div class="in-grid">
      <div><b class="sm">Form link</b><p class="mut sm">${owner ? (key ? 'Clients fill in their details and requirements. Answers arrive here as new clients on their own.' : 'One link for every new client: name, company, email, phone and what they need. Answers come straight into Clients.') : 'Sign in to get a form link that fills Clients on its own. Without sign-in, send the offline form below.'}</p>
        ${owner && key ? `<div class="bk-row"><input readonly value="${esc(formUrl(key))}" onclick="this.select()"></div>` : ''}
        <div class="acts">${owner ? (key ? `${btn('Copy', 'in-copy', '', 'sm pri')}${btn('WhatsApp', 'in-wa', '', 'sm')}<a class="btn sm" href="${esc(formUrl(key))}" target="_blank" rel="noopener">Open ↗</a>${btn('Check now', 'in-pull', '', 'sm ghost')}${btn('Turn off', 'in-off', '', 'sm ghost warn')}` : btn('Create form link', 'in-create', '', 'sm pri')) : ''}
          ${btn('Offline form link', 'in-copy-offline', '', 'sm')}</div></div>
      <div><b class="sm">Excel</b><p class="mut sm">Import a filled form or any sheet with name / company / email / phone columns. Matching clients are updated, not doubled.</p>
        <div class="acts"><label class="btn sm file">${ico('file')}Import Excel<input type="file" accept=".xlsx,.xls,.csv" data-in-import hidden></label>${btn('Export all clients', 'in-export', '', 'sm')}${btn('Blank template', 'in-template', '', 'sm ghost')}</div></div>
    </div>${owner ? secPersonalLinks() : ''}</section>`;
}

/* personal links: for clients you have already spoken to, with their name and the agreed amount filled in */
function secPersonalLinks() {
  const links = S.profile.formLinks || [], pk = (S.catalog.packages || []).map(p => p.name).filter(Boolean);
  return `<div class="pl"><b class="sm">Personal links</b><p class="mut sm">After a call, make a link just for that client. Their name and the budget you agreed are already filled in; they add the rest (email, phone, Instagram, LinkedIn, logo).</p>
    <div class="pl-new"><input id="pl-name" placeholder="Client name"><input id="pl-company" placeholder="Company (optional)"><input id="pl-budget" placeholder="Agreed budget, e.g. ₹12,000">
      <select id="pl-package"><option value="">Package (optional)</option>${pk.map(n => `<option>${esc(n)}</option>`).join('')}</select>
      <input id="pl-note" class="wide" placeholder="Note for the client (optional), e.g. 6 pages, ready by March">${btn('Create link', 'in-pl-add', '', 'sm pri')}</div>
    ${links.length ? `<div class="pl-list">${links.map(l => `<div class="pl-row${l.off ? ' off' : ''}"><div class="grow"><b>${esc(l.name || l.company || 'Client')}</b><span class="mut sm">${esc([l.package, l.budget].filter(Boolean).join(' · '))}</span></div>
      <span class="spill${l.filled ? ' s-completed' : ''}">${l.filled ? 'Filled ' + fmtDate(l.filled, 'short') : 'Waiting'}</span>
      ${btn('Copy', 'in-pl-copy', `data-k="${l.key}"`, 'sm')}${btn('WhatsApp', 'in-pl-wa', `data-k="${l.key}"`, 'sm')}${btn('×', 'in-pl-del', `data-k="${l.key}" title="Remove link"`, 'sm ghost warn')}</div>`).join('')}</div>` : ''}</div>`;
}

function intakeAction(act, a) {
  if (!act.startsWith('in-')) return false;
  const pr = S.profile;
  switch (act) {
    case 'in-create': pr.formKey = toHex(crypto.getRandomValues(new Uint8Array(16))); Store.save(true); rerenderView(); toast('Form link ready — it works once this change has synced'); break;
    case 'in-off': if (confirm('Turn off the form link? It stops working right away.')) { delete pr.formKey; Store.save(true); rerenderView(); } break;
    case 'in-copy': navigator.clipboard.writeText(formUrl(pr.formKey)).then(() => toast('Form link copied')); break;
    case 'in-copy-offline': navigator.clipboard.writeText(formUrl('')).then(() => toast('Offline form link copied — the client downloads an Excel file and sends it to you')); break;
    case 'in-wa': window.open(`https://wa.me/?text=${encodeURIComponent(`Hi! To get started, please fill in your details and what you need for the website here:\n${formUrl(pr.formKey)}\n\nThanks,\n${pr.name || pr.studio || ''}`)}`, '_blank', 'noopener'); break;
    case 'in-pull': toast('Checking for new forms…'); pullIntake(); break;
    case 'in-export': exportClients(S.clients); break;
    case 'in-template': downloadTemplate(); break;
    case 'in-import': break;   // handled on change
    case 'in-pl-add': {
      const v = id => ($('#' + id)?.value || '').trim();
      if (!v('pl-name') && !v('pl-company')) { toast('Add the client name first', 'err'); break; }
      (pr.formLinks = pr.formLinks || []).unshift({ key: toHex(crypto.getRandomValues(new Uint8Array(16))), name: v('pl-name'), company: v('pl-company'), budget: v('pl-budget'), package: v('pl-package'), note: v('pl-note'), created: todayISO() });
      Store.save(true); rerenderView(); navigator.clipboard?.writeText(formUrl(pr.formLinks[0].key)).catch(() => {});
      toast('Personal link copied — it works once this change has synced'); break;
    }
    case 'in-pl-copy': navigator.clipboard.writeText(formUrl(a.dataset.k)).then(() => toast('Link copied')); break;
    case 'in-pl-wa': {
      const l = (pr.formLinks || []).find(x => x.key === a.dataset.k); if (!l) break;
      window.open(`https://wa.me/?text=${encodeURIComponent(`Hi${l.name ? ' ' + l.name : ''}, thanks for the call! Please add your details here so we can start:\n${formUrl(l.key)}\n\nThanks,\n${pr.name || pr.studio || ''}`)}`, '_blank', 'noopener'); break;
    }
    case 'in-pl-del': if (confirm('Remove this link? It stops working right away.')) { pr.formLinks = (pr.formLinks || []).filter(x => x.key !== a.dataset.k); Store.save(true); rerenderView(); } break;
  }
  return true;
}
document.addEventListener('change', e => { const f = e.target.closest && e.target.closest("[data-in-import]"); if (f && f.files[0]) { importClientsFile(f.files[0]); f.value = ''; } });
