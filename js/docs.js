/* Studio Desk — printable A4 documents (quotation, bill, invoice, hosting sheet, rate card).
   Each builder returns { filename, groups:[{ title, sub, meta, blocks:[html] }] };
   renderDoc() pours the blocks into A4 pages and starts a new page when one is full. */

/* ---------- shared pieces ---------- */
const check = '<span class="ck">✓</span>';

function label(t) { return `<div class="sec-label">${esc(t)}</div>`; }

function lowerFirst(s) { s = String(s || ''); return s ? s[0].toLowerCase() + s.slice(1) : s; }

function logoCircle(c) {
  if (c.logo) return `<div class="logo-c"><img src="${c.logo}" alt=""></div>`;
  const words = String(c.company || '').trim();
  if (!words || words.length > 22) return `<div class="logo-c"><span class="logo-t big">${esc(initials(c.company || c.name))}</span></div>`;
  return `<div class="logo-c"><span class="logo-t">${esc(words)}.</span></div>`;
}

function clientLines(c) {
  /* only what a document needs: company (or contact), email, phone; GSTIN when set */
  const lines = [];
  const other = c.name && c.company ? c.company : '';
  if (other) lines.push(esc(other));
  if (c.email) lines.push(esc(c.email));
  const ph = [c.phone, c.phone2].filter(Boolean).join(' · ');
  if (ph) lines.push(esc(ph));
  if (c.gstin) lines.push('GSTIN ' + esc(c.gstin));
  return lines.join('<br>');
}

function profileLines(pr) {
  const lines = [pr.studio, pr.email, pr.phone, pr.location, pr.website].filter(Boolean).map(esc);
  if (pr.gstin) lines.push('GSTIN ' + esc(pr.gstin));
  return lines.join('<br>');
}

function partiesBlock(c, pr, forLabel = 'Prepared for', byLabel = 'Prepared by') {
  const clientName = c.name || c.company || 'Client';
  return `<div class="parties">
    <div class="party">
      <div class="p-label">${esc(forLabel)}</div>
      <div class="party-row">${logoCircle(c)}
        <div><div class="p-name">${esc(clientName)}</div><div class="p-lines">${clientLines(c)}</div></div>
      </div>
    </div>
    <div class="party by">
      <div class="p-label">${esc(byLabel)}</div>
      <div class="party-row">${pr.logo ? `<div class="logo-c sm"><img src="${pr.logo}" alt=""></div>` : ''}
        <div><div class="p-name">${esc(pr.name)}</div><div class="p-lines">${profileLines(pr)}</div></div>
      </div>
    </div>
  </div>`;
}

function headerMeta(rows) {
  return rows.filter(r => r && r[1]).map((r, i) =>
    i === 0 && r[0] === 'No.' ? `<div class="m-no">No. ${esc(r[1])}</div>` : `<div>${esc(r[0])}&nbsp; ${esc(r[1])}</div>`
  ).join('');
}

function payDetailsCard(pr) {
  const rows = [];
  if (pr.upi) rows.push(`<div><b>UPI</b>&nbsp; ${esc(pr.upi)}</div>`);
  if (pr.bank) rows.push(`<div><b>Bank transfer</b>&nbsp; ${esc(pr.bank)}</div>`);
  if (pr.showAccount && (pr.accountNo || pr.ifsc || pr.accountName)) {
    if (pr.accountName) rows.push(`<div><b>A/c name</b>&nbsp; ${esc(pr.accountName)}</div>`);
    if (pr.accountNo) rows.push(`<div><b>A/c no.</b>&nbsp; ${esc(pr.accountNo)}</div>`);
    if (pr.ifsc) rows.push(`<div><b>IFSC</b>&nbsp; ${esc(pr.ifsc)}</div>`);
  } else if (pr.bankNote) rows.push(`<div class="mut">${esc(pr.bankNote)}</div>`);
  return `<div class="pcard">${rows.join('')}</div>`;
}

function unitText(it) {
  const q = num(it.qty || 1);
  if (it.unit) return `${q} ${esc(it.unit)}${q === 1 ? '' : 's'}`;
  return q > 1 ? `× ${q}` : '';
}

