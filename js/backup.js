/* Studio Desk — automatic backups on a timer, into a folder you choose.
   Choosing a folder needs Chrome or Edge on a computer; other browsers save to Downloads.
   A web page can only do this while it is open, so an overdue backup runs as soon as the app is opened. */

const BK_CFG = 'studioDesk.backup';   // settings for this browser only; not part of the backup file
const BK_HOURS = [1, 2, 3, 5, 8, 12, 24];
const BK_DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const BK_RETRY = 5 * 60 * 1000;

const Backup = {
  cfg: null, dir: null, perm: 'none', busy: false, started: false, lastRun: 0,
  canPick: typeof window.showDirectoryPicker === 'function',
  read() {
    let c = {};
    try { c = JSON.parse(localStorage.getItem(BK_CFG) || '{}') || {}; } catch (e) { c = {}; }
    this.cfg = { auto: false, every: 5, last: 0, lastName: '', where: '', error: '', failed: 0, history: [], ...c };
    return this.cfg;
  },
  write(patch) {
    this.read();
    Object.assign(this.cfg, patch);
    try { localStorage.setItem(BK_CFG, JSON.stringify(this.cfg)); } catch (e) { /* storage full: lastRun still stops repeats */ }
  },
  nextAt() { const last = Math.max(this.cfg.last, this.lastRun); return last ? last + this.cfg.every * 36e5 : Date.now(); },
  due() { return this.cfg.auto && Date.now() >= this.nextAt() && Date.now() - this.cfg.failed > BK_RETRY; },
  blocked() { return !!this.dir && this.perm !== 'granted'; },
  hasData() { const d = Store.data; return !!(d && (d.clients.length || d.projects.length)); }
};

/* ---------- remembering the chosen folder (a folder handle can only live in IndexedDB) ---------- */
function bkStore(mode, fn) {
  return new Promise((res, rej) => {
    const open = indexedDB.open(BK_CFG, 1);
    open.onupgradeneeded = () => open.result.createObjectStore('kv');
    open.onerror = () => rej(open.error);
    open.onsuccess = () => {
      const db = open.result, tx = db.transaction('kv', mode), req = fn(tx.objectStore('kv'));
      tx.oncomplete = () => { db.close(); res(req.result); };
      tx.onerror = tx.onabort = () => { db.close(); rej(tx.error); };
    };
  });
}

/* Studio-Desk-backup_2026-12-04_Friday_14-45-09.json — date first, so the folder sorts oldest to newest */
function backupName(d = new Date()) {
  const p = n => String(n).padStart(2, '0');
  return `Studio-Desk-backup_${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}_${BK_DAYS[d.getDay()]}_${p(d.getHours())}-${p(d.getMinutes())}-${p(d.getSeconds())}.json`;
}

/* The newest saved data, even if another tab saved it. */
function backupText() {
  let d = null;
  try { d = JSON.parse(localStorage.getItem(STORE_KEY) || 'null'); } catch (e) { d = null; }
  return JSON.stringify(d && d.projects ? d : Store.data, null, 1);
}

async function runBackup(manual) {
  if (Backup.busy) return false;
  Backup.busy = true;
  const job = async () => {
    Backup.read();
    if (!manual && !Backup.due()) return false;   // another tab may just have done it
    if (manual) Store.save(true);
    try {
      if (Backup.dir) {
        Backup.perm = await Backup.dir.queryPermission({ mode: 'readwrite' });
        if (Backup.perm !== 'granted' && manual) Backup.perm = await Backup.dir.requestPermission({ mode: 'readwrite' });
        if (Backup.perm !== 'granted') { if (manual) toast('Allow access to the folder to back up', 'err'); return false; }
      }
      const now = new Date(), name = backupName(now), text = backupText();
      if (Backup.dir) {
        const file = await Backup.dir.getFileHandle(name, { create: true });
        const out = await file.createWritable();
        await out.write(text);
        await out.close();
      } else downloadBlob(new Blob([text], { type: 'application/json' }), name);
      const where = Backup.dir ? Backup.dir.name : 'Downloads';
      Backup.lastRun = now.getTime();
      Backup.write({ last: now.getTime(), lastName: name, where, error: '', failed: 0, history: [{ at: now.getTime(), name, where }, ...Backup.cfg.history].slice(0, 5) });
      toast(`Backup saved to ${where}`);
      return true;
    } catch (e) {
      console.error(e);
      const msg = e.name === 'NotFoundError' ? 'The backup folder was moved or deleted. Select it again.' : (e.message || 'Could not write the backup file.');
      Backup.write({ error: msg, failed: Date.now() });
      toast(msg, 'err');
      return false;
    }
  };
  try { return await (navigator.locks ? navigator.locks.request('studio-desk-backup', job) : job()); }
  finally { Backup.busy = false; paintBackup(true); }
}

