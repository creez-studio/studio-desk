/* Studio Desk — storage, helpers and all money maths. */

const STORE_KEY = 'studioDesk.v1';

const Store = {
  data: null,
  _t: null,
  load() {
    let d = null;
    try { d = JSON.parse(localStorage.getItem(STORE_KEY) || 'null'); } catch (e) { d = null; }
    if (!d || !d.profile) d = seedData();
    this.data = migrate(d);
    return this.data;
  },
  save(now) {
    clearTimeout(this._t);
    this.pending = !now;
    const write = () => {
      this.pending = false;
      try {
        localStorage.setItem(STORE_KEY, JSON.stringify(this.data));
      } catch (e) {
        toast('Could not save — browser storage is full. Remove large logos or export a backup.', 'err');
      }
    };
    if (now) write(); else this._t = setTimeout(write, 300);
  },
  replace(d) { this.data = migrate(d); this.save(true); }
};

/* Fill in anything a newer version expects without touching user data. */
function migrate(d) {
  d.profile = { ...DEFAULT_PROFILE, ...(d.profile || {}) };
  const cat = JSON.parse(JSON.stringify(DEFAULT_CATALOG));
  d.catalog = { ...cat, ...(d.catalog || {}) };
  d.hostingLibrary = { ...JSON.parse(JSON.stringify(DEFAULT_HOSTING_LIBRARY)), ...(d.hostingLibrary || {}) };
  d.clients = d.clients || [];
  d.projects = (d.projects || []).map(p => normaliseProject(p));
  d.meta = d.meta || {};
  if (typeof normaliseWorks === 'function') normaliseWorks(d); else d.works = d.works || [];
  if (!Array.isArray(d.templates) || !d.templates.length) d.templates = JSON.parse(JSON.stringify(DEFAULT_TEMPLATES));
  (d.clients || []).forEach(c => { if (c.whatsapp == null) c.whatsapp = ''; });
  if (!d.meta.tplPlan) {
    d.templates.forEach(t => {
      if (/\{plan\}/.test(t.text || '')) return;
      if (t.id === 't-bill') t.text = String(t.text).replace('\n\n{deliverables}', '\n\n{plan}\n\n{deliverables}').replace('({stage}).', '({stage} · stage {stageno}).');
      if (t.id === 't-reminder') t.text = String(t.text).replace('UPI: {upi}\n\n', 'UPI: {upi}\n\n{plan}\n\n');
    });
    d.meta.tplPlan = true;
  }
  if (!d.meta.tplStatus) { const t = DEFAULT_TEMPLATES.find(x => x.id === 't-status'); if (t && !d.templates.some(x => x.id === t.id)) d.templates.splice(Math.max(0, d.templates.length - 1), 0, clone(t)); d.meta.tplStatus = true; }
  if (!d.meta.seed2 && typeof addRealProjects === 'function') { addRealProjects(d); d.meta.seed2 = true; }
  if (!d.meta.seed3 && typeof updateRealData === 'function') { updateRealData(d); d.meta.seed3 = true; }
  return d;
}

function normaliseProject(p) {
  p.items = p.items || [];
  p.stages = p.stages || [];
  p.deliverables = p.deliverables || [];
  p.hosting = { include: true, checked: '', domains: [], plans: [], domainNote: '', hostingNote: '', ownershipNote: '', yearlyTotalText: '', ...(p.hosting || {}) };
  if (p.gstRate == null) p.gstRate = 18;
  if (!p.pricingMode) p.pricingMode = 'auto';
  if (!p.itemDisplay) p.itemDisplay = 'scale';
  if (!p.discountType) p.discountType = 'amt';
  p.links = p.links || [];
  p.updates = p.updates || [];
  p.changes = p.changes || [];
  p.reviews = p.reviews || [];
  if (p.shared == null) p.shared = true;
  p.messages = p.messages || [];
  p.scheduled = p.scheduled || [];
  p.extensions = p.extensions || [];
  p.deliverables.forEach(d => { if (d.dueDate == null) d.dueDate = ''; });
  if (p.revisionsIncluded == null || p.revisionsIncluded === '') p.revisionsIncluded = 3;
  if (p.startDate == null) p.startDate = p.date || '';
  if (p.targetDate == null) p.targetDate = '';
  if (p.deliveredDate == null) p.deliveredDate = '';
  if (p.privateNotes == null) p.privateNotes = '';
  /* old format: stages carried a "paid" tick — turn those into real payment records */
  if (!p.payments) {
    p.payments = [];
    const amounts = p.items.length ? stageAmounts(p) : [];
    p.stages.forEach((s, i) => {
      if (s.paid) p.payments.push({ id: uid('pay'), date: s.paidDate || p.date || '', amount: s.paidAmount === '' || s.paidAmount == null ? (amounts[i] || 0) : num(s.paidAmount), method: s.method || 'UPI', ref: s.ref || '', note: '' });
    });
  }
  p.stages.forEach(s => { delete s.paid; delete s.paidDate; delete s.paidAmount; delete s.method; delete s.ref; if (s.dueDate == null) s.dueDate = ''; });
  return p;
}

