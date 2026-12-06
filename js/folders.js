/* Four Fold — a folder on this computer for each project: Website (where Claude designs the site), Documents,
   Reviews, References, Logos & Images. Quotations, bills and invoices are saved as PDFs and replaced when they change;
   anything sent to the client is also kept in Documents/Sent.
   Works in the Mac app (version 3+) and in Chrome or Edge on a computer. Which projects have a folder is remembered
   on this device only, because the folder only exists here. */

const FF_DIRS = ['Website', 'Documents/Quotations', 'Documents/Bills', 'Documents/Invoices', 'Documents/Sent', 'Reviews', 'References', 'Logos & Images'];
const FF_DOC_DIR = { quote: 'Documents/Quotations', bill: 'Documents/Bills', invoice: 'Documents/Invoices', hosting: 'Documents' };

const Folders = {
  q: Promise.resolve(),
  kind() {
    if (window.SD_APP === 'mac') return window.SD_APP_VERSION >= 3 ? 'mac' : 'old-mac';
    if (!window.SD_APP && window.showDirectoryPicker) return 'fsa';
    return '';
  },
  map() { try { return JSON.parse(localStorage.getItem('ff.folders') || '{}'); } catch (e) { return {}; } },
  of(p) { return p ? this.map()[p.id] || '' : ''; },
  remember(p, rel) { const m = this.map(); if (rel) m[p.id] = rel; else delete m[p.id]; localStorage.setItem('ff.folders', JSON.stringify(m)); },
  auto() { return localStorage.getItem('ff.autoFolders') !== '0'; },
  setAuto(on) { localStorage.setItem('ff.autoFolders', on ? '1' : '0'); },
  rootName() { return localStorage.getItem('ff.rootName') || (this.kind() === 'mac' ? 'Documents/Four Fold Projects' : ''); },

  /* ---- Mac app: ask the app, it answers through window.sdFsDone ---- */
  _calls: {}, _n: 0,
  mac(op, extra = {}) {
    return new Promise((res, rej) => {
      const id = ++this._n; this._calls[id] = { res, rej };
      window.webkit.messageHandlers.sd.postMessage({ type: 'fs', op, id, ...extra });
      setTimeout(() => { if (this._calls[id]) { delete this._calls[id]; rej(new Error('The app did not answer')); } }, op === 'pick' ? 600000 : 30000);
    });
  },

  /* ---- Chrome / Edge: a folder you pick once, kept in this browser ---- */
  idb(mode, fn) {
    return new Promise((res, rej) => {
      const o = indexedDB.open('ff-folders', 1);
      o.onupgradeneeded = () => o.result.createObjectStore('h');
      o.onerror = () => rej(o.error);
      o.onsuccess = () => { const tx = o.result.transaction('h', mode), r = fn(tx.objectStore('h')); tx.oncomplete = () => res(r && r.result); tx.onerror = () => rej(tx.error); };
    });
  },
  async fsaRoot(ask) {
    let h = await this.idb('readonly', s => s.get('root')).catch(() => null);
    if (!h) { if (!ask) return null; h = await this.pickRoot(); if (!h) return null; }
    if (await h.queryPermission({ mode: 'readwrite' }) === 'granted') return h;
    if (ask && await h.requestPermission({ mode: 'readwrite' }) === 'granted') return h;
    return null;
  },
  async fsaDir(root, path) { let d = root; for (const part of path.split('/').filter(Boolean)) d = await d.getDirectoryHandle(part, { create: true }); return d; },
  async fsaWrite(root, path, blob, keep) {
    const parts = path.split('/'), name = parts.pop(), dir = await this.fsaDir(root, parts.join('/'));
    if (keep) { try { await dir.getFileHandle(name); return; } catch (e) { /* not there yet */ } }
    const w = await (await dir.getFileHandle(name, { create: true })).createWritable();
    await w.write(blob); await w.close();
  },

  /* ---- the same three things on either ---- */
  async pickRoot() {
    if (this.kind() === 'mac') { const r = await this.mac('pick'); if (r) localStorage.setItem('ff.rootName', r); return r; }
    const h = await window.showDirectoryPicker({ id: 'fourfold', mode: 'readwrite' }).catch(() => null);
    if (!h) return null;
    await this.idb('readwrite', s => s.put(h, 'root'));
    localStorage.setItem('ff.rootName', h.name);
    return h;
  },
  async mkdirs(rel, files, ask) {
    if (this.kind() === 'mac') return this.mac('mkdirs', { rel, dirs: FF_DIRS, files });
    const root = await this.fsaRoot(ask); if (!root) throw new Error('Choose where project folders go first');
    const base = await this.fsaDir(root, rel);
    for (const d of FF_DIRS) await this.fsaDir(base, d);
    for (const f of files) await this.fsaWrite(base, f.path, new Blob([f.text], { type: 'text/plain' }), true);
  },
  async write(path, blob, ask) {
    if (this.kind() === 'mac') {
      const data = await new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result).split(',')[1] || ''); r.onerror = () => rej(r.error); r.readAsDataURL(blob); });
      return this.mac('write', { path, data });
    }
    const root = await this.fsaRoot(ask); if (!root) throw new Error('Folder access needed');
    return this.fsaWrite(root, path, blob);
  },

  /* ---- projects ---- */
  folderName(p) { const cl = clientLabel(clientOf(p)) || 'Client', t = p.title || p.no; return safeName(t.toLowerCase().startsWith(cl.toLowerCase()) ? t : `${cl} — ${t}`).replace(/[\\/:*?"<>|]+/g, '-').slice(0, 90); },
  brief(p) {
    const c = clientOf(p) || {}, items = (p.items || []).map(i => i.name || i.title).filter(Boolean), dl = (p.deliverables || []).map(d => d.name).filter(Boolean);
    return [`# ${p.title || p.no}`, '', `Client: ${clientLabel(c)}${c.name && c.company ? ` (${c.name})` : ''}`, `Project no: ${p.no}`, `Started: ${p.startDate || p.date || ''}`, '',
      '## What to build', ...(items.length ? items.map(x => `- ${x}`) : ['- (see the quotation in Documents/Quotations)']), ...(dl.length ? ['', '## Deliverables', ...dl.map(x => `- ${x}`)] : []),
      ...((p.links || []).filter(l => l.url).length ? ['', '## Links', ...p.links.filter(l => l.url).map(l => `- ${l.kind}: ${l.url}`)] : []),
      '', '## Folders', '- Website/ — design and build the site here (this file is the brief).', '- Documents/ — quotation, bills and invoice, kept up to date by Four Fold; Sent/ has every PDF sent to the client.',
      '- Reviews/ — client feedback and change requests.', '- References/ — inspiration, sample sites and content from the client.', '- Logos & Images/ — brand files and photos.', ''].join('\n');
  },
  async create(p, quiet) {
    const k = this.kind();
    if (k === 'old-mac') return toast('Update the Four Fold Mac app to make project folders', 'err');
    if (!k) return toast('Project folders work in the Four Fold Mac app, or Chrome / Edge on a computer', 'err');
    const rel = this.folderName(p);
    try {
      await this.mkdirs(rel, [{ path: 'Website/PROJECT.md', text: this.brief(p) }], true);
      this.remember(p, rel);
      if (!quiet) toast(`Folder ready: ${rel}`);
      rerenderView();
      this.syncDocs(p, true);
    } catch (e) { toast(e.message || 'Could not make the folder', 'err'); }
  },
  docPath(p, d) { return `${this.of(p)}/${FF_DOC_DIR[d.kind] || 'Documents'}/${safeName(`${String(p.no).replace(/[\\/]/g, '-')} ${d.name}`)}.pdf`; },
  specOf(p, d) { const t = d.tab || ''; return d.kind === 'bill' ? buildBill(p, t.slice(5)) : d.kind === 'invoice' ? buildInvoice(p) : d.kind === 'hosting' ? buildHostingSheet(p) : buildQuotation(p); },
  /* save each document whose content changed since it was last saved (one at a time, never two PDFs at once) */
  syncDocs(p, ask) {
    if (!this.of(p) || !['mac', 'fsa'].includes(this.kind())) return this.q;
    const run = async () => {
      const sigs = JSON.parse(localStorage.getItem('ff.sigs') || '{}');
      let n = 0;
      for (const d of projectDocs(p)) {
        const spec = this.specOf(p, d), path = this.docPath(p, d), sig = String(hashStr(path + JSON.stringify(spec)));
        if (sigs[path] === sig) continue;
        const f = await specToPdfFile(spec, { scale: 1.6 });
        await this.write(path, f, ask);
        sigs[path] = sig; n++;
      }
      const c = clientOf(p);
      if (c && window.XLSX) {
        const path = `${this.of(p)}/Client data.xlsx`, rows = clientRows([c]), sig = String(hashStr(JSON.stringify(rows) + (c.notes || '')));
        if (sigs[path] !== sig) {
          const r = rows[0]; r.Notes = c.notes || '';
          await this.write(path, sheetBlob([r], 'Client'), ask); sigs[path] = sig; n++;
        }
      }
      localStorage.setItem('ff.sigs', JSON.stringify(sigs));
      if (n && ask) toast(`${n} document${n > 1 ? 's' : ''} saved to the project folder`);
    };
    return (this.q = this.q.then(run).catch(e => console.warn('Folder save:', e.message)));
  },
  /* a copy of exactly what went to the client */
  saveSent(p, spec, file) {
    if (!spec || !['mac', 'fsa'].includes(this.kind())) return;
    this.q = this.q.then(async () => {
      if (!this.of(p)) { const rel = this.folderName(p); await this.mkdirs(rel, [{ path: 'Website/PROJECT.md', text: this.brief(p) }], true); this.remember(p, rel); }
      const f = file || await specToPdfFile(spec, { scale: 1.6 }), name = safeName(spec.filename) + '.pdf';
      await this.write(`${this.of(p)}/Documents/Sent/${todayISO()} ${name}`, f, true);
      toast(`Saved to ${this.of(p)} / Documents / Sent`);
    }).catch(e => { console.warn('Sent copy:', e.message); toast('Sent, but the PDF could not be saved to the project folder: ' + (e.message || ''), 'err'); });
    this.syncDocs(p);
  }
};
const hashStr = s => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h >>> 0; };
window.sdFsDone = (id, ok, r) => { const c = Folders._calls[id]; if (!c) return; delete Folders._calls[id]; ok ? c.res(r) : c.rej(new Error(r || 'Could not save')); };

/* after edits settle, keep the open project's PDFs in step */
(() => {
  const save = Store.save.bind(Store);
  let t = 0;
  Store.save = function (now) {
    save(now);
    clearTimeout(t);
    t = setTimeout(() => { const p = typeof cur === 'function' && UI.view === 'project' ? cur() : null; if (p && Folders.of(p)) Folders.syncDocs(p); }, 6000);
  };
})();

/* the card on a project page */
function secFolder(p) {
  const k = Folders.kind(), rel = Folders.of(p);
  const head = `<div class="card-h"><h3>Project folder</h3><span class="mut sm">On this computer</span></div>`;
  if (!k) return `<section class="card">${head}<p class="mut sm">Folders for the website, documents, reviews, references and images can be made from the Four Fold Mac app, or Chrome / Edge on a computer.</p></section>`;
  if (k === 'old-mac') return `<section class="card">${head}<p class="mut sm">Install the new Four Fold Mac app to make project folders here.</p></section>`;
  if (!rel) return `<section class="card">${head}<p class="sm">One folder with <b>Website</b> (Claude designs the site here), <b>Documents</b>, <b>Reviews</b>, <b>References</b> and <b>Logos &amp; Images</b>. Quotations and bills save there and update when you change them.</p>
    <div class="acts">${btn(ico('folder') + 'Create project folder', 'folder-create', '', 'sm pri')}${btn('Choose location', 'folder-root', '', 'sm')}</div>
    <p class="mut sm">Location: ${esc(Folders.rootName() || 'not chosen yet')}</p></section>`;
  return `<section class="card">${head}<div class="ff-path">${ico('folder')}<span><b>${esc(rel)}</b><small>${esc(Folders.rootName())}</small></span></div>
    <div class="ff-dirs">${FF_DIRS.filter(d => !d.startsWith('Documents/') || d === 'Documents/Sent').map(d => `<em>${esc(d.replace('Documents/Sent', 'Documents · Sent'))}</em>`).join('')}</div>
    <div class="acts">${k === 'mac' ? btn('Show in Finder', 'folder-open', '', 'sm') : ''}${btn('Save documents now', 'folder-sync', '', 'sm')}${btn('Change location', 'folder-root', '', 'sm ghost')}${btn('Forget', 'folder-forget', '', 'sm ghost')}</div>
    <p class="mut sm">Documents are saved again a few seconds after any change. Sent PDFs are kept in Documents/Sent.</p></section>`;
}

/* settings card */
function secFolderSettings() {
  const k = Folders.kind();
  if (!k || k === 'old-mac') return '';
  return `<section class="card"><div class="card-h"><h3>Project folders</h3><span class="mut sm">This computer</span></div>
    <div class="ff-path">${ico('folder')}<span><b>${esc(Folders.rootName() || 'Not chosen yet')}</b><small>Where new project folders are made</small></span></div>
    <label class="chk" style="margin:10px 0"><input type="checkbox" data-act="folder-auto"${Folders.auto() ? ' checked' : ''}><span>Make a folder automatically for every new project</span></label>
    <div class="acts">${btn('Choose folder…', 'folder-root', '', 'sm')}</div></section>`;
}

function folderAction(act, a, p) {
  if (!act.startsWith('folder-')) return false;
  switch (act) {
    case 'folder-create': if (p) Folders.create(p); break;
    case 'folder-sync': if (p) { localStorage.removeItem('ff.sigs'); toast('Saving documents…'); Folders.syncDocs(p, true); } break;
    case 'folder-open': if (p) Folders.mac('open', { path: Folders.of(p) }).catch(e => toast(e.message, 'err')); break;
    case 'folder-forget': if (p && confirm('Stop saving to this folder? The folder and its files stay on your computer.')) { Folders.remember(p, ''); rerenderView(); } break;
    case 'folder-root': Folders.pickRoot().then(r => { if (r) { toast('New project folders will be made there'); if (UI.draft && $('.np-folder')) renderNewProjectModal(); else rerenderView(); } }); break;
    case 'folder-auto': Folders.setAuto(a.checked); toast(a.checked ? 'New projects get a folder automatically' : 'Folders only when you ask'); break;
  }
  return true;
}