async function chooseBackupFolder() {
  try {
    const dir = await window.showDirectoryPicker({ id: 'studio-desk-backups', mode: 'readwrite', startIn: 'documents' });
    Backup.dir = dir;
    Backup.perm = await dir.queryPermission({ mode: 'readwrite' });
    try { await bkStore('readwrite', s => s.put(dir, 'dir')); } catch (e) { toast('This browser could not remember the folder after closing', 'err'); }
    Backup.write({ auto: true, error: '', failed: 0 });
    await runBackup(true);
  } catch (e) {
    if (e.name !== 'AbortError') { console.error(e); toast('That folder could not be used. Make a new folder inside Documents and select it.', 'err'); }
  }
}

/* ---------- screen ---------- */
function bkLeft(ms) {
  const s = Math.max(0, Math.ceil(ms / 1000)), h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60);
  return `${h ? h + 'h ' : ''}${h || m ? String(m).padStart(h ? 2 : 1, '0') + 'm ' : ''}${String(s % 60).padStart(2, '0')}s`;
}
function bkCountText() {
  if (!Backup.cfg.auto) return 'Off';
  if (Backup.blocked()) return 'Paused — allow folder access';
  if (!Backup.hasData()) return 'Waiting for your first project';
  if (Backup.cfg.failed && Date.now() - Backup.cfg.failed <= BK_RETRY) return `Failed — retry in ${bkLeft(Backup.cfg.failed + BK_RETRY - Date.now())}`;
  return bkLeft(Backup.nextAt() - Date.now());
}
const bkWhen = t => new Date(t).toLocaleString('en-IN', { weekday: 'long', day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit', hour12: true });

function backupCard() {
  const c = Backup.read();
  const folder = Backup.canPick
    ? `<div class="bk-row"><div class="grow">${Backup.dir ? `<b>📁 ${esc(Backup.dir.name)}</b><div class="mut sm">${Backup.blocked() ? 'The browser needs your OK to write here again' : 'Backups are saved in this folder'}</div>` : '<b>No folder selected</b><div class="mut sm">Until you select one, backups go to Downloads</div>'}</div>
        <div class="acts">${Backup.blocked() ? btn('Allow access', 'bk-allow', '', 'sm pri') : ''}${btn(Backup.dir ? 'Change folder' : 'Select folder', 'bk-choose', '', Backup.dir ? 'sm' : 'sm pri')}${Backup.dir ? btn('Remove', 'bk-forget', '', 'sm ghost') : ''}</div></div>`
    : '<p class="sm">This browser can’t save into a folder you pick, so backups go to your <b>Downloads</b> folder. To select a folder, use Chrome or Edge on a computer.</p>';
  return `<section class="card" id="bk-card"><div class="card-h"><h3>Data &amp; backup</h3></div>
    <p class="mut sm">Everything is saved in this browser only. A backup is a copy you can restore here or on another computer.</p>
    <div class="sub-h">Backup folder</div>${folder}
    <div class="sub-h">Automatic backup</div>
    <div class="bk-opts"><label class="chk"><input type="checkbox" data-ui="bkAuto"${c.auto ? ' checked' : ''}><span>Back up automatically</span></label>
      <label class="bk-every">every <select data-ui="bkEvery">${BK_HOURS.map(h => `<option value="${h}"${h === c.every ? ' selected' : ''}>${h} hour${h > 1 ? 's' : ''}</option>`).join('')}</select></label></div>
    <div class="bk-row timer"><div class="grow"><span class="mut sm">Next backup in</span><b data-bk="count">${esc(bkCountText())}</b></div>${btn('Back up now', 'bk-now', '', 'pri')}</div>
    ${c.error ? `<p class="sm acc">${esc(c.error)}</p>` : ''}
    ${c.history.length ? `<div class="bk-hist">${c.history.map((h, i) => `<div class="sm"><span class="${i ? 'mut' : 'b'}">${i ? '' : 'Last backup: '}${esc(bkWhen(h.at))}</span><span class="mut">${esc(h.name)} · ${esc(h.where)}</span></div>`).join('')}</div>` : '<p class="mut sm">No backup saved from this browser yet.</p>'}
    <p class="mut sm">The timer runs while Studio Desk is open. If a backup came due while it was closed, it is saved when you next open it. Backup files hold your client and payment details, so keep the folder private.</p>
    <div class="sub-h">Manual</div>
    <div class="acts">${btn('Export backup (.json)', 'backup-export')}<label class="btn file">Restore backup<input type="file" accept=".json" data-file="backup" hidden></label>${btn('Reset everything', 'reset-all', '', 'warn')}</div>
  </section>`;
}

function paintBackup(full) {
  if (!Backup.cfg) Backup.read();
  const chip = $('#bk-chip');
  if (chip) {
    const on = Backup.cfg.auto;
    chip.hidden = !on && !Backup.hasData();
    chip.classList.toggle('warn', Backup.blocked() || !on || !!Backup.cfg.error);
    chip.textContent = Backup.blocked() ? '⚠ Resume backups' : !on ? '⚠ Auto backup is off' : Backup.cfg.error ? '⚠ Backup failed' : !Backup.hasData() ? 'Auto backup on' : `Backup in ${bkLeft(Backup.nextAt() - Date.now()).replace(/(h|m) \d\ds$/, '$1')}`;
  }
  if (full && $('#bk-card')) $('#bk-card').outerHTML = backupCard();
  else $$('[data-bk="count"]').forEach(el => (el.textContent = bkCountText()));
}

function backupTick() {
  if (!Backup.started) return;
  Backup.read();
  paintBackup(false);
  if (Backup.due() && !Backup.blocked() && Backup.hasData()) runBackup(false);
}

async function initBackup() {
  Backup.read();
  if (Backup.canPick) {
    try {
      Backup.dir = (await bkStore('readonly', s => s.get('dir'))) || null;
      if (Backup.dir) Backup.perm = await Backup.dir.queryPermission({ mode: 'readwrite' });
    } catch (e) { console.warn('Backup folder not restored', e); Backup.dir = null; }
  }
  Backup.started = true;
  paintBackup(true);
  setInterval(backupTick, 1000);
  document.addEventListener('visibilitychange', backupTick);
}

function backupSetting(el) {
  if (el.dataset.ui === 'bkAuto') {
    Backup.write({ auto: el.checked, error: '', failed: 0 });
    if (el.checked && Backup.due() && Backup.hasData()) runBackup(true);
  } else Backup.write({ every: Number(el.value) || 5 });
  paintBackup(true);
}

function backupAction(act) {
  switch (act) {
    case 'bk-choose': chooseBackupFolder(); return true;
    case 'bk-now': runBackup(true); return true;
    case 'bk-allow': runBackup(true); return true;
    case 'bk-forget':
      Backup.dir = null; Backup.perm = 'none';
      bkStore('readwrite', s => s.delete('dir')).catch(e => console.warn(e));
      Backup.write({ auto: false, error: '', failed: 0 });
      paintBackup(true); toast('Folder removed and automatic backup turned off. Files already saved stay there.');
      return true;
    case 'bk-chip':
      if (Backup.blocked()) runBackup(true);
      else location.hash = '#/profile';
      return true;
  }
  return false;
}