/* ---------- small helpers ---------- */
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const uid = (p = 'id') => p + '-' + Math.random().toString(36).slice(2, 9);
const clone = o => JSON.parse(JSON.stringify(o));
const num = v => { const n = typeof v === 'number' ? v : parseFloat(String(v ?? '').replace(/[^\d.\-]/g, '')); return isFinite(n) ? n : 0; };
const todayISO = () => { const d = new Date(); return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10); };

function inr(n, opts = {}) {
  const v = Math.round(num(n));
  const s = Math.abs(v).toLocaleString('en-IN');
  return (v < 0 ? '−' : '') + '₹' + s;
}

/* "1*" -> "₹1*", "≈ 199" -> "≈ ₹199", 1499 -> "₹1,499", "" -> "—" */
function fmtPrice(v) {
  if (v === '' || v == null) return '—';
  if (typeof v === 'number') return inr(v);
  const s = String(v).trim();
  if (!s || s === '-' || s === '—') return '—';
  if (s.includes('₹') || !/\d/.test(s)) return s;
  return s.replace(/(\d[\d,]*(\.\d+)?)/, m => '₹' + Number(m.replace(/,/g, '')).toLocaleString('en-IN'));
}

function fmtDate(iso, style = 'long') {
  if (!iso) return '';
  const d = new Date(iso + 'T00:00:00');
  if (isNaN(d)) return iso;
  if (style === 'short') return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
  return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
}

function getPath(o, path) { return path.split('.').reduce((a, k) => (a == null ? a : a[k]), o); }
function setPath(o, path, v) {
  const ks = path.split('.');
  let cur = o;
  for (let i = 0; i < ks.length - 1; i++) { if (cur[ks[i]] == null) cur[ks[i]] = {}; cur = cur[ks[i]]; }
  cur[ks[ks.length - 1]] = v;
}

function initials(str) {
  const w = String(str || '').replace(/[^a-zA-Z0-9 ]/g, ' ').trim().split(/\s+/).filter(Boolean);
  if (!w.length) return 'XX';
  if (w.length === 1) return w[0].slice(0, 2).toUpperCase();
  return (w[0][0] + w[1][0]).toUpperCase();
}

function toast(msg, kind = '') {
  const t = $('#toast');
  if (!t) return;
  t.textContent = msg;
  t.className = 'show ' + kind;
  clearTimeout(t._h);
  t._h = setTimeout(() => (t.className = ''), 2600);
}

/* Shrink an uploaded image so logos don't fill browser storage. */
function readImage(file, max = 360) {
  return new Promise((res, rej) => {
    const fr = new FileReader();
    fr.onerror = rej;
    fr.onload = () => {
      const img = new Image();
      img.onerror = rej;
      img.onload = () => {
        const k = Math.min(1, max / Math.max(img.width, img.height));
        const c = document.createElement('canvas');
        c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
        const g = c.getContext('2d');
        g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
        g.drawImage(img, 0, 0, c.width, c.height);
        res(c.toDataURL(file.type === 'image/png' ? 'image/png' : 'image/jpeg', 0.88));
      };
      img.src = fr.result;
    };
    fr.readAsDataURL(file);
  });
}

