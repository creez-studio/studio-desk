/* Studio Desk — Excel import / export for domain & hosting lists, plus the AI research prompt.
   Sheet format (also what the AI is asked to return):
     Domains : Domain | Status | First Year | Per Year After | Registrar | Recommended | Note
     Hosting : Plan | Description | Monthly | Yearly | Renews At | Renew Unit | Recommended | Note
     Notes   : Section | Note        (Section = Domain, Hosting or Ownership)            */

const DOMAIN_COLS = ['Domain', 'Status', 'First Year', 'Per Year After', 'Registrar', 'Recommended', 'Note'];
const HOSTING_COLS = ['Plan', 'Description', 'Monthly', 'Yearly', 'Renews At', 'Renew Unit', 'Recommended', 'Note'];
/* what goes in each column, with an example — same order as the columns above */
const DOMAIN_HELP = [['Full name with its ending', 'spacemotivate.com'], ['Available or Taken', 'Available'], ['Price for the first year in ₹, number only', '499'], ['Renewal price per year in ₹', '1499'], ['Where to buy it', 'Hostinger'], ['Yes on exactly one row, else empty', 'Yes'], ['Offer terms or the page the price came from', '₹1 needs a 2-year term']];
const HOSTING_HELP = [['Plan name', 'Hostinger Premium'], ['One short line', 'Free SSL, fast in India'], ['₹ per month, number only', '149'], ['₹ per year, number only', '1788'], ['Renewal price, number only', '449'], ['mo or yr', 'mo'], ['Yes on exactly one row, else empty', 'Yes'], ['Term or caveat', '48-month term']];
const colLetter = i => String.fromCharCode(65 + i);
function layoutText() {
  const sheet = (name, cols, help) => `Sheet "${name}" (row 1 = these headers, then one ${name === 'Domains' ? 'domain' : 'plan'} per row):\n` + cols.map((c, i) => `  ${colLetter(i)}  ${c} — ${help[i][0]} (e.g. ${help[i][1]})`).join('\n');
  return `${sheet('Domains', DOMAIN_COLS, DOMAIN_HELP)}\n\n${sheet('Hosting', HOSTING_COLS, HOSTING_HELP)}\n\nSheet "Notes":\n  A  Section — Domain, Hosting or Ownership\n  B  Note — one caveat per row (e.g. Prices + 18% GST)`;
}
/* the Domains & hosting page: details typed in the prompt panel */
function hpState() {
  const pid = UI.hp && UI.hp.pid && projectById(UI.hp.pid) ? UI.hp.pid : (S.projects[0] || {}).id;
  if (!UI.hp || UI.hp.pid !== pid) {
    const p = pid && projectById(pid), c = p ? clientOf(p) : null;
    UI.hp = { pid, brand: c ? (c.company || c.name || '') : '', what: '', domains: '', endings: '.com .in .co.in .studio', note: '' };
  }
  return UI.hp;
}
function hpPrompt() { const h = hpState(); return aiPrompt(h.pid ? projectById(h.pid) : null, h); }
document.addEventListener('input', e => {
  const k = e.target.dataset && e.target.dataset.hp; if (!k) return;
  hpState()[k] = e.target.value;
  const pv = document.getElementById('hp-preview'); if (pv) pv.value = hpPrompt();
});
document.addEventListener('change', e => { if (e.target.id === 'imp-project' && UI.view === 'hosting') { UI.hp = { pid: e.target.value }; rerenderView(); } });

const ALIASES = {
  domain: ['domain', 'domainname', 'name', 'url'],
  status: ['status', 'availability', 'available', 'isavailable'],
  first: ['firstyear', 'firstyearprice', 'firstyearinr', 'firstyearcost', 'registration', 'registrationprice', 'price', 'firstyear₹'],
  renew: ['peryearafter', 'renewal', 'renewalperyear', 'renewalprice', 'renewsat', 'renew', 'yearlyrenewal', 'renewalinr'],
  registrar: ['registrar', 'provider', 'where', 'seller'],
  recommended: ['recommended', 'recommend', 'pick', 'best', 'toppick'],
  note: ['note', 'notes', 'remark', 'remarks', 'comment', 'comments'],
  plan: ['plan', 'planname', 'name', 'hosting', 'provider', 'providerplan', 'hostingplan'],
  desc: ['description', 'desc', 'features', 'details', 'bestfor'],
  monthly: ['monthly', 'permonth', 'monthlyprice', 'monthlyinr', 'month'],
  yearly: ['yearly', 'peryear', 'yearlyprice', 'yearlyinr', 'annual', 'year'],
  renews: ['renewsat', 'renewal', 'renewalprice', 'renews', 'renew'],
  unit: ['renewunit', 'unit', 'renewsper', 'per'],
  section: ['section', 'type', 'for'],
  text: ['note', 'notes', 'text']
};

const normKey = k => String(k || '').toLowerCase().replace(/\(.*?\)|\[.*?\]/g, '').replace(/[^a-z0-9]/g, '').replace(/(inr|rs|rupees)$/, '');

