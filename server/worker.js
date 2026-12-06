/* Studio Desk — login and sync server (Cloudflare Worker + D1).
   One owner (admin) keeps the whole workspace. Clients join by invite link and only ever receive
   a filtered, read-only view of their own projects. No secrets live in this file:
   PEPPER and SETUP_CODE are Worker secrets, ALLOWED_ORIGINS is a Worker variable. */

import { connect } from 'cloudflare:sockets';

const SESSION_DAYS = 30;
const INVITE_DAYS = 14;
const HISTORY_KEEP = 20;
const MAX_DATA = 1_800_000;          // a D1 row holds about 2 MB
const MAX_REQUEST = 2_600_000;       // an email with its PDF is the largest request
const WINDOW = 15 * 60 * 1000;

const enc = new TextEncoder();
const hex = buf => [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('');
const sha = async s => hex(await crypto.subtle.digest('SHA-256', enc.encode(s)));
const random = n => hex(crypto.getRandomValues(new Uint8Array(n)));
const norm = s => String(s || '').trim().toLowerCase().replace(/\s+/g, ' ');
const isHex = (s, len) => typeof s === 'string' && s.length === len && /^[0-9a-f]+$/.test(s);
const isEmail = s => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s) && s.length <= 200;

async function same(a, b) {            // compare without leaking where two strings differ
  const x = await sha('cmp:' + a), y = await sha('cmp:' + b);
  let d = 0;
  for (let i = 0; i < x.length; i++) d |= x.charCodeAt(i) ^ y.charCodeAt(i);
  return d === 0;
}

class Fail extends Error { constructor(status, msg, extra) { super(msg); this.status = status; this.extra = extra; } }

/* ---------- failed-attempt limits ---------- */
async function guard(env, key, max) {
  const row = await env.DB.prepare('SELECT n, since FROM attempts WHERE k = ?').bind(key).first();
  if (row && Date.now() - row.since < WINDOW && row.n >= max) throw new Fail(429, 'Too many tries. Wait 15 minutes and try again.');
}
async function miss(env, key) {
  const now = Date.now();
  await env.DB.prepare('INSERT INTO attempts (k, n, since) VALUES (?1, 1, ?2) ON CONFLICT(k) DO UPDATE SET n = CASE WHEN ?2 - since > ?3 THEN 1 ELSE n + 1 END, since = CASE WHEN ?2 - since > ?3 THEN ?2 ELSE since END')
    .bind(key, now, WINDOW).run();
}

/* ---------- accounts and sessions ---------- */
const owner = env => env.DB.prepare("SELECT * FROM users WHERE role = 'owner'").first();
const publicUser = u => ({ id: u.id, role: u.role, name: u.name, email: u.email });
const passHash = (env, key) => sha(env.PEPPER + ':' + key);

async function startSession(env, u) {
  const token = random(32), now = Date.now();
  await env.DB.batch([
    env.DB.prepare('DELETE FROM sessions WHERE expires < ?').bind(now),
    env.DB.prepare('INSERT INTO sessions (token_hash, user_id, expires) VALUES (?, ?, ?)').bind(await sha(token), u.id, now + SESSION_DAYS * 864e5),
    env.DB.prepare('UPDATE users SET last_seen = ? WHERE id = ?').bind(now, u.id)
  ]);
  return { token, user: publicUser(u) };
}

async function requireUser(env, req, role) {
  const token = (req.headers.get('Authorization') || '').replace(/^Bearer\s+/i, '');
  if (!isHex(token, 64)) throw new Fail(401, 'Please sign in.');
  const u = await env.DB.prepare('SELECT users.*, sessions.token_hash FROM sessions JOIN users ON users.id = sessions.user_id WHERE token_hash = ? AND expires > ?')
    .bind(await sha(token), Date.now()).first();
  if (!u) throw new Fail(401, 'Your session ended. Please sign in again.');
  if (role && u.role !== role) throw new Fail(403, 'This account cannot do that.');
  return u;
}

async function findLogin(env, id) {
  const k = norm(id);
  if (!k) return null;
  const byEmail = await env.DB.prepare('SELECT * FROM users WHERE email = ?').bind(k).first();
  if (byEmail) return byEmail;
  const o = await owner(env);                       // the owner may also sign in with their name
  return o && norm(o.name) === k ? o : null;
}

function credentials(b) {
  const name = String(b.name || '').trim().slice(0, 120), email = norm(b.email);
  if (!name) throw new Fail(400, 'Enter your name.');
  if (!isEmail(email)) throw new Fail(400, 'Enter a valid email address.');
  if (!isHex(b.salt, 32) || !isHex(b.key, 64)) throw new Fail(400, 'Password data is missing.');
  return { name, email };
}