function stepsBlock(steps) {
  return `${label('How it works')}<div class="steps">${steps.map((s, i) => `
    <div class="step"><div class="s-n">${String(i + 1).padStart(2, '0')}</div><div class="s-t">${esc(s.title)}</div><div class="s-d">${esc(s.desc)}</div></div>`).join('')}</div>`;
}

/* ---------- domain & hosting tables (quotation page 2 / standalone sheet) ---------- */
function hostingBlocks(p, pr) {
  const h = p.hosting;
  const blocks = [];
  if (h.domains.length) {
    blocks.push(`${label('Domain name')}
      <table class="tbl">
        <thead><tr><th>Name</th><th>Status</th><th class="r">First year</th><th class="r">Per year after</th></tr></thead>
        <tbody>${h.domains.map(d => {
          const taken = /taken|unavail|registered|no/i.test(d.status || '') && !/^avail/i.test(d.status || '');
          return `<tr class="${d.recommended ? 'rec' : ''} ${taken ? 'taken' : ''}">
            <td><span class="dn">${esc(d.name)}</span>${d.recommended ? '<span class="rec-tag">Recommended</span>' : ''}${d.note ? `<div class="sub">${esc(d.note)}</div>` : ''}</td>
            <td><span class="pill ${taken ? 'pill-off' : 'pill-on'}">${esc(d.status || (taken ? 'Taken' : 'Available'))}</span></td>
            <td class="r">${taken ? '—' : esc(fmtPrice(d.first))}</td>
            <td class="r ${d.recommended ? 'b' : ''}">${taken ? '—' : esc(fmtPrice(d.renew))}</td></tr>`;
        }).join('')}</tbody>
      </table>${h.domainNote ? `<p class="fine">${esc(h.domainNote)}</p>` : ''}`);
  }
  if (h.plans.length) {
    blocks.push(`${label('Hosting')}
      <table class="tbl">
        <thead><tr><th>Plan</th><th class="r">Monthly</th><th class="r">Yearly</th><th class="r">Renews at</th></tr></thead>
        <tbody>${h.plans.map(pl => {
          const ren = fmtPrice(pl.renews);
          const unit = pl.unit && ren !== '—' && !/\//.test(ren) ? ` /${esc(pl.unit)}` : '';
          return `<tr class="${pl.recommended ? 'rec' : ''}">
            <td><span class="${pl.recommended ? 'b' : ''}">${esc(pl.name)}</span>${pl.recommended ? '<span class="rec-tag">Recommended</span>' : ''}${pl.desc || pl.note ? `<div class="sub">${esc([pl.desc, pl.note].filter(Boolean).join(' · '))}</div>` : ''}</td>
            <td class="r ${pl.recommended ? 'b' : ''}">${esc(fmtPrice(pl.monthly))}</td>
            <td class="r ${pl.recommended ? 'b' : ''}">${esc(fmtPrice(pl.yearly))}</td>
            <td class="r">${esc(ren)}${unit}</td></tr>`;
        }).join('')}</tbody>
      </table>${h.hostingNote ? `<p class="fine">${esc(h.hostingNote)}</p>` : ''}`);
  }
  const y = yearlyCost(h);
  if (y.dom || y.plan) {
    const totalText = h.yearlyTotalText || ('≈ ' + inr(Math.round(y.total / 100) * 100 || y.total));
    blocks.push(`${label('Your yearly cost')}
      <div class="ycost">
        <div class="yc"><div class="yc-l">Domain</div><div class="yc-v">${inr(y.dVal)} <small>/ year</small></div></div>
        <div class="yc"><div class="yc-l">Hosting</div><div class="yc-v">${inr(y.hVal)} <small>/ year</small></div></div>
        <div class="yc dark"><div class="yc-l">Total running</div><div class="yc-v">${esc(totalText)} <small>/ year</small></div></div>
      </div>${h.ownershipNote ? `<p class="fine">${esc(h.ownershipNote)}</p>` : ''}`);
  }
  return blocks;
}