function pick(row, field) {
  const keys = Object.keys(row);
  for (const alias of ALIASES[field]) {
    const k = keys.find(k => normKey(k) === alias);
    if (k != null && row[k] !== '' && row[k] != null) return row[k];
  }
  return '';
}

const yes = v => /^(y|yes|true|1|✓|✔|recommended|best)$/i.test(String(v ?? '').trim());
const cleanVal = v => (typeof v === 'string' ? v.replace(/₹/g, '').trim() : v);
function normStatus(v) {
  const s = String(v ?? '').trim();
  if (!s) return 'Available';
  if (/^(taken|unavailable|registered|not available|no|false|✗|x)$/i.test(s) || /taken|not avail|registered/i.test(s)) return 'Taken';
  if (/avail|free|yes|true|✓/i.test(s)) return 'Available';
  return s;
}

function rowsFromSheet(ws) { return XLSX.utils.sheet_to_json(ws, { defval: '', raw: true }); }

/* Returns { domains, plans, notes:{domain,hosting,ownership} } */
function parseHostingWorkbook(wb) {
  const out = { domains: [], plans: [], notes: {} };
  wb.SheetNames.forEach(name => {
    const rows = rowsFromSheet(wb.Sheets[name]);
    if (!rows.length) return;
    const n = name.toLowerCase();
    const keys = Object.keys(rows[0]).map(normKey);
    const looksDomain = /domain/.test(n) || keys.includes('domain') || keys.includes('domainname');
    const looksHosting = /host|plan|server|cloud/.test(n) || keys.includes('plan') || keys.includes('monthly');
    const looksNotes = /note/.test(n) && !looksDomain && !looksHosting;
    if (/prompt|readme|help/.test(n)) return;
    if (looksNotes) {
      rows.forEach(r => {
        const sec = String(pick(r, 'section') || '').toLowerCase();
        const txt = String(pick(r, 'text') || Object.values(r).filter(Boolean).slice(-1)[0] || '').trim();
        if (!txt) return;
        const key = /own/.test(sec) ? 'ownership' : /host|plan/.test(sec) ? 'hosting' : 'domain';
        out.notes[key] = out.notes[key] ? out.notes[key] + ' ' + txt : txt;
      });
    } else if (looksDomain && !(looksHosting && /host/.test(n))) {
      rows.forEach(r => {
        const name = String(pick(r, 'domain') || '').trim().toLowerCase().replace(/^https?:\/\//, '').replace(/\/$/, '');
        if (!name) return;
        out.domains.push({
          name, status: normStatus(pick(r, 'status')),
          first: cleanVal(pick(r, 'first')), renew: cleanVal(pick(r, 'renew')),
          registrar: String(pick(r, 'registrar') || ''), recommended: yes(pick(r, 'recommended')), note: String(pick(r, 'note') || '')
        });
      });
    } else if (looksHosting) {
      rows.forEach(r => {
        const plan = String(pick(r, 'plan') || '').trim();
        if (!plan) return;
        let unit = String(pick(r, 'unit') || '').toLowerCase();
        unit = /^m/.test(unit) ? 'mo' : /^y/.test(unit) ? 'yr' : unit;
        out.plans.push({
          name: plan, desc: String(pick(r, 'desc') || ''),
          monthly: cleanVal(pick(r, 'monthly')), yearly: cleanVal(pick(r, 'yearly')), renews: cleanVal(pick(r, 'renews')),
          unit, recommended: yes(pick(r, 'recommended')), note: String(pick(r, 'note') || '')
        });
      });
    }
  });
  // only one recommended of each
  const one = list => { let seen = false; list.forEach(x => { if (x.recommended) { if (seen) x.recommended = false; seen = true; } }); };
  one(out.domains); one(out.plans);
  return out;
}

function readWorkbookFile(file) {
  return new Promise((res, rej) => {
    if (typeof XLSX === 'undefined') return rej(new Error('The Excel library did not load — check your internet connection and reload.'));
    const fr = new FileReader();
    fr.onerror = () => rej(fr.error);
    fr.onload = () => {
      try { res(XLSX.read(new Uint8Array(fr.result), { type: 'array' })); } catch (e) { rej(e); }
    };
    fr.readAsArrayBuffer(file);
  });
}

function hostingToWorkbook(h, { withPrompt = '', example = false, wanted = [] } = {}) {
  const wb = XLSX.utils.book_new();
  const dRows = (h.domains || []).map(d => [d.name, d.status, d.first, d.renew, d.registrar || '', d.recommended ? 'Yes' : '', d.note || '']);
  const pRows = (h.plans || []).map(p => [p.name, p.desc || '', p.monthly, p.yearly, p.renews, p.unit || '', p.recommended ? 'Yes' : '', p.note || '']);
  if (example && !dRows.length && wanted.length) wanted.forEach(d => dRows.push([d, '', '', '', '', '', '']));
  if (example && !dRows.length) dRows.push(['yourbrand.com', 'Available', '1*', 1499, 'Hostinger', 'Yes', ''], ['yourbrand.in', 'Taken', '', '', '', '', '']);
  const ws1 = XLSX.utils.aoa_to_sheet([DOMAIN_COLS, ...dRows]);
  const ws2 = XLSX.utils.aoa_to_sheet([HOSTING_COLS, ...pRows]);
  const notes = [['Section', 'Note']];
  if (h.domainNote) notes.push(['Domain', h.domainNote]);
  if (h.hostingNote) notes.push(['Hosting', h.hostingNote]);
  if (h.ownershipNote) notes.push(['Ownership', h.ownershipNote]);
  const ws3 = XLSX.utils.aoa_to_sheet(notes);
  ws1['!cols'] = [28, 12, 12, 14, 16, 12, 30].map(w => ({ wch: w }));
  ws2['!cols'] = [26, 40, 10, 10, 11, 11, 12, 30].map(w => ({ wch: w }));
  ws3['!cols'] = [12, 90].map(w => ({ wch: w }));
  XLSX.utils.book_append_sheet(wb, ws1, 'Domains');
  XLSX.utils.book_append_sheet(wb, ws2, 'Hosting');
  XLSX.utils.book_append_sheet(wb, ws3, 'Notes');
  if (withPrompt) {
    const ws4 = XLSX.utils.aoa_to_sheet(withPrompt.split('\n').map(l => [l]));
    ws4['!cols'] = [{ wch: 120 }];
    XLSX.utils.book_append_sheet(wb, ws4, 'AI Prompt');
  }
  return wb;
}

function downloadWorkbook(wb, name) {
  if (typeof XLSX === 'undefined') return toast('Excel library not loaded — check your connection.', 'err');
  XLSX.writeFile(wb, name.replace(/[\\/:*?"<>|]/g, '-') + '.xlsx');
}

function aiPrompt(p, o = {}) {
  const pr = D().profile;
  const c = p ? clientOf(p) : null;
  const brand = (o.brand || '').trim() || (c ? (c.company || c.name) : '[CLIENT BRAND NAME]');
  const what = (o.what || '').trim() || (c && c.tagline ? c.tagline : '[what the client does, e.g. architecture studio]');
  const wanted = String(o.domains || '').split(/[\s,]+/).map(s => s.trim().toLowerCase().replace(/^https?:\/\//, '').replace(/^www\./, '').replace(/\/.*$/, '')).filter(Boolean);
  const endings = (o.endings || '').trim();
  const pkg = p ? (p.items.filter(i => i.kind === 'package').map(i => i.name).join(' + ') || 'portfolio') : 'portfolio';
  return `I'm a freelance web designer in ${pr.location || 'India'} preparing a domain & hosting sheet for a client. Please research and fill an Excel file.

Client brand: ${brand}
What they do: ${what}
Website type: ${pkg} website (hand-coded static site with an image gallery and a small editor panel)
Currency: Indian Rupees (INR). Date checked: ${fmtDate(todayISO())}${o.note && o.note.trim() ? `\nAlso note: ${o.note.trim()}` : ''}

1) DOMAINS — ${wanted.length ? `First check these exact names the client wants, one row each, in this order:\n${wanted.map(d => '   - ' + d).join('\n')}\nThen add 4–8 close alternatives` : 'Suggest 8–12 domain names based on the brand'}${endings ? ` (preferred endings: ${endings})` : ' (.com, .in, .co.in and creative ones like .studio .design .art)'}.
Search the web live for each name (registrar search pages or WHOIS) and mark it "Available" or "Taken" — do not guess. Give the current first-year and yearly renewal price in INR from registrars popular in India (Hostinger, GoDaddy, BigRock, Namecheap), using the cheapest real offer you find, and put the source page in Note. Mark exactly ONE available name as Recommended.

2) HOSTING — List 4–6 hosting options for this kind of site: free static hosts (Cloudflare Pages, GitHub Pages, Netlify) and paid shared/cloud plans (Hostinger, Bluehost, GoDaddy) with monthly, yearly and renewal prices in INR. Mark exactly ONE as Recommended.

Return ONE downloadable .xlsx file laid out exactly like this — the headers in row 1 spelled as shown, no merged cells, no extra columns, no totals or blank rows:

${layoutText()}

Rules:
- Prices are plain numbers without the ₹ sign (e.g. 1499). Use text only for special cases: "1*" for a ₹1 offer, "≈ 199" for an estimate. Leave price cells empty for Taken domains.
- Status is "Available" or "Taken". Recommended is "Yes" or empty. Renew Unit is "mo" or "yr".
- Registrar = where to buy. Description = one short line (e.g. "Free SSL, fast in India").
- Put caveats in the Notes sheet, Section = Domain / Hosting / Ownership (e.g. "Prices + 18% GST", "₹1 offer needs a multi-year term", "Intro prices need a 48-month term"). Also list other free domain names in a Domain note.`;
}

async function copyText(t) {
  try { await navigator.clipboard.writeText(t); toast('Prompt copied — paste it into ChatGPT or Claude'); }
  catch (e) {
    const ta = document.createElement('textarea'); ta.value = t; document.body.appendChild(ta); ta.select();
    try { document.execCommand('copy'); toast('Prompt copied'); } catch (_) { toast('Copy failed — select the text manually', 'err'); }
    ta.remove();
  }
}