/* ---------- what a client is allowed to see ---------- */
const num = v => { const n = typeof v === 'number' ? v : parseFloat(String(v ?? '').replace(/[^\d.\-]/g, '')); return isFinite(n) ? n : 0; };
const pick = (o, keys) => Object.fromEntries(keys.filter(k => o && o[k] !== undefined).map(k => [k, o[k]]));
const list = v => (Array.isArray(v) ? v : []);

function paidInFull(p) {
  const sub = list(p.items).reduce((s, it) => s + (it.mode === 'fixed' ? num(it.qty || 1) * num(it.rate) : 0), 0);
  const disc = p.discountType === 'pct' ? sub * num(p.discount) / 100 : num(p.discount);
  const taxable = Math.max(0, sub - disc);
  const total = Math.round(p.pricingMode === 'manual' ? num(p.manualTotal) : taxable + (p.gstOn ? taxable * num(p.gstRate) / 100 : 0));
  const got = list(p.payments).reduce((s, x) => s + num(x.amount), 0);
  return total > 0 && got >= total;
}

function clientProject(p) {
  const full = paidInFull(p);
  const open = ['Dummy / preview', 'Live site', 'Editor panel'];   // repository and files unlock once paid in full
  return {
    ...pick(p, ['id', 'clientId', 'title', 'subtitle', 'no', 'date', 'validDays', 'status', 'pricingMode', 'manualTotal', 'itemDisplay', 'discount', 'discountType', 'gstOn', 'gstRate', 'totalNote', 'notes', 'revisionsIncluded', 'startDate', 'targetDate', 'deliveredDate', 'invoiceNo', 'invoiceDate', 'hosting']),
    items: list(p.items),
    stages: list(p.stages).map(s => pick(s, ['id', 'label', 'pct', 'dueDate', 'billDate'])),
    payments: list(p.payments).map(x => pick(x, ['id', 'date', 'amount', 'method', 'ref'])),
    deliverables: list(p.deliverables).map(d => pick(d, ['id', 'name', 'stageId', 'timing', 'done', 'date', 'dueDate'])),
    links: list(p.links).filter(l => l.url && (full || open.includes(l.kind))).map(l => pick(l, ['id', 'kind', 'url'])),
    updates: list(p.updates).filter(u => ['Milestone', 'Delivered', 'Client feedback', 'Payment'].includes(u.kind)).map(u => pick(u, ['id', 'date', 'kind', 'title', 'note'])),
    changes: list(p.changes).map(c => pick(c, ['id', 'date', 'round', 'request', 'status', 'charge', 'billed'])),
    extensions: list(p.extensions).filter(x => x.to).map(x => ({ ...pick(x, ['id', 'date', 'kind', 'refId', 'label', 'from', 'to']), byClient: x.by === 'Client' })),
    reviews: [], messages: [], privateNotes: ''
  };
}

function profileView(pr) {
  const profile = pick(pr, ['name', 'studio', 'email', 'phone', 'location', 'website', 'upi', 'bank', 'bankNote', 'showAccount', 'gstin', 'prefix', 'validDays', 'accent', 'logo', 'thanks']);
  if (pr.showAccount) Object.assign(profile, pick(pr, ['accountName', 'accountNo', 'ifsc']));
  return profile;
}
const clientView = c => pick(c, ['id', 'name', 'company', 'tagline', 'email', 'phone', 'phone2', 'instagram', 'website', 'address', 'gstin', 'logo']);

function portalView(data, clientId) {
  const c = list(data.clients).find(x => x.id === clientId);
  return {
    version: 1, profile: profileView(data.profile || {}),
    catalog: pick(data.catalog || {}, ['steps', 'paymentTerms']),
    clients: c ? [clientView(c)] : [],
    projects: c ? list(data.projects).filter(p => p.clientId === clientId && p.shared !== false && p.status !== 'Lead').map(clientProject) : [],
    meta: { seed2: true, seed3: true }
  };
}

async function workspace(env, ownerId) {
  const row = await env.DB.prepare('SELECT data, version, updated FROM workspaces WHERE owner_id = ?').bind(ownerId).first();
  return row ? { data: JSON.parse(row.data), version: row.version, updated: row.updated } : { data: null, version: 0, updated: 0 };
}

/* ---------- email through the owner's Gmail (app password, SMTP over TLS) ---------- */
const b64bytes = bytes => { let s = ''; for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000)); return btoa(s); };
const b64text = s => b64bytes(enc.encode(s));
const unb64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
const emails = v => String(v || '').split(/[,;\s]+/).map(x => x.trim().toLowerCase()).filter(Boolean);