function quotePaymentBlock(p, pr) {
  const m = money(p);
  const n = p.stages.length;
  const lines = p.stages.map((s, i) => `<div class="stg"><span class="stg-n">Stage ${i + 1}</span><span>${esc(s.label)} · ${+num(s.pct).toFixed(2)}%</span><b>${inr(m.amounts[i])}</b></div>`);
  m.tbd.forEach(it => lines.push(`<div class="mut">${esc(it.name)} billed separately</div>`));
  const note = n > 1 ? `<div class="stg-note">The total is split into ${n} stages. A separate bill is sent at each stage, and work moves to the next stage once that bill is paid.</div>` : '';
  return `${label('Payment stages & billing')}<div class="pay2"><div class="pcard">${lines.join('')}${note}</div>${payDetailsCard(pr)}</div>`;
}

/* ---------- QUOTATION ---------- */
function buildQuotation(p) {
  const pr = D().profile, c = clientOf(p), m = money(p);
  const amts = lineAmounts(p);
  const hide = m.manual && p.itemDisplay === 'hide';
  const packs = p.items.map((it, i) => ({ it, amt: amts[i] })).filter(x => x.it.kind === 'package');
  const extras = p.items.map((it, i) => ({ it, amt: amts[i] })).filter(x => x.it.kind !== 'package');

  const rightOf = ({ it, amt }) => {
    if (it.mode === 'included') return '<span class="b">Included</span>';
    if (it.mode === 'tbd') return '<span class="acc b">Additional charge</span>';
    if (hide) return '<span class="mut">In scope</span>';
    const u = unitText(it);
    return `${u ? `<span class="mut">${u} · </span>` : ''}<span class="b">${inr(amt)}</span>`;
  };
  const extraRows = extras.map(x => `<div class="xrow"><div><b>${esc(x.it.name)}</b> <span class="mut">${esc(x.it.desc || '')}</span></div><div class="xr">${rightOf(x)}</div></div>`).join('');

  const blocks = [partiesBlock(c, pr)];
  packs.forEach((x, i) => {
    const isLast = i === packs.length - 1;
    const feats = (x.it.features || []).filter(Boolean);
    blocks.push(`${i === 0 ? label(packs.length > 1 ? 'Packages' : 'Package') : ''}
      <div class="pkg">
        <div class="pkg-h"><div><div class="pkg-n">${esc(x.it.name)}${num(x.it.qty) > 1 ? ` <span class="mut">× ${num(x.it.qty)}</span>` : ''}</div><div class="pkg-d">${esc(x.it.desc || '')}</div></div>
          ${hide ? '' : `<div class="pkg-p">${inr(x.amt)}${m.hasTbd && isLast ? '<span class="acc">+</span>' : ''}</div>`}</div>
        ${feats.length ? `<div class="feats">${feats.map(f => `<div>${check}${esc(f)}</div>`).join('')}</div>` : ''}
        ${isLast && extraRows ? `<div class="xrows">${extraRows}</div>` : ''}
      </div>`);
  });
  if (!packs.length && extras.length) blocks.push(`${label('Scope of work')}<div class="pkg"><div class="xrows first">${extraRows}</div></div>`);

  const breakdown = [];
  if (!m.manual && (m.discount || m.gst)) {
    breakdown.push(`Subtotal ${inr(m.subtotal)}`);
    if (m.discount) breakdown.push(`Discount −${inr(m.discount)}`);
    if (m.gst) breakdown.push(`GST ${num(p.gstRate)}% ${inr(m.gst)}`);
  }
  const suffix = m.tbd.length ? `<span class="acc tsuf">+ ${esc(m.tbd.map(t => t.name).join(' & '))}</span>` : '';
  blocks.push(`<div class="totalbar"><div><div class="tb-l">Total</div><div class="tb-n">${esc(p.totalNote || '')}</div>${breakdown.length ? `<div class="tb-n sm">${breakdown.join(' · ')}</div>` : ''}</div>
    <div class="tb-v">${inr(m.total)}${suffix}</div></div>`);
  blocks.push(stepsBlock(D().catalog.steps));
  if (p.notes) blocks.push(`${label('Notes')}<div class="notes">${esc(p.notes).replace(/\n/g, '<br>')}</div>`);

  const groups = [{
    title: 'Quotation', sub: p.subtitle || 'Website design & development',
    meta: headerMeta([['No.', p.no], ['Date', fmtDate(p.date)], ['Valid', p.validDays ? `${p.validDays} days` : '']]),
    blocks
  }];
  const hb = p.hosting.include ? hostingBlocks(p, pr) : [];
  if (hb.length) {
    groups.push({
      title: 'Domain & Hosting', sub: 'Running costs · paid by client',
      meta: `<div class="m-no">${esc(clientLabel(c))}</div>${p.hosting.checked ? `<div>Checked ${esc(fmtDate(p.hosting.checked))}</div>` : ''}`,
      blocks: [...hb, quotePaymentBlock(p, pr)]
    });
  } else blocks.push(quotePaymentBlock(p, pr));

  return { filename: `${clientLabel(c)} - Quotation ${p.no}`, groups };
}