function downloadBlob(blob, name) {
  if (window.sdNativeSave) { window.sdNativeSave(blob, name).catch(e => toast(e.message || 'Could not save the file', 'err')); return; }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

/* ---------- lookups ---------- */
const D = () => Store.data;
const clientOf = p => D().clients.find(c => c.id === p.clientId) || { name: '', company: '' };
const projectById = id => D().projects.find(p => p.id === id);
const clientLabel = c => c ? (c.company || c.name || 'Unnamed client') : '—';

/* ---------- money ---------- */
function itemBase(it) { return it.mode === 'fixed' ? num(it.qty || 1) * num(it.rate) : 0; }

function totals(p) {
  const subtotal = p.items.reduce((s, it) => s + itemBase(it), 0);
  const tbd = p.items.filter(it => it.mode === 'tbd');
  const discount = p.discountType === 'pct' ? subtotal * num(p.discount) / 100 : num(p.discount);
  const taxable = Math.max(0, subtotal - discount);
  const gst = p.gstOn ? taxable * num(p.gstRate) / 100 : 0;
  const auto = Math.round(taxable + gst);
  const manual = p.pricingMode === 'manual';
  const total = manual ? Math.round(num(p.manualTotal)) : auto;
  return { subtotal, discount, taxable, gst, auto, total, manual, tbd, hasTbd: tbd.length > 0 };
}

/* Amount printed against each line. In "final amount" mode lines are scaled so they add up to the typed total. */
function lineAmounts(p) {
  const t = totals(p);
  const base = p.items.map(itemBase);
  if (!t.manual) return base;
  if (p.itemDisplay === 'hide') return base.map(() => null);
  const sum = base.reduce((a, b) => a + b, 0);
  if (!sum) return base;
  const out = base.map(b => Math.round(b / sum * t.total));
  const diff = t.total - out.reduce((a, b) => a + b, 0);
  if (diff) { const i = base.indexOf(Math.max(...base)); out[i] += diff; }
  return out;
}

function stageAmounts(p) {
  const total = totals(p).total;
  const out = p.stages.map(s => Math.round(total * num(s.pct) / 100));
  const pctSum = p.stages.reduce((a, s) => a + num(s.pct), 0);
  if (p.stages.length && Math.abs(pctSum - 100) < 0.01) {
    const diff = total - out.reduce((a, b) => a + b, 0);
    out[out.length - 1] += diff;
  }
  return out;
}

function daysBetween(a, b) {
  if (!a || !b) return null;
  return Math.round((new Date(b + 'T00:00:00') - new Date(a + 'T00:00:00')) / 86400000);
}

const paymentsSorted = p => [...(p.payments || [])].filter(x => num(x.amount) > 0).sort((a, b) => (a.date || '').localeCompare(b.date || ''));

/* Payments fill the stages in order: the first money received clears stage 1, then stage 2, and so on.
   Gives each stage how much came in, whether it is paid, when it was cleared and how late. */
function allocation(p) {
  const amounts = stageAmounts(p);
  const pays = paymentsSorted(p);
  const today = todayISO();
  let pi = 0, left = pays.length ? num(pays[0].amount) : 0;
  return amounts.map((due, i) => {
    let got = 0; const parts = [];
    while (got < due - 0.5 && pi < pays.length) {
      const take = Math.min(left, due - got);
      got += take; left -= take;
      parts.push({ pay: pays[pi], amount: take });
      if (left <= 0.5) { pi++; left = pi < pays.length ? num(pays[pi].amount) : 0; }
    }
    const paid = due > 0 && got >= due - 0.5;
    const doneDate = paid && parts.length ? parts[parts.length - 1].pay.date : '';
    const dueDate = p.stages[i].dueDate || '';
    const late = dueDate ? daysBetween(dueDate, paid ? doneDate : today) : null;
    return { due, got: Math.round(got), left: Math.max(0, Math.round(due - got)), paid, partial: got > 0.5 && !paid, doneDate, parts, dueDate, late, overdue: !paid && !!dueDate && dueDate < today };
  });
}

function money(p) {
  const t = totals(p);
  const amounts = stageAmounts(p);
  const received = (p.payments || []).reduce((a, x) => a + num(x.amount), 0);
  const pctSum = p.stages.reduce((a, s) => a + num(s.pct), 0);
  const alloc = allocation(p);
  const overdue = alloc.filter(a => a.overdue).reduce((a, x) => a + x.left, 0);
  const unpriced = t.total === 0 && received === 0;
  return { ...t, amounts, received, balance: t.total - received, pctSum, alloc, overdue, unpriced };
}

/* Is the project counted as live business (not a lead or cancelled)? */
const isBillable = p => !['Lead', 'Cancelled'].includes(p.status);

/* Yearly running cost from the recommended domain + hosting. */
function yearlyCost(h) {
  const dom = (h.domains || []).find(d => d.recommended) || null;
  const plan = (h.plans || []).find(pl => pl.recommended) || null;
  const dVal = dom ? num(dom.renew) : 0;
  let hVal = 0;
  if (plan) hVal = plan.yearly !== '' && plan.yearly != null ? num(plan.yearly) : num(plan.monthly) * 12;
  return { dom, plan, dVal, hVal, total: dVal + hVal };
}

function nextQuoteNo(client) {
  const prof = D().profile;
  const year = new Date().getFullYear();
  const code = initials(client.company || client.name);
  const count = D().projects.filter(p => p.clientId === client.id).length + 1;
  let no = `${prof.prefix || 'Q'}-${year}-${code}${String(count).padStart(2, '0')}`;
  let k = count;
  while (D().projects.some(p => p.no === no)) { k++; no = `${prof.prefix || 'Q'}-${year}-${code}${String(k).padStart(2, '0')}`; }
  return no;
}

function itemFromPackage(pk) {
  return { id: uid('it'), kind: 'package', ref: pk.id, name: pk.name, desc: pk.tagline, qty: 1, rate: num(pk.price), unit: '', mode: 'fixed', features: [...(pk.features || [])] };
}
function itemFromAddon(a) {
  return { id: uid('it'), kind: 'addon', ref: a.id, name: a.name, desc: a.desc, qty: 1, rate: num(a.price), unit: a.unit || '', mode: a.mode || 'fixed' };
}
function stagesFromPreset(preset) {
  return preset.stages.map(s => ({ id: uid('st'), label: s.label, pct: s.pct, dueDate: '', billDate: '' }));
}
function deliverablesFor(stages) {
  return D().catalog.deliverables.map(d => ({
    id: uid('dl'), name: d.name,
    stageId: (d.stage === 'last' ? stages[stages.length - 1] : stages[0])?.id || '',
    timing: d.timing, done: false, date: ''
  }));
}

function newProject({ clientId, title, packages = [], addons = [], presetIndex = 0 }) {
  const S = D();
  const client = S.clients.find(c => c.id === clientId);
  const preset = S.catalog.splitPresets[presetIndex] || S.catalog.splitPresets[0];
  const stages = stagesFromPreset(preset);
  const items = [
    ...S.catalog.packages.filter(pk => packages.includes(pk.id)).map(itemFromPackage),
    ...S.catalog.addons.filter(a => addons.includes(a.id)).map(itemFromAddon)
  ];
  const lib = clone(S.hostingLibrary);
  const p = normaliseProject({
    id: uid('p'), clientId,
    title: title || `${clientLabel(client)} website`,
    subtitle: 'Website design & development',
    no: nextQuoteNo(client),
    date: todayISO(), validDays: S.profile.validDays || 30,
    status: 'Quoted', items,
    pricingMode: 'auto', manualTotal: 0, itemDisplay: 'scale',
    discount: 0, discountType: 'amt', gstOn: false, gstRate: 18,
    totalNote: 'Domain & hosting are paid separately by the client',
    stages, deliverables: deliverablesFor(stages),
    hosting: { include: true, checked: todayISO(), domains: [], plans: lib.plans, domainNote: lib.domainNote, hostingNote: lib.hostingNote, ownershipNote: lib.ownershipNote, yearlyTotalText: '' },
    notes: '', invoiceNo: '', invoiceDate: '',
    payments: [], links: [], changes: [], reviews: [],
    updates: [{ id: uid('up'), date: todayISO(), kind: 'Milestone', title: 'Quotation prepared', note: '' }],
    revisionsIncluded: (S.catalog.packages.filter(pk => packages.includes(pk.id)).some(pk => /2 rounds/.test(pk.features.join(' '))) ? 2 : 3),
    created: todayISO(), updated: todayISO()
  });
  p.manualTotal = totals(p).auto;
  S.projects.unshift(p);
  Store.save(true);
  return p;
}