async function mailKey(env) {
  return crypto.subtle.importKey('raw', await crypto.subtle.digest('SHA-256', enc.encode(env.PEPPER + ':mail-key')), 'AES-GCM', false, ['encrypt', 'decrypt']);
}
async function seal(env, text) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  return b64bytes(iv) + '.' + b64bytes(new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await mailKey(env), enc.encode(text))));
}
async function unseal(env, box) {
  const [iv, ct] = box.split('.');
  return new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(iv) }, await mailKey(env), unb64(ct)));
}

function mimeMessage(m) {
  const word = s => {                 // non-English text in headers, folded so no line passes 998 characters
    if (/^[\x20-\x7e]*$/.test(s) && s.length < 900) return s;
    const ch = Array.from(s), parts = [];
    for (let i = 0; i < ch.length; i += 30) parts.push('=?UTF-8?B?' + b64text(ch.slice(i, i + 30).join('')) + '?=');
    return parts.join('\r\n ');
  };
  const wrap = s => s.replace(/.{1,76}/g, '$&\r\n').replace(/\r\n$/, '');
  const head = ['From: ' + word(m.fromName) + ' <' + m.from + '>', 'To: ' + m.to.join(', '), 'Subject: ' + word(m.subject),
    'Date: ' + new Date().toUTCString(), 'Message-ID: <' + random(16) + '@studio-desk>', 'MIME-Version: 1.0'];
  const text = ['Content-Type: text/plain; charset=UTF-8', 'Content-Transfer-Encoding: base64', '', wrap(b64text(m.text.replace(/\r?\n/g, '\r\n')))];
  if (!m.att) return [...head, ...text].join('\r\n');
  const b = 'sd-' + random(12), raw = String(m.att.name).replace(/["\\\r\n]/g, ''), name = /^[\x20-\x7e]*$/.test(raw) ? raw : '=?UTF-8?B?' + b64text(raw) + '?=';
  return [...head, 'Content-Type: multipart/mixed; boundary="' + b + '"', '', '--' + b, ...text, '--' + b,
    'Content-Type: application/pdf; name="' + name + '"', 'Content-Transfer-Encoding: base64', 'Content-Disposition: attachment; filename="' + name + '"', '',
    wrap(m.att.data), '--' + b + '--', ''].join('\r\n');
}

/* log in to Gmail and, when a message is given, send it */
async function smtp(user, pass, message) {
  const sock = connect({ hostname: 'smtp.gmail.com', port: 465 }, { secureTransport: 'on' });
  const w = sock.writable.getWriter(), r = sock.readable.getReader(), dec = new TextDecoder();
  let buf = '';
  const reply = async () => {
    for (;;) {
      const lines = buf.split('\r\n');
      for (let i = 0; i < lines.length - 1; i++) if (/^\d{3} /.test(lines[i])) { buf = lines.slice(i + 1).join('\r\n'); return { code: +lines[i].slice(0, 3), text: lines.slice(0, i + 1).join(' ') }; }
      const { value, done } = await r.read();
      if (done) throw new Fail(502, 'Gmail closed the connection.');
      buf += dec.decode(value, { stream: true });
    }
  };
  const cmd = async (line, ok) => {
    if (line != null) await w.write(enc.encode(line + '\r\n'));
    const res = await reply();
    if (!ok.includes(res.code)) {
      if (res.code === 535 || res.code === 534) throw new Fail(400, 'Gmail did not accept the address or app password. Check both and try again.');
      throw new Fail(502, 'Gmail refused the email: ' + res.text.slice(0, 200));
    }
    return res;
  };
  try {
    await cmd(null, [220]);
    await cmd('EHLO studio-desk', [250]);
    await cmd('AUTH PLAIN ' + b64text('\0' + user + '\0' + pass), [235]);
    if (message) {
      await cmd('MAIL FROM:<' + user + '>', [250]);
      for (const to of message.to) await cmd('RCPT TO:<' + to + '>', [250, 251]);
      await cmd('DATA', [354]);
      await w.write(enc.encode(mimeMessage({ ...message, from: user }).replace(/\r\n\./g, '\r\n..') + '\r\n.\r\n'));
      await cmd(null, [250]);
    }
    await cmd('QUIT', [221]).catch(() => {});
  } finally { try { await sock.close(); } catch (e) { /* already closed */ } }
}

async function mailSettings(env, ownerId) {
  const row = await env.DB.prepare('SELECT * FROM mail_settings WHERE owner_id = ?').bind(ownerId).first();
  return row ? { address: row.address, fromName: row.from_name, pass: await unseal(env, row.secret) } : null;
}

async function sendQueued(env, row) {
  const cfg = await mailSettings(env, row.owner_id);
  if (!cfg) throw new Fail(400, 'Gmail is not connected.');
  await smtp(cfg.address, cfg.pass, { fromName: cfg.fromName, to: emails(row.to_addr), subject: row.subject, text: row.body, att: row.att_data ? { name: row.att_name, data: row.att_data } : null });
}

/* every 5 minutes: send what is due; a failed email is tried 3 times, 10 minutes apart */
async function runQueue(env) {
  const now = Date.now();
  const due = await env.DB.prepare("SELECT * FROM mail_queue WHERE status = 'scheduled' AND send_at <= ? ORDER BY send_at LIMIT 8").bind(now).all();
  for (const row of due.results) {
    const claim = await env.DB.prepare("UPDATE mail_queue SET status = 'sending' WHERE id = ? AND status = 'scheduled'").bind(row.id).run();
    if (!claim.meta.changes) continue;
    try {
      await sendQueued(env, row);
      await env.DB.prepare("UPDATE mail_queue SET status = 'sent', sent_at = ?, att_data = NULL, error = NULL WHERE id = ?").bind(Date.now(), row.id).run();
    } catch (e) {
      const tries = row.tries + 1, msg = String(e.message || e).slice(0, 300);
      await env.DB.prepare('UPDATE mail_queue SET status = ?, tries = ?, error = ?, send_at = ? WHERE id = ?')
        .bind(tries < 3 ? 'scheduled' : 'failed', tries, msg, Date.now() + 10 * 60000, row.id).run();
    }
  }
  await env.DB.prepare("DELETE FROM mail_queue WHERE status IN ('sent', 'failed', 'cancelled') AND created < ?").bind(now - 120 * 864e5).run();
  await env.DB.prepare("UPDATE mail_queue SET status = 'scheduled' WHERE status = 'sending' AND send_at < ?").bind(now - 30 * 60000).run();
}

const queueRow = x => ({ id: x.id, projectId: x.project_id, label: x.label, to: x.to_addr, subject: x.subject, sendAt: x.send_at, status: x.status, error: x.error, sentAt: x.sent_at, file: x.att_name || '' });

/* ---------- client details form: a public link answers into a waiting list the owner's app picks up ---------- */
const FORM_FIELDS = ['name', 'company', 'email', 'phone', 'whatsapp', 'website', 'instagram', 'linkedin', 'address', 'package', 'type', 'pages', 'features', 'budget', 'deadline', 'references', 'requirements'];
async function formOwner(env, code) {
  if (!isHex(code, 32)) return null;
  const o = await owner(env); if (!o) return null;
  const ws = await workspace(env, o.id);
  const pr = ws.data && ws.data.profile;
  if (!pr) return null;
  if (typeof pr.formKey === 'string' && pr.formKey === code) return { o, pr, ws, link: null };
  const link = list(pr.formLinks).find(l => l && typeof l.key === 'string' && l.key === code && !l.off);   // a personal link for one client
  return link ? { o, pr, ws, link } : null;
}
const isLogo = v => typeof v === 'string' && v.length <= 300000 && /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/]+=*$/.test(v);

/* ---------- routes ---------- */
const routes = {
  'GET /health': async env => ({ ok: true, ready: !!(await owner(env)) }),

  'POST /auth/salt': async (env, req, b) => {
    const u = await findLogin(env, b.id);
    return { salt: u ? u.salt : (await sha(env.PEPPER + ':salt:' + norm(b.id))).slice(0, 32) };
  },

  'POST /setup': async (env, req, b, ip) => {
    await guard(env, 'setup:' + ip, 8);
    if (await owner(env)) throw new Fail(409, 'The admin account already exists. Sign in instead.');
    if (!env.SETUP_CODE || !(await same(String(b.code || ''), env.SETUP_CODE))) { await miss(env, 'setup:' + ip); throw new Fail(403, 'That setup link is not valid.'); }
    const { name, email } = credentials(b);
    const u = { id: 'u-' + random(8), role: 'owner', email, name };
    await env.DB.prepare('INSERT INTO users (id, role, email, name, salt, hash, client_id, owner_id, created) VALUES (?, ?, ?, ?, ?, ?, NULL, NULL, ?)')
      .bind(u.id, u.role, email, name, b.salt, await passHash(env, b.key), Date.now()).run();
    return startSession(env, u);
  },

  'POST /auth/login': async (env, req, b, ip) => {
    const k1 = 'login:' + ip + ':' + norm(b.id), k2 = 'login:' + ip;
    await guard(env, k1, 8); await guard(env, k2, 30);
    const u = await findLogin(env, b.id);
    if (!u || !isHex(b.key, 64) || !(await same(await passHash(env, b.key), u.hash))) {
      await miss(env, k1); await miss(env, k2);
      throw new Fail(401, 'Name, email or password is wrong.');
    }
    await env.DB.prepare('DELETE FROM attempts WHERE k = ?').bind(k1).run();
    return startSession(env, u);
  },

  'POST /auth/logout': async (env, req) => {
    const u = await requireUser(env, req);
    await env.DB.prepare('DELETE FROM sessions WHERE token_hash = ?').bind(u.token_hash).run();
    return { ok: true };
  },

  'POST /auth/password': async (env, req, b, ip) => {
    const u = await requireUser(env, req);
    await guard(env, 'pw:' + u.id, 8);
    if (!isHex(b.oldKey, 64) || !(await same(await passHash(env, b.oldKey), u.hash))) { await miss(env, 'pw:' + u.id); throw new Fail(403, 'The current password is wrong.'); }
    if (!isHex(b.salt, 32) || !isHex(b.key, 64)) throw new Fail(400, 'Password data is missing.');
    await env.DB.batch([
      env.DB.prepare('UPDATE users SET salt = ?, hash = ? WHERE id = ?').bind(b.salt, await passHash(env, b.key), u.id),
      env.DB.prepare('DELETE FROM sessions WHERE user_id = ? AND token_hash <> ?').bind(u.id, u.token_hash)
    ]);
    return { ok: true };
  },

  'GET /data/version': async (env, req) => {
    const u = await requireUser(env, req, 'owner');
    const row = await env.DB.prepare('SELECT version, updated FROM workspaces WHERE owner_id = ?').bind(u.id).first();
    return row || { version: 0, updated: 0 };
  },

  'GET /data': async (env, req) => workspace(env, (await requireUser(env, req, 'owner')).id),

  'PUT /data': async (env, req, b) => {
    const u = await requireUser(env, req, 'owner');
    const d = b.data;
    if (!d || typeof d.profile !== 'object' || !Array.isArray(d.projects) || !Array.isArray(d.clients) || !Number.isInteger(b.base)) throw new Fail(400, 'That is not Studio Desk data.');
    const text = JSON.stringify(d);
    if (enc.encode(text).length > MAX_DATA) throw new Fail(413, 'Your data is too large to sync. Remove or shrink uploaded logos.');
    const now = Date.now(), next = b.base + 1;
    const res = b.base === 0
      ? await env.DB.prepare('INSERT OR IGNORE INTO workspaces (owner_id, data, version, updated) VALUES (?, ?, 1, ?)').bind(u.id, text, now).run()
      : await env.DB.prepare('UPDATE workspaces SET data = ?, version = ?, updated = ? WHERE owner_id = ? AND version = ?').bind(text, next, now, u.id, b.base).run();
    if (!res.meta.changes) throw new Fail(409, 'The online copy changed.', { version: (await workspace(env, u.id)).version });
    await env.DB.batch([
      env.DB.prepare('INSERT OR REPLACE INTO history (owner_id, version, data, saved) VALUES (?, ?, ?, ?)').bind(u.id, next, text, now),
      env.DB.prepare('DELETE FROM history WHERE owner_id = ? AND version <= ?').bind(u.id, next - HISTORY_KEEP)
    ]);
    return { version: next, updated: now };
  },

  /* owner: invite a client, see and remove access */
  'POST /invites': async (env, req, b) => {
    const u = await requireUser(env, req, 'owner');
    const ws = await workspace(env, u.id);
    if (!ws.data || !list(ws.data.clients).some(c => c.id === b.clientId)) throw new Fail(404, 'Sync first: this client is not in the online copy yet.');
    const code = random(16), expires = Date.now() + INVITE_DAYS * 864e5;
    await env.DB.batch([
      env.DB.prepare('DELETE FROM invites WHERE (owner_id = ?1 AND client_id = ?2) OR expires < ?3').bind(u.id, b.clientId, Date.now()),
      env.DB.prepare('INSERT INTO invites (code_hash, owner_id, client_id, expires) VALUES (?, ?, ?, ?)').bind(await sha(code), u.id, b.clientId, expires)
    ]);
    return { code, expires };
  },

  'POST /access': async (env, req, b) => {
    const u = await requireUser(env, req, 'owner');
    const accounts = await env.DB.prepare('SELECT email, name, last_seen FROM users WHERE owner_id = ? AND client_id = ?').bind(u.id, String(b.clientId || '')).all();
    const inv = await env.DB.prepare('SELECT expires FROM invites WHERE owner_id = ? AND client_id = ? AND expires > ?').bind(u.id, String(b.clientId || ''), Date.now()).first();
    return { accounts: accounts.results, invite: inv || null };
  },

  'POST /access/remove': async (env, req, b) => {
    const u = await requireUser(env, req, 'owner');
    const id = String(b.clientId || '');
    await env.DB.batch([
      env.DB.prepare('DELETE FROM sessions WHERE user_id IN (SELECT id FROM users WHERE owner_id = ? AND client_id = ?)').bind(u.id, id),
      env.DB.prepare('DELETE FROM users WHERE owner_id = ? AND client_id = ?').bind(u.id, id),
      env.DB.prepare('DELETE FROM invites WHERE owner_id = ? AND client_id = ?').bind(u.id, id)
    ]);
    return { ok: true };
  },

  /* client: open an invite, create the account, read their own projects */
  'POST /invite/info': async (env, req, b, ip) => {
    const inv = await readInvite(env, b.code, ip);
    const ws = await workspace(env, inv.owner_id);
    const view = portalView(ws.data || {}, inv.client_id);
    if (!view.clients[0]) throw new Fail(410, 'This invite is no longer valid. Ask for a new link.');
    return { name: view.clients[0].name || view.clients[0].company, email: view.clients[0].email || '', studio: view.profile.studio || view.profile.name || '' };
  },

  'POST /invite/accept': async (env, req, b, ip) => {
    const inv = await readInvite(env, b.code, ip);
    const { name, email } = credentials(b);
    const taken = await env.DB.prepare('SELECT role, owner_id, client_id FROM users WHERE email = ?').bind(email).first();
    if (taken && !(taken.owner_id === inv.owner_id && taken.client_id === inv.client_id)) throw new Fail(409, 'That email already has an account. Use another email.');
    const used = await env.DB.prepare('DELETE FROM invites WHERE code_hash = ?').bind(inv.code_hash).run();
    if (!used.meta.changes) throw new Fail(410, 'This invite was already used.');
    const u = { id: 'u-' + random(8), role: 'client', email, name };
    await env.DB.batch([                             // a new invite replaces the client's old login
      env.DB.prepare('DELETE FROM sessions WHERE user_id IN (SELECT id FROM users WHERE owner_id = ? AND client_id = ?)').bind(inv.owner_id, inv.client_id),
      env.DB.prepare('DELETE FROM users WHERE owner_id = ? AND client_id = ?').bind(inv.owner_id, inv.client_id),
      env.DB.prepare('INSERT INTO users (id, role, email, name, salt, hash, client_id, owner_id, created) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)')
        .bind(u.id, u.role, email, name, b.salt, await passHash(env, b.key), inv.client_id, inv.owner_id, Date.now())
    ]);
    return startSession(env, u);
  },

  /* owner: email through Gmail */
  'GET /mail': async (env, req) => {
    const u = await requireUser(env, req, 'owner');
    const s = await env.DB.prepare('SELECT address, from_name FROM mail_settings WHERE owner_id = ?').bind(u.id).first();
    const q = await env.DB.prepare('SELECT id, project_id, label, to_addr, subject, send_at, status, error, sent_at, att_name FROM mail_queue WHERE owner_id = ? ORDER BY send_at DESC LIMIT 60').bind(u.id).all();
    return { connected: !!s, address: s ? s.address : '', fromName: s ? s.from_name : '', queue: q.results.map(queueRow) };
  },

  'POST /mail/connect': async (env, req, b) => {
    const u = await requireUser(env, req, 'owner');
    await guard(env, 'mail:' + u.id, 10);
    const address = norm(b.address), pass = String(b.appPassword || '').replace(/\s+/g, ''), fromName = String(b.fromName || u.name).trim().slice(0, 80) || u.name;
    if (!isEmail(address)) throw new Fail(400, 'Enter your Gmail address.');
    if (pass.length < 12 || pass.length > 64) throw new Fail(400, 'Paste the 16-letter app password from Google.');
    try { await smtp(address, pass, null); } catch (e) { await miss(env, 'mail:' + u.id); throw e; }
    await env.DB.prepare('INSERT INTO mail_settings (owner_id, address, from_name, secret, updated) VALUES (?1, ?2, ?3, ?4, ?5) ON CONFLICT(owner_id) DO UPDATE SET address = ?2, from_name = ?3, secret = ?4, updated = ?5')
      .bind(u.id, address, fromName, await seal(env, pass), Date.now()).run();
    return { connected: true, address, fromName };
  },

  'POST /mail/disconnect': async (env, req) => {
    const u = await requireUser(env, req, 'owner');
    await env.DB.batch([
      env.DB.prepare('DELETE FROM mail_settings WHERE owner_id = ?').bind(u.id),
      env.DB.prepare("UPDATE mail_queue SET status = 'cancelled', att_data = NULL WHERE owner_id = ? AND status = 'scheduled'").bind(u.id)
    ]);
    return { ok: true };
  },

  'POST /mail/send': async (env, req, b) => {
    const u = await requireUser(env, req, 'owner');
    const to = emails(b.to), subject = String(b.subject || '').slice(0, 300), text = String(b.text || '').slice(0, 50000);
    if (!to.length || to.length > 5 || !to.every(isEmail)) throw new Fail(400, 'Enter a valid email address.');
    const att = b.attachment && b.attachment.data ? { name: String(b.attachment.name || 'document.pdf').slice(0, 150), data: String(b.attachment.data) } : null;
    if (att && !/^[A-Za-z0-9+/=]+$/.test(att.data)) throw new Fail(400, 'The PDF could not be read.');
    if (att && att.data.length > MAX_DATA) throw new Fail(413, 'The PDF is too large to email (over 1.3 MB).');
    const sendAt = Number(b.sendAt) || 0, now = Date.now(), later = sendAt > now + 60000;
    if (later && sendAt > now + 366 * 864e5) throw new Fail(400, 'Choose a time within the next year.');
    const row = { id: 'm-' + random(8), owner_id: u.id, project_id: String(b.projectId || ''), label: String(b.label || '').slice(0, 120), to_addr: to.join(', '), subject, body: text, att_name: att ? att.name : null, att_data: att ? att.data : null, send_at: later ? sendAt : now, tries: 0 };
    if (!later) await sendQueued(env, row);
    await env.DB.prepare('INSERT INTO mail_queue (id, owner_id, project_id, label, to_addr, subject, body, att_name, att_data, send_at, status, sent_at, tries, created) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?)')
      .bind(row.id, u.id, row.project_id, row.label, row.to_addr, subject, text, row.att_name, later ? row.att_data : null, row.send_at, later ? 'scheduled' : 'sent', later ? null : now, now).run();
    return { id: row.id, status: later ? 'scheduled' : 'sent', sendAt: row.send_at };
  },

  'POST /mail/cancel': async (env, req, b) => {
    const u = await requireUser(env, req, 'owner');
    const r = await env.DB.prepare("UPDATE mail_queue SET status = 'cancelled', att_data = NULL WHERE id = ? AND owner_id = ? AND status = 'scheduled'").bind(String(b.id || ''), u.id).run();
    if (!r.meta.changes) throw new Fail(409, 'That email was already sent or cancelled.');
    return { ok: true };
  },

  /* anyone with a project's private status link: that one project, read-only, no sign-in */
  'POST /status': async (env, req, b, ip) => {
    await guard(env, 'status:' + ip, 30);
    const o = isHex(b.code, 32) ? await owner(env) : null;
    const ws = o ? await workspace(env, o.id) : { data: null };
    const p = ws.data && list(ws.data.projects).find(x => typeof x.statusKey === 'string' && x.statusKey === b.code);
    const c = p && list(ws.data.clients).find(x => x.id === p.clientId);
    if (!p) { await miss(env, 'status:' + ip); throw new Fail(410, 'This status link was turned off or replaced. Ask for the new link.'); }
    return { data: { version: 1, profile: profileView(ws.data.profile || {}), catalog: pick(ws.data.catalog || {}, ['steps', 'paymentTerms']), clients: c ? [clientView(c)] : [], projects: [clientProject(p)], meta: { seed2: true, seed3: true } }, updated: ws.updated };
  },

  'POST /form/info': async (env, req, b, ip) => {
    await guard(env, 'form:' + ip, 40);
    const f = await formOwner(env, b.code);
    if (!f) { await miss(env, 'form:' + ip); throw new Fail(410, 'This form link was turned off. Ask for the new link.'); }
    const pr = profileView(f.pr);
    const out = { studio: pr.studio || pr.name || '', name: pr.name || '', logo: pr.logo || '', accent: pr.accent || '' };
    const s = v => String(v == null ? '' : v).slice(0, 300);
    if (f.link) out.personal = { name: s(f.link.name), company: s(f.link.company), budget: s(f.link.budget), package: s(f.link.package), note: s(f.link.note).slice(0, 600) };
    else out.packages = list(f.ws.data.catalog && f.ws.data.catalog.packages).slice(0, 8).map(p => ({ name: s(p.name), tagline: s(p.tagline), price: Number(p.price) || 0, features: list(p.features).slice(0, 6).map(s) }));
    return out;
  },

  'POST /form/submit': async (env, req, b, ip) => {
    await guard(env, 'formsend:' + ip, 6);
    const f = await formOwner(env, b.code);
    if (!f) throw new Fail(410, 'This form link was turned off. Ask for the new link.');
    const src = b.entry && typeof b.entry === 'object' ? b.entry : {}, e = {};
    for (const k of FORM_FIELDS) e[k] = String(src[k] == null ? '' : src[k]).trim().slice(0, k === 'requirements' ? 4000 : 300);
    if (!e.name && !e.company) throw new Fail(400, 'Add your name or company name.');
    if (!e.email && !e.phone && !e.whatsapp) throw new Fail(400, 'Add an email or phone number.');
    if (e.email && !isEmail(e.email)) throw new Fail(400, 'That email does not look right.');
    if (isLogo(b.logo)) e.logo = b.logo;
    if (f.link) e.link = f.link.key;
    const waiting = await env.DB.prepare('SELECT COUNT(*) AS n FROM intake WHERE owner_id = ?').bind(f.o.id).first();
    if (waiting && waiting.n >= 200) throw new Fail(429, 'Too many forms are waiting. Try again later.');
    await miss(env, 'formsend:' + ip);
    await env.DB.prepare('INSERT INTO intake (id, owner_id, data, created) VALUES (?, ?, ?, ?)').bind('f-' + random(8), f.o.id, JSON.stringify(e), Date.now()).run();
    return { ok: true };
  },

  'GET /intake': async (env, req) => {
    const u = await requireUser(env, req, 'owner');
    const r = await env.DB.prepare('SELECT id, data, created FROM intake WHERE owner_id = ? ORDER BY created LIMIT 200').bind(u.id).all();
    return { items: (r.results || []).map(x => ({ id: x.id, created: x.created, entry: JSON.parse(x.data) })) };
  },

  'POST /intake/done': async (env, req, b) => {
    const u = await requireUser(env, req, 'owner');
    const ids = (Array.isArray(b.ids) ? b.ids : []).filter(x => typeof x === 'string' && /^f-[0-9a-f]{16}$/.test(x)).slice(0, 200);
    if (ids.length) await env.DB.prepare(`DELETE FROM intake WHERE owner_id = ? AND id IN (${ids.map(() => '?').join(',')})`).bind(u.id, ...ids).run();
    return { ok: true, removed: ids.length };
  },

  'GET /portal': async (env, req) => {
    const u = await requireUser(env, req, 'client');
    const ws = await workspace(env, u.owner_id);
    return { data: portalView(ws.data || {}, u.client_id), updated: ws.updated };
  }
};

async function readInvite(env, code, ip) {
  await guard(env, 'invite:' + ip, 15);
  const inv = isHex(code, 32) ? await env.DB.prepare('SELECT * FROM invites WHERE code_hash = ? AND expires > ?').bind(await sha(code), Date.now()).first() : null;
  if (!inv) { await miss(env, 'invite:' + ip); throw new Fail(410, 'This invite link is used or expired. Ask for a new one.'); }
  return inv;
}

export default {
  async scheduled(event, env, ctx) { ctx.waitUntil(runQueue(env)); },

  async fetch(req, env) {
    const origin = req.headers.get('Origin') || '';
    const allowed = String(env.ALLOWED_ORIGINS || '').split(',').map(s => s.trim()).filter(Boolean);
    const headers = { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', Vary: 'Origin' };
    if (allowed.includes(origin)) Object.assign(headers, { 'Access-Control-Allow-Origin': origin, 'Access-Control-Allow-Headers': 'Authorization, Content-Type', 'Access-Control-Allow-Methods': 'GET, POST, PUT, OPTIONS', 'Access-Control-Max-Age': '86400' });
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers });
    const reply = (status, body) => new Response(JSON.stringify(body), { status, headers });
    try {
      if (origin && !allowed.includes(origin)) throw new Fail(403, 'This website may not use this server.');
      const path = new URL(req.url).pathname.replace(/\/+$/, '') || '/health';
      const handler = routes[req.method + ' ' + path];
      if (!handler) throw new Fail(404, 'Not found.');
      let body = {};
      if (req.method !== 'GET') {
        const raw = await req.text();
        if (raw.length > MAX_REQUEST) throw new Fail(413, 'Request too large. Make the PDF smaller.');
        try { body = raw ? JSON.parse(raw) : {}; } catch (e) { throw new Fail(400, 'Bad request.'); }
        if (!body || typeof body !== 'object') throw new Fail(400, 'Bad request.');
      }
      return reply(200, await handler(env, req, body, req.headers.get('CF-Connecting-IP') || 'local'));
    } catch (e) {
      if (e instanceof Fail) return reply(e.status, { error: e.message, ...(e.extra || {}) });
      console.error(e);
      return reply(500, { error: 'The server had a problem. Try again.' });
    }
  }
};