/* ---------- BILL (one per payment stage) ---------- */
function buildBill(p, stageId) {
  const pr = D().profile, c = clientOf(p), m = money(p);
  const idx = Math.max(0, p.stages.findIndex(s => s.id === stageId));
  const st = p.stages[idx];
  if (!st) return { filename: 'Bill', groups: [{ title: 'Bill', sub: 'Add a payment stage first', meta: '', blocks: ['<p class="mut">This project has no payment stages yet.</p>'] }] };
  const amt = m.amounts[idx];
  const al = m.alloc[idx];
  const billNo = `${p.no}-B${idx + 1}`;
  const pkgNames = p.items.filter(i => i.kind === 'package').map(i => i.name).join(' + ') || p.title;
  const payLine = parts => parts.map(x => `${esc(fmtDate(x.pay.date, 'short'))}${x.pay.method ? ' · ' + esc(x.pay.method) : ''}${x.pay.ref ? ' · Ref ' + esc(x.pay.ref) : ''} (${inr(x.amount)})`).join('; ');
  const pill = (a, i) => a.paid ? `<span class="pill pill-on">Paid ${esc(fmtDate(a.doneDate, 'short'))}</span>`
    : a.partial ? `<span class="pill pill-part">${inr(a.got)} received</span>`
    : a.overdue ? `<span class="pill pill-late">Overdue</span>`
    : `<span class="pill pill-off">${i === idx ? 'Due now' : a.dueDate ? 'Due ' + esc(fmtDate(a.dueDate, 'short')) : 'Upcoming'}</span>`;

  const blocks = [partiesBlock(c, pr, 'Billed to', 'From')];
  blocks.push(`<div class="summary">
      <div><div class="p-label">Project</div><div class="sm-v">${esc(p.title)}</div><div class="mut sm">${esc(pkgNames)} · Ref. quotation ${esc(p.no)}</div></div>
      <div class="r"><div class="p-label">Project total</div><div class="sm-v">${inr(m.total)}</div><div class="mut sm">Stage ${idx + 1} of ${p.stages.length}${al.dueDate ? ' · due ' + esc(fmtDate(al.dueDate, 'short')) : ''}</div></div>
    </div>`);
  blocks.push(al.paid
    ? `<div class="totalbar"><div><div class="tb-l">Amount received</div><div class="tb-n">${esc(st.label)} · ${+num(st.pct).toFixed(2)}%</div><div class="tb-n sm">${payLine(al.parts)}</div></div><div class="tb-v">${inr(al.got)}<span class="stamp">Paid</span></div></div>`
    : al.partial
    ? `<div class="totalbar"><div><div class="tb-l">Balance due on this stage</div><div class="tb-n">${esc(st.label)} · ${inr(al.due)} — received ${inr(al.got)}</div><div class="tb-n sm">${payLine(al.parts)}</div></div><div class="tb-v">${inr(al.left)}</div></div>`
    : `<div class="totalbar"><div><div class="tb-l">Amount due</div><div class="tb-n">${esc(st.label)} · ${+num(st.pct).toFixed(2)}% of ${inr(m.total)}</div></div><div class="tb-v">${inr(amt)}</div></div>`);

  blocks.push(`${label('Payment schedule')}
    <table class="tbl"><thead><tr><th>Stage</th><th class="r">Share</th><th class="r">Amount</th><th class="r">Status</th></tr></thead>
    <tbody>${p.stages.map((s, i) => `<tr class="${i === idx ? 'rec' : ''}"><td>${esc(s.label)}${i === idx ? '<span class="rec-tag">This bill</span>' : ''}</td><td class="r">${+num(s.pct).toFixed(2)}%</td><td class="r">${inr(m.amounts[i])}</td>
      <td class="r">${pill(m.alloc[i], i)}</td></tr>`).join('')}</tbody></table>
    <div class="kv3"><div><span>Received to date</span><b>${inr(m.received)}</b></div><div><span>Balance after this ${al.paid ? 'payment' : 'bill'}</span><b>${inr(Math.max(0, m.balance - (al.paid ? 0 : al.left)))}</b></div></div>`);

  const dl = p.deliverables.filter(d => d.stageId === st.id);
  const before = dl.filter(d => d.timing === 'before'), after = dl.filter(d => d.timing !== 'before');
  const dlList = arr => arr.length ? arr.map(d => `<div class="dl ${d.done ? 'done' : ''}"><span class="dl-i">${d.done ? '✓' : '○'}</span><div>${esc(d.name)}${d.done && d.date ? `<div class="sub">Delivered ${esc(fmtDate(d.date, 'short'))}</div>` : (d.done ? '' : '<div class="sub">Pending</div>')}</div></div>`).join('') : '<div class="mut sm">—</div>';
  if (dl.length) {
    blocks.push(`${label('Deliverables')}
      <div class="pay2">
        <div class="pcard"><div class="p-label">Delivered before this payment</div>${dlList(before)}</div>
        <div class="pcard"><div class="p-label">Delivered after this payment</div>${dlList(after)}</div>
      </div>`);
  }
  if (!al.paid) blocks.push(`${label('Pay to')}<div class="pay2">${payDetailsCard(pr)}<div class="pcard"><div class="mut">Please share the payment reference once paid.</div>${m.tbd.length ? `<div class="mut">${esc(m.tbd.map(t => t.name).join(', '))} billed separately.</div>` : ''}</div></div>`);

  return {
    filename: `${clientLabel(c)} - Bill ${billNo}${al.paid ? ' (paid)' : ''}`,
    groups: [{
      title: 'Bill', sub: st.label + (al.paid ? ' · paid' : al.partial ? ' · part paid' : ''),
      meta: headerMeta([['No.', billNo], ['Date', fmtDate(st.billDate || al.doneDate || todayISO())], ['Ref.', p.no]]),
      blocks
    }]
  };
}

/* ---------- INVOICE (final) ---------- */
function buildInvoice(p) {
  const pr = D().profile, c = clientOf(p), m = money(p);
  const amts = lineAmounts(p);
  const hide = m.manual && p.itemDisplay === 'hide';
  const invNo = p.invoiceNo || `${p.no}-INV`;

  const rows = p.items.map((it, i) => {
    let rate = '', amt = '';
    if (it.mode === 'included') { rate = '—'; amt = 'Included'; }
    else if (it.mode === 'tbd') { rate = '—'; amt = '<span class="acc">Billed separately</span>'; }
    else if (hide) { rate = '—'; amt = 'In total'; }
    else { const q = num(it.qty || 1); rate = inr(amts[i] / (q || 1)); amt = inr(amts[i]); }
    return `<tr><td class="n">${i + 1}</td><td><b>${esc(it.name)}</b>${it.desc ? `<div class="sub">${esc(it.desc)}</div>` : ''}</td><td class="r">${esc(String(num(it.qty || 1)))}${it.unit ? ' ' + esc(it.unit) : ''}</td><td class="r">${rate}</td><td class="r b">${amt}</td></tr>`;
  }).join('');

  const tot = [];
  if (!m.manual) {
    tot.push(['Subtotal', inr(m.subtotal)]);
    if (m.discount) tot.push(['Discount', '−' + inr(m.discount)]);
    if (m.gst) tot.push([`GST ${num(p.gstRate)}%`, inr(m.gst)]);
  }
  tot.push(['Total', inr(m.total)]);
  paymentsSorted(p).forEach(x => {
    tot.push([`Received · ${esc(fmtDate(x.date, 'short'))}<small>${[x.method, x.ref ? 'Ref ' + x.ref : ''].filter(Boolean).map(esc).join(' · ')}</small>`, '−' + inr(x.amount)]);
  });

  const blocks = [partiesBlock(c, pr, 'Billed to', 'From')];
  blocks.push(`${label('Work delivered')}
    <table class="tbl"><thead><tr><th class="n">#</th><th>Description</th><th class="r">Qty</th><th class="r">Rate</th><th class="r">Amount</th></tr></thead><tbody>${rows}</tbody></table>
    <div class="tots">${tot.map(t => `<div class="${t[0] === 'Total' ? 'big' : ''}"><span>${t[0]}</span><b>${t[1]}</b></div>`).join('')}</div>`);

  blocks.push(m.balance <= 0
    ? `<div class="totalbar"><div><div class="tb-l">Balance due</div><div class="tb-n">Paid in full — thank you</div></div><div class="tb-v">₹0<span class="stamp">Paid</span></div></div>`
    : `<div class="totalbar"><div><div class="tb-l">Balance due</div><div class="tb-n">${esc(p.totalNote || '')}</div></div><div class="tb-v">${inr(m.balance)}</div></div>`);

  const dlCard = p.deliverables.length
    ? `<div class="pcard"><div class="p-label">Deliverables</div>${p.deliverables.map(d => `<div class="dl ${d.done ? 'done' : ''}"><span class="dl-i">${d.done ? '✓' : '○'}</span><div class="${d.done ? '' : 'mut'}">${esc(d.name)}</div></div>`).join('')}</div>`
    : '';
  const payCard = payDetailsCard(pr).replace('<div class="pcard">', `<div class="pcard"><div class="p-label">Payment details</div>`)
    .replace(/<\/div>$/, `${pr.thanks ? `<div class="thx">${esc(pr.thanks)}</div>` : ''}${m.tbd.length ? `<div class="mut">${esc(m.tbd.map(t => t.name).join(', '))} billed separately.</div>` : ''}${p.notes ? `<div class="mut">${esc(p.notes)}</div>` : ''}</div>`);
  blocks.push(`${label(dlCard ? 'Handover & payment' : 'Payment details')}<div class="pay2">${dlCard}${payCard}</div>`);

  return {
    filename: `${clientLabel(c)} - Invoice ${invNo}`,
    groups: [{
      title: 'Invoice', sub: p.subtitle || 'Website design & development',
      meta: headerMeta([['No.', invNo], ['Date', fmtDate(p.invoiceDate || todayISO())], ['Ref.', p.no]]),
      blocks
    }]
  };
}

/* ---------- HOSTING SHEET (standalone) ---------- */
function buildHostingSheet(p) {
  const pr = D().profile, c = clientOf(p);
  const hb = hostingBlocks(p, pr);
  return {
    filename: `${clientLabel(c)} - Domain & Hosting`,
    groups: [{
      title: 'Domain & Hosting', sub: 'Running costs · paid by client',
      meta: `<div class="m-no">${esc(clientLabel(c))}</div>${p.hosting.checked ? `<div>Checked ${esc(fmtDate(p.hosting.checked))}</div>` : ''}`,
      blocks: hb.length ? hb : ['<p class="mut">No domains or hosting plans yet — import an Excel sheet or add rows in the project.</p>']
    }]
  };
}

/* ---------- RATE CARD (from Services & Rates) ---------- */
function buildRateCard(opts = {}) {
  const pr = D().profile, cat = D().catalog;
  const blocks = [];
  blocks.push(`<p class="lead">${esc(cat.intro)}</p>`);
  blocks.push(`${label('What I build')}<div class="cards3">${cat.whatIBuild.map(w => `<div class="wcard"><div class="w-t">${esc(w.title)}</div><div class="w-d">${esc(w.desc)}</div></div>`).join('')}</div>`);
  blocks.push(`${label('Packages & pricing')}<div class="cards3">${cat.packages.map(pk => `<div class="rcard"><div class="rc-h"><div class="rc-n">${esc(pk.name)}</div><div class="rc-t">${esc(pk.tagline)}</div><div class="rc-p">${inr(pk.price)}</div></div>
     <div class="rc-f">${pk.features.map(f => `<div><span class="acc">—</span> ${esc(f)}</div>`).join('')}</div></div>`).join('')}</div>${cat.rangeNote ? `<p class="fine c">${esc(cat.rangeNote)}</p>` : ''}`);
  blocks.push(`${label('Included in every package')}<div class="dash">${cat.included.map(x => `<div><span class="acc">—</span> ${esc(x)}</div>`).join('')}</div>`);
  blocks.push(`<div class="callout">${label('Not included — paid by the client')}<div class="dash">${cat.notIncluded.map(x => `<div><span class="acc">—</span> ${esc(x)}</div>`).join('')}</div></div>`);
  blocks.push(`${label('Optional add-ons')}<div class="dash two">${cat.addons.filter(a => a.mode !== 'included').map(a => `<div><span class="acc">—</span> ${esc(a.name)}${a.desc ? ` <span class="mut">· ${esc(a.desc)}</span>` : ''}${opts.addonPrices ? ` <b>${a.mode === 'tbd' ? 'on quote' : 'from ' + inr(a.price) + (a.unit ? ' / ' + esc(a.unit) : '')}</b>` : ''}</div>`).join('')}</div>`);
  blocks.push(stepsBlock(cat.steps));
  blocks.push(`${label('Payment terms')}<div class="dash">${cat.paymentTerms.map(x => `<div><span class="acc">—</span> ${esc(x)}</div>`).join('')}${pr.upi || pr.bank ? `<div><span class="acc">—</span> Pay by ${[pr.upi ? `UPI (${esc(pr.upi)})` : '', pr.bank ? `bank transfer — ${esc(pr.bank)}` : ''].filter(Boolean).join(' or ')}.</div>` : ''}</div>`);
  return {
    filename: `${pr.name} - Services & Rate Card ${new Date().getFullYear()}`,
    groups: [{
      title: 'Web Design & Development', sub: `Services & rate card · ${new Date().getFullYear()}`,
      meta: `<div class="m-no">${esc(pr.name)}</div><div>${esc(pr.email)}</div><div>${esc(pr.location)}</div>`,
      blocks
    }]
  };
}

/* ---------- page engine ---------- */
function makePage(g, cont) {
  const pr = D().profile;
  const el = document.createElement('div');
  el.className = 'doc-page';
  el.style.setProperty('--acc', pr.accent || '#e53935');
  el.innerHTML = `
    <header class="dh ${cont ? 'cont' : ''} ${String(g.title).length > 18 ? 'long' : ''}"><div><h1>${esc(g.title)}${cont ? ' <span>continued</span>' : ''}</h1>${cont ? '' : `<div class="dh-sub">${esc(g.sub || '')}</div>`}</div><div class="dh-meta">${cont ? '' : g.meta || ''}</div></header>
    <div class="db"></div>
    <footer class="df"><div><b>${esc(pr.name)}</b>${pr.studio ? ' · ' + esc(pr.studio) : ''}</div><div>${esc(pr.email)}</div><div class="pn"></div></footer>`;
  return { el, body: el.querySelector('.db'), num: el.querySelector('.pn') };
}

function renderDoc(container, spec) {
  container.innerHTML = '';
  const pages = [];
  spec.groups.forEach(g => {
    let pg = makePage(g, false);
    container.appendChild(pg.el); pages.push(pg);
    g.blocks.filter(Boolean).forEach(html => {
      const blk = document.createElement('div');
      blk.className = 'blk';
      blk.innerHTML = html;
      pg.body.appendChild(blk);
      if (pg.body.scrollHeight > pg.body.clientHeight + 2 && pg.body.children.length > 1) {
        blk.remove();
        pg = makePage(g, true);
        container.appendChild(pg.el); pages.push(pg);
        pg.body.appendChild(blk);
      }
    });
  });
  pages.forEach((pg, i) => (pg.num.textContent = `${i + 1} / ${pages.length}`));
  return pages.length;
}

/* Print = "Save as PDF" in the browser dialog: crisp vector text, real A4 pages. */
function printSpec(spec) {
  const root = $('#print-root');
  renderDoc(root, spec);
  const old = document.title;
  document.title = spec.filename.replace(/[\\/:*?"<>|]/g, '-');
  const restore = () => { document.title = old; window.removeEventListener('afterprint', restore); };
  window.addEventListener('afterprint', restore);
  setTimeout(() => window.print(), 60);
}
