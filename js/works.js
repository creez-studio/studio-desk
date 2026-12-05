/* Four Fold — "Share your skills": your own works (client sites and hobby projects) in one place.
   Paste a live site or a GitHub link and the details are filled in from GitHub and the page itself;
   pick works, and a message is written that fits what you picked. */

const WORK_TYPES = ['Portfolio website', 'Studio / firm website', 'Business website', 'Interactive map', 'Learning tool', 'Web app / tool', '3D / animation', 'Other'];
const WORK_KINDS = [['client', 'Client work'], ['hobby', 'Hobby project']];
const WORK_STATUS = ['Live', 'In development'];
const TYPE_PLURAL = { 'Portfolio website': 'portfolio websites', 'Studio / firm website': 'studio and firm websites', 'Business website': 'business websites', 'Interactive map': 'interactive maps', 'Learning tool': 'interactive learning tools', 'Web app / tool': 'web apps and tools', '3D / animation': '3D and animated sites', Other: 'web projects' };
const TYPE_ONE = { 'Portfolio website': 'a portfolio website', 'Studio / firm website': 'a studio website', 'Business website': 'a business website', 'Interactive map': 'an interactive map', 'Learning tool': 'an interactive learning tool', 'Web app / tool': 'a web tool', '3D / animation': 'a 3D web experience', Other: 'a web project' };
const TYPE_ICON = { 'Portfolio website': 'user', 'Studio / firm website': 'folder', 'Business website': 'globe', 'Interactive map': 'map', 'Learning tool': 'book', 'Web app / tool': 'tool', '3D / animation': 'cube', Other: 'globe' };
const TYPE_RULES = [
  ['Interactive map', /\b(atlas|maps?|maplibre|leaflet|geojson|gis|mapbox|cartograph\w*)\b/],
  ['Learning tool', /\b(study|labs?|learn\w*|course|lessons?|quiz|tutorials?|ktu|syllabus|teaching)\b/],
  ['Portfolio website', /\b(portfolio|showreel|video editor|photographer|resume|cv)\b/],
  ['Studio / firm website', /\b(architects?|architecture|interiors?|studio website|firm|agency)\b/],
  ['3D / animation', /\b(three\.?js|webgl|3d)\b/],
  ['Web app / tool', /\b(tools?|decision|calculator|generator|dashboard|app|demonstrator|planner|editor|simulator)\b/],
  ['Business website', /\b(shop|store|restaurant|cafe|business|clinic|hotel|salon)\b/]
];
const LIBS = [['MapLibre', /maplibre-gl/i], ['Leaflet', /leaflet(\.min)?\.(js|css)|leaflet@|\bL\.map\(/i], ['Mapbox', /mapbox-gl/i], ['Three.js', /three(\.module)?(\.min)?\.js|three@\d|\/three\/build|from ['"]three['"]/i], ['GSAP', /gsap(\.min)?\.js|gsap@\d|\bgsap\.(to|from|timeline)\(/i], ['D3', /\bd3(\.v\d)?(\.min)?\.js|d3@\d/i], ['Chart.js', /chart(\.umd)?(\.min)?\.js|chart\.js@/i], ['React', /react-dom|react\.production|\/react@\d/i], ['Vue', /vue(\.global)?(\.prod)?(\.min)?\.js|\/vue@\d/i], ['Tailwind', /tailwindcss|cdn\.tailwindcss/i], ['Decap CMS', /decap-cms|netlify-cms/i], ['Lenis', /lenis(\.min)?\.js|lenis@\d/i]];

function normaliseWorks(d) {
  d.works = (d.works || []).map(w => ({ id: uid('w'), name: '', url: '', repo: '', intro: '', type: 'Other', kind: 'hobby', status: 'Live', tech: [], stars: 0, updated: '', image: '', pid: '', locked: [], added: todayISO(), ...w }));
}

const workById = id => (S.works || []).find(w => w.id === id);
const clipText = (s, n) => { s = String(s || '').trim(); if (s.length <= n) return s; const cut = s.lastIndexOf(' ', n - 1); return s.slice(0, cut > n * 0.6 ? cut : n - 1).replace(/[,;:\s—-]+$/, '') + '…'; };
const firstSentence = (s, n) => { s = String(s || '').trim(); const m = s.match(/^.{20,}?[.!?](\s|$)/); return clipText(m ? m[0].trim() : s, n); };
const normUrl = u => String(u || '').toLowerCase().replace(/^https?:\/\/(www\.)?/, '').replace(/[#?].*$/, '').replace(/\/(index\.html?)?$/, '');
const hueOf = s => [...String(s)].reduce((h, c) => (h * 31 + c.charCodeAt(0)) % 360, 7);
const prettyName = s => String(s || '').replace(/\.github\.io$/i, '').replace(/([a-z])([A-Z])/g, '$1 $2').replace(/[-_]+/g, ' ').replace(/\b\w/g, c => c.toUpperCase()).trim();
const workLink = w => w.url || w.repo;
/* the introduction without the site's own name in front ("Shafi S — Video editor…" → "Video editor…") */
function introOf(w) {
  let s = String(w.intro || '').trim();
  const head = String(w.name || '').split(/\s+[—–|:-]\s+/)[0].trim().toLowerCase();
  if (head.length > 3 && s.toLowerCase().startsWith(head)) s = s.slice(head.length).replace(/^[\s—–|:,-]+/, '');
  return s.charAt(0).toUpperCase() + s.slice(1);
}

/* "https://you.github.io/atlas/v4/" → repo you/atlas; "github.com/you/atlas" → repo; anything else → live site only */
function parseWorkLink(raw) {
  let s = String(raw || '').trim().replace(/[),.;]+$/, '');
  if (!s) return null;
  if (!/^https?:\/\//i.test(s)) s = 'https://' + s;
  let u; try { u = new URL(s); } catch (e) { return null; }
  u.hash = '';
  const host = u.hostname.toLowerCase(), parts = u.pathname.split('/').filter(Boolean);
  if (host === 'github.com' || host === 'www.github.com') return parts.length >= 2 ? { repo: `${parts[0]}/${parts[1].replace(/\.git$/, '')}`, live: '' } : null;
  const gh = host.match(/^([a-z0-9-]+)\.github\.io$/);
  if (gh) return { repo: parts.length ? `${gh[1]}/${parts[0]}` : `${gh[1]}/${host}`, live: u.href, guessed: true };
  return { repo: '', live: u.href };
}

async function ghGet(path, raw) {
  const r = await fetch('https://api.github.com/' + path, { headers: { Accept: raw ? 'application/vnd.github.raw' : 'application/vnd.github+json' } });
  if (r.status === 403 || r.status === 429) throw new Error('rate');
  if (!r.ok) return null;
  return raw ? r.text() : r.json();
}

async function pageMeta(url) {
  const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 9000);
  try {
    const r = await fetch(url, { signal: ctl.signal });
    if (!r.ok) return {};
    const html = await r.text(), doc = new DOMParser().parseFromString(html, 'text/html');
    const meta = n => (doc.querySelector(`meta[name="${n}"], meta[property="${n}"]`) || {}).content || '';
    let image = meta('og:image') || meta('twitter:image');
    if (image) try { image = new URL(image, url).href; } catch (e) { image = ''; }
    return { title: (meta('og:title') || doc.title || '').trim(), description: (meta('description') || meta('og:description')).trim(), image, html };
  } catch (e) { return {}; } finally { clearTimeout(t); }
}

/* the first real paragraph of a README, without headings, badges, lists or code */
function readmeIntro(md) {
  const blocks = String(md || '').replace(/\r/g, '').replace(/<!--[\s\S]*?-->/g, '').replace(/```[\s\S]*?```/g, '').split(/\n\s*\n/);
  for (let b of blocks) {
    b = b.trim();
    if (!b || /^(#|!\[|\[!\[|<|\||-{3,}|=+$)/.test(b) || /^([-*+]|\d+\.)\s/.test(b)) continue;
    const t = b.replace(/^>\s?/gm, '').replace(/!\[[^\]]*\]\([^)]*\)/g, '').replace(/\[([^\]]+)\]\([^)]*\)/g, '$1').replace(/[*_`]/g, '').replace(/\s+/g, ' ').trim();
    if (t.length > 30) return clipText(t, 280);
  }
  return '';
}

const guessType = text => { const t = String(text || '').toLowerCase(); return (TYPE_RULES.find(([, re]) => re.test(t)) || [])[0] || ''; };
const DEV_WORDS = /\b(develop\w*|wip|work in progress|in progress|beta|prototype|draft|under construction)\b/i;
const DEV_HINT = /\b(dev\w*|wip|progress|building|beta|prototype|draft|construction|soon|unfinished)\b/i;   // a note typed after a pasted link

/* fill a work from GitHub and its live page; fields the user edited by hand are left alone */
async function enrichWork(w, info = {}) {
  const set = (k, v) => { if (v != null && v !== '' && !(w.locked || []).includes(k)) w[k] = v; };
  const repo = info.repo || (w.repo.match(/github\.com\/([^/]+\/[^/#?]+)/) || [])[1] || '';
  let gh = null, langs = null, md = '';
  if (repo) {
    gh = await ghGet(`repos/${repo}`);
    if (gh) {
      w.repo = gh.html_url;
      try { langs = await ghGet(`repos/${repo}/languages`); } catch (e) { if (e.message === 'rate') throw e; }
      try { md = (await ghGet(`repos/${repo}/readme`, true)) || ''; } catch (e) { if (e.message === 'rate') throw e; }
    } else if (!info.guessed && !w.repo) w.repo = `https://github.com/${repo}`;
  }
  const [owner, name] = repo.split('/');
  const pagesUrl = gh && gh.has_pages ? (name.toLowerCase() === `${owner}.github.io`.toLowerCase() ? `https://${owner}.github.io/` : `https://${owner}.github.io/${name}/`) : '';
  if (!w.url) w.url = info.live || (gh && gh.homepage) || pagesUrl || '';
  const page = w.url ? await pageMeta(w.url) : {};
  const title = (page.title || '').split(/\s+[·|]\s+/)[0].trim();
  set('name', clipText(title.length > 2 ? title : prettyName(gh ? gh.name : name || (w.url ? new URL(w.url).hostname.split('.')[0] : 'Untitled')), 70));
  set('intro', clipText(page.description || (gh && gh.description) || readmeIntro(md), 280));
  const proj = w.pid ? projectById(w.pid) : null, cl = proj ? clientOf(proj) : null;
  if (cl && clientLabel(cl)) set('name', clientLabel(cl));   // a client's site is known by the client's name
  const blurb = [proj && proj.title, w.name, w.intro, gh && gh.description, gh && (gh.topics || []).join(' ')].join(' ');
  set('type', guessType(blurb) || guessType(md.slice(0, 3000)) || 'Other');
  const tech = Object.entries(langs || {}).sort((a, b) => b[1] - a[1]).map(([k]) => k).filter(k => !/^(Shell|Batchfile|Makefile|Dockerfile|PowerShell)$/.test(k)).slice(0, 3);
  const hay = md + ' ' + (page.html || '').slice(0, 200000);
  LIBS.forEach(([n, re]) => { if (re.test(hay) && !tech.includes(n)) tech.push(n); });
  set('tech', tech.slice(0, 6).length ? tech.slice(0, 6) : null);
  set('image', page.image);
  if (gh) { w.stars = gh.stargazers_count || 0; w.updated = (gh.pushed_at || '').slice(0, 10); w.created = (gh.created_at || '').slice(0, 10); }
  if (info.hint && DEV_HINT.test(info.hint)) set('status', 'In development');
  else if (!w.fetched && DEV_WORDS.test([gh && gh.description, readmeIntro(md)].join(' ').replace(/\bdevelop\w*\b/gi, ''))) set('status', 'In development');
  if (info.hint && /\bclient\b/i.test(info.hint)) set('kind', 'client');
  if (info.hint && /\b(hobby|personal|own)\b/i.test(info.hint)) set('kind', 'hobby');
  w.fetched = todayISO();
}

/* which client project (if any) a link belongs to */
function projectForLink(link) {
  const n = normUrl(link); if (!n) return null;
  return S.projects.find(p => (p.links || []).some(l => l.url && normUrl(l.url) === n)) || null;
}

function findWork(info) {
  const r = info.repo && info.repo.toLowerCase();
  return S.works.find(w => (r && w.repo && w.repo.toLowerCase().endsWith('/' + r)) || (info.live && w.url && normUrl(w.url) === normUrl(info.live)));
}

/* paste box: any number of links, one work per line (a live link and its repo on one line make one work) */
function linesToItems(text) {
  const items = [];
  String(text || '').split(/\n+/).forEach(line => {
    const urls = line.match(/(https?:\/\/[^\s,]+|(?:[\w-]+\.)?github\.(?:io|com)\/?[^\s,]*)/gi) || [];
    if (!urls.length) return;
    const hint = urls.reduce((s, u) => s.replace(u, ' '), line).replace(/[()\[\]]/g, ' ').trim();
    const parsed = urls.map(parseWorkLink).filter(Boolean);
    const real = parsed.find(x => x.repo && !x.guessed), guess = parsed.find(x => x.repo && x.guessed), live = parsed.find(x => x.live);
    const item = { repo: (real || guess || {}).repo || '', guessed: !real && !!guess, live: live ? live.live : '', hint };
    if (item.repo || item.live) items.push(item);
  });
  return items;
}

let worksBusy = false;
async function addWorks(items, opts = {}) {
  if (worksBusy) return toast('Still fetching the last links — one moment');
  if (!items.length) return toast('Paste a live site or GitHub link first', 'err');
  worksBusy = true;
  const ws = items.map(it => {
    let w = findWork(it);
    if (!w) {
      const p = opts.pid ? projectById(opts.pid) : projectForLink(it.live) || projectForLink(it.repo && `https://github.com/${it.repo}`);
      w = { id: uid('w'), name: prettyName(it.repo ? it.repo.split('/')[1] : (it.live || '').replace(/^https?:\/\//, '').split('/')[0]), url: '', repo: '', intro: '', type: 'Other', kind: p ? 'client' : 'hobby', status: 'Live', tech: [], stars: 0, updated: '', image: '', pid: p ? p.id : '', locked: [], added: todayISO() };
      S.works.unshift(w);
    }
    if (it.live && !w.url) w.url = it.live;
    w._busy = true;
    return [w, it];
  });
  Store.save(true); rerenderView();
  let rate = false;
  for (const [w, it] of ws) {
    try { if (!rate) await enrichWork(w, it); } catch (e) { if (e.message === 'rate') rate = true; }
    delete w._busy; Store.save(true); if (UI.view === 'works') rerenderView();
  }
  worksBusy = false;
  toast(rate ? 'GitHub allows about 60 look-ups an hour from one network — the rest can be refreshed later' : `${ws.length} work${ws.length > 1 ? 's' : ''} added — check the type and stage`, rate ? 'err' : '');
}

/* client projects with a live site or repo that aren't in the works yet */
function projectWorkCandidates() {
  return S.projects.map(p => {
    const live = (p.links || []).find(l => l.kind === 'Live site' && l.url) || (p.links || []).find(l => l.kind === 'Dummy / preview' && l.url);
    const repo = (p.links || []).find(l => l.kind === 'Repository' && l.url);
    if (!live && !repo) return null;
    const item = { live: live ? live.url : '', repo: repo ? (parseWorkLink(repo.url) || {}).repo || '' : '', hint: 'client', pid: p.id };
    return findWork(item) ? null : item;
  }).filter(Boolean);
}

/* ---------- the share message ---------- */
const SHARE_KEY = 'studioDesk.share';
function shareState() {
  if (!UI.share) {
    let saved = {}; try { saved = JSON.parse(localStorage.getItem(SHARE_KEY) || '{}'); } catch (e) { saved = {}; }
    UI.share = { sel: [], cat: 'all', type: 'all', to: '', text: null, style: 'pro', tech: true, code: false, contact: true, withLink: true, ...saved, sel: [], to: '', text: null, link: '', linkSig: '' };
  }
  return UI.share;
}
const saveShareOpts = () => { const { style, tech, code, contact, withLink } = UI.share; localStorage.setItem(SHARE_KEY, JSON.stringify({ style, tech, code, contact, withLink })); };
const listAnd = a => a.length < 2 ? (a[0] || '') : a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1];
const uniq = a => [...new Set(a)];

function shownWorks(sh = shareState()) {
  return S.works.filter(w => (sh.cat === 'all' || w.kind === sh.cat) && (sh.type === 'all' || w.type === sh.type));
}
function pickedWorks(sh = shareState()) {
  const sel = S.works.filter(w => sh.sel.includes(w.id));
  return sel.length ? sel : shownWorks(sh);
}

function composeShare(works, o) {
  if (!works.length) return '';
  const pr = S.profile, n = works.length, style = o.style, pro = style === 'pro', short = style === 'short';
  const to = (o.to || '').trim();
  const types = uniq(works.map(w => w.type)), kinds = uniq(works.map(w => w.kind));
  const hobby = kinds.length === 1 && kinds[0] === 'hobby', client = kinds.length === 1 && kinds[0] === 'client';
  const skills = listAnd(types.map(t => TYPE_PLURAL[t]));
  const dot = s => (s && !/[.!?…]$/.test(s) ? s + '.' : s);
  const out = [];
  out.push(pro ? `Hello${to ? ' ' + to : ''},` : style === 'friendly' ? `Hey${to ? ' ' + to : ''}!` : `Hi${to ? ' ' + to : ''},`);
  out.push('');
  if (pro && (pr.name || pr.studio)) out.push(`I'm ${[pr.name, pr.studio && `from ${pr.studio}`].filter(Boolean).join(' ')} — I design and build hand-coded, responsive websites.`);
  if (n === 1) {
    const w = works[0], what = TYPE_ONE[w.type];
    out.push(pro ? `I'd like to share ${what} I designed and built${w.kind === 'client' ? ' for a client' : hobby ? ' as a personal project' : ''}: ${w.name}.` : short ? `Have a look at ${w.name}:` : `Check out ${what} I built — ${w.name}!`);
    out.push('');
    if (!short && w.intro) out.push(dot(introOf(w)), '');
    out.push(workLink(w));
    if (o.code && w.repo && w.url) out.push(`Code: ${w.repo}`);
    if (o.tech && !short && w.tech.length) out.push(`Built with ${listAnd(w.tech)}.`);
    if (w.status === 'In development') out.push('', short ? '(still in development)' : `It's still in development, so feedback is very welcome.`);
  } else {
    const what = types.length === 1 ? TYPE_PLURAL[types[0]] : hobby ? 'personal projects' : client ? 'client websites' : 'projects';
    if (types.length === 1) out.push(pro ? `Here are some ${what} I've designed and built${client ? ' for clients' : hobby ? ' as personal projects' : ''}:` : short ? `Some ${what} I've built:` : `Here are some ${what} I've been building:`);
    else out.push(pro ? `Here are some ${what} I've designed and built — ${skills}:` : short ? (hobby ? 'Some personal projects I\'ve built:' : 'Some of my work:') : `Here's some of what I've been building — ${skills}:`);
    const item = w => {
      const lines = [`• ${w.name}${w.status === 'In development' ? ' (in development)' : ''}`];
      if (!short && w.intro) lines.push(`  ${firstSentence(introOf(w), 120)}`);
      if (o.tech && !short && w.tech.length) lines.push(`  Built with ${w.tech.join(', ')}`);
      lines.push(`  ${workLink(w)}`);
      if (o.code && w.repo && w.url) lines.push(`  Code: ${w.repo}`);
      return lines.join('\n');
    };
    if (types.length > 1 && n >= 3 && !short) {
      types.forEach(t => { const g = works.filter(w => w.type === t); out.push('', TYPE_PLURAL[t].replace(/^\w/, c => c.toUpperCase()) + ':', ...g.map(item)); });
    } else out.push('', ...works.map(item).join('\n\n').split('\n'));
  }
  if (o.link) out.push('', pro ? (n === 1 ? 'You can also see it in my showcase:' : 'You can see them all in one place here:') : short ? 'All in one place:' : 'See them all here:', o.link);
  out.push('');
  if (pro) out.push(n === 1 ? `If you'd like something similar for your work or business, I'd be happy to talk.` : `If you'd like a website like these for your work or business, I'd be happy to talk.`);
  else if (style === 'friendly') out.push(n === 1 ? 'Would love to know what you think!' : 'Would love to hear what you think!');
  if (o.contact) {
    const sig = [pr.name, pr.studio, pr.phone, pr.website || pr.email].filter(Boolean);
    if (sig.length) { out.push(''); if (pro) out.push('Thanks,'); out.push(pro ? sig.join('\n') : `— ${[pr.name || pr.studio, pr.phone].filter(Boolean).join(' · ')}`); }
  }
  return out.join('\n').replace(/\n{3,}/g, '\n\n').trim();
}

const shareText = () => { const sh = shareState(); return sh.text != null ? sh.text : composeShare(pickedWorks(sh), { ...sh, link: sh.withLink ? sh.link : '' }); };

/* ---------- the showcase link: the picked works packed into show.html#… (nothing stored on a server) ---------- */
function showData(works, sh) {
  const pr = S.profile;
  return { v: 1, n: pr.name || '', s: pr.studio || '', c: sh.contact ? { p: pr.phone || '', e: pr.email || '', w: pr.website || '' } : null,
    w: works.map(w => ({ n: w.name, u: w.url, r: sh.code ? w.repo : '', i: clipText(introOf(w), 240), y: w.type, st: w.status, t: w.tech.slice(0, 8), im: w.image, k: w.kind })) };
}
const b64url = u => { let s = ''; for (let i = 0; i < u.length; i += 8192) s += String.fromCharCode.apply(null, u.subarray(i, i + 8192)); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
async function packShow(obj) {
  const json = JSON.stringify(obj);
  if (window.CompressionStream) {
    try { return 'z' + b64url(new Uint8Array(await new Response(new Blob([json]).stream().pipeThrough(new CompressionStream('deflate-raw'))).arrayBuffer())); } catch (e) { /* plain below */ }
  }
  return 'j' + b64url(new TextEncoder().encode(json));
}
/* keep the link in step with what is picked; the message and the link box update when it changes */
async function updateShowLink() {
  const sh = shareState(), works = pickedWorks(sh);
  if (!works.length) return;
  const data = showData(works, sh), sig = JSON.stringify(data);
  if (sig === sh.linkSig) return;
  sh.linkSig = sig;
  const link = new URL('show.html', location.href.split('#')[0]).href + '#' + await packShow(data);
  if (sh.linkSig !== sig) return;
  sh.link = link;
  const box = $('#sh-link'); if (box) box.value = link;
  const open = $('#sh-open'); if (open) open.href = link;
  refreshShareText();
}
const refreshShareText = () => { const t = $('#sh-text'); if (t && UI.share.text == null) t.value = shareText(); };

/* ---------- the page ---------- */
function workCard(w, on) {
  const busy = w._busy;
  return `<article class="wk ${on ? 'on' : ''} ${busy ? 'busy' : ''}" style="--h:${hueOf(w.id + w.name)}">
    <button class="wk-thumb" data-act="wk-pick" data-id="${w.id}" aria-pressed="${on}" title="${on ? 'Remove from message' : 'Add to message'}">
      ${w.image ? `<img src="${esc(w.image)}" alt="" loading="lazy" referrerpolicy="no-referrer" onerror="this.remove()">` : ''}<span class="ph">${ico(TYPE_ICON[w.type] || 'globe')}</span>
      <span class="wk-pick">${ico('check')}</span></button>
    <div class="wk-body">
      <div class="wk-tags"><span>${esc(w.type)}</span>${w.kind === 'client' ? '<span class="cl">Client</span>' : '<span class="hb">Hobby</span>'}${w.status === 'In development' ? '<span class="dev">In development</span>' : ''}</div>
      <b class="wk-n" data-act="wk-pick" data-id="${w.id}">${esc(w.name || 'Untitled')}</b>
      <p class="wk-i">${busy ? 'Finding details on GitHub and the site…' : esc(w.intro || 'No introduction yet — tap edit to write one.')}</p>
      ${w.tech.length ? `<div class="wk-tech">${w.tech.map(t => `<em>${esc(t)}</em>`).join('')}</div>` : ''}
      <div class="wk-foot">${w.url ? `<a class="lnk" href="${esc(w.url)}" target="_blank" rel="noopener">${ico('globe')}Live</a>` : ''}${w.repo ? `<a class="lnk" href="${esc(w.repo)}" target="_blank" rel="noopener">${ico('code')}Code</a>` : ''}
        <span class="mut">${w.updated ? fmtDate(w.updated, 'short') : ''}${w.stars ? ` · ★ ${w.stars}` : ''}</span>
        <button class="ib" data-act="wk-edit" data-id="${w.id}" title="Edit">${ico('edit')}</button></div>
    </div></article>`;
}

function vWorks() {
  const sh = shareState(), all = S.works;
  sh.sel = sh.sel.filter(id => workById(id));
  const shown = shownWorks(sh), picked = pickedWorks(sh), selN = sh.sel.length;
  const live = all.filter(w => w.status === 'Live').length, dev = all.length - live;
  const cand = projectWorkCandidates();
  const kCount = k => all.filter(w => w.kind === k).length;
  const types = WORK_TYPES.filter(t => all.some(w => w.type === t && (sh.cat === 'all' || w.kind === sh.cat)));
  const chip = (act, v, label, n, on) => `<button class="chip ${on ? 'on' : ''}" data-act="${act}" data-v="${esc(v)}">${esc(label)}${n != null ? ` <span class="mut">${n}</span>` : ''}</button>`;
  const opt = (k, label) => `<label class="chk"><input type="checkbox" data-ui="sh-${k}"${sh[k] ? ' checked' : ''}><span>${label}</span></label>`;
  return `<div class="page-h"><div><h1>Share your skills</h1><p class="mut">${all.length ? `${all.length} work${all.length > 1 ? 's' : ''} · ${live} live${dev ? ` · ${dev} in development` : ''}. Pick works and send a message that fits them.` : 'Your client sites and hobby projects in one place, ready to share.'}</p></div>
      <div class="acts">${cand.length ? btn(`${ico('plus')}Add client projects (${cand.length})`, 'wk-from-projects') : ''}</div></div>
    <div class="wk-layout">
      <div class="wk-main">
        <section class="card wk-add"><div class="card-h"><h3>Add works</h3><span class="mut sm">Paste live sites or GitHub links, one per line</span></div>
          <textarea id="wk-links" rows="2" placeholder="https://you.github.io/project/   or   https://github.com/you/project"></textarea>
          <div class="acts"><button class="btn pri" data-act="wk-add">${ico('search')}Find details &amp; add</button><span class="mut sm">Name, introduction, type and tech come from GitHub and the site. Write “developing” after a link to mark it in development.</span></div>
        </section>
        ${all.length ? `<div class="wk-filters">
          <div class="chips">${chip('wk-cat', 'all', 'All works', all.length, sh.cat === 'all')}${chip('wk-cat', 'client', 'Client work', kCount('client'), sh.cat === 'client')}${chip('wk-cat', 'hobby', 'Hobby projects', kCount('hobby'), sh.cat === 'hobby')}</div>
          ${types.length > 1 ? `<div class="chips">${chip('wk-type', 'all', 'Every type', null, sh.type === 'all')}${types.map(t => chip('wk-type', t, t, all.filter(w => w.type === t && (sh.cat === 'all' || w.kind === sh.cat)).length, sh.type === t)).join('')}</div>` : ''}
        </div>
        <div class="wk-grid">${shown.map(w => workCard(w, sh.sel.includes(w.id))).join('') || emptyState('Nothing here', 'No works match these filters.')}</div>` : emptyState('No works yet', 'Paste the links to your live sites or GitHub repositories above. Client projects with a live link can be added in one tap.')}
      </div>
      ${all.length ? `<aside class="card wk-share" id="wk-share">
        <div class="card-h"><h3>Message</h3><span class="mut sm">${selN ? `${selN} selected · <button class="lnkbtn" data-act="wk-clear">clear</button>` : `All ${picked.length} shown — tap works to pick`}</span></div>
        <div class="wk-sty">${[['pro', 'Professional'], ['friendly', 'Friendly'], ['short', 'Short']].map(([k, l]) => `<button class="tab ${sh.style === k ? 'on' : ''}" data-act="wk-style" data-v="${k}">${l}</button>`).join('')}</div>
        <label class="fld"><span>To</span><input data-ui="sh-to" value="${esc(sh.to)}" placeholder="Their name (optional)" autocomplete="off"></label>
        <div class="wk-opts">${opt('tech', 'Tech used')}${opt('code', 'GitHub links')}${opt('contact', 'My contact')}</div>
        <div class="wk-link"><div class="wk-link-h"><b>${ico('cube')}Showcase link</b><label class="chk"><input type="checkbox" data-ui="sh-withLink"${sh.withLink ? ' checked' : ''}><span>Add to message</span></label></div>
          <div class="wk-link-r"><input id="sh-link" readonly value="${esc(sh.link)}" placeholder="Making your link…" onclick="this.select()"><button class="btn sm" data-act="sh-link-copy">${ico('copy')}Copy</button><a class="btn sm" id="sh-open" href="${esc(sh.link || '#')}" target="_blank" rel="noopener">Open ↗</a></div>
          <span class="mut sm">A 3D page of the ${picked.length} work${picked.length === 1 ? '' : 's'} you picked, with live thumbnails. The works travel inside the link.</span></div>
        <textarea id="sh-text" data-ui="sh-text" rows="14">${esc(shareText())}</textarea>
        <p class="mut sm wk-hint">${sh.text != null ? 'Edited by you — <button class="lnkbtn" data-act="wk-rewrite">write it again</button>' : 'Changes with what you pick. Edit freely before sending.'}</p>
        <div class="wk-send"><button class="btn pri" data-act="sh-wa">${ico('chat')}WhatsApp</button><button class="btn" data-act="sh-copy">${ico('copy')}Copy</button><button class="btn" data-act="sh-mail">${ico('mail')}Email</button>${navigator.share ? `<button class="btn" data-act="sh-share">${ico('share')}Share…</button>` : ''}</div>
      </aside>` : ''}
    </div>
    ${selN ? `<div class="wk-bar"><span><b>${selN}</b> selected</span><button class="btn pri sm" data-act="wk-goshare">Write message ↓</button></div>` : ''}`;
}

function workModal(id) {
  const w = workById(id); if (!w) return;
  const R = 'W:' + w.id;
  const projects = [['', '— none —'], ...S.projects.map(p => [p.id, `${clientLabel(clientOf(p))} — ${p.title}`])];
  openModal(`<div class="modal-h"><h3>Edit work</h3><button class="ib" data-act="modal-close">×</button></div>
    <div class="modal-b">
      <div class="frow">${fld('Name', inp(R, 'name', w.name), 'grow')}</div>
      <div class="frow">${fld('Live site', inp(R, 'url', w.url, { ph: 'https://…' }))}${fld('GitHub repository', inp(R, 'repo', w.repo, { ph: 'https://github.com/…' }))}</div>
      <div class="frow">${fld('Introduction', ta(R, 'intro', w.intro, { rows: 3, ph: 'One or two lines about the work' }), 'grow')}</div>
      <div class="frow">${fld('Type', sel(R, 'type', w.type, WORK_TYPES))}${fld('Category', sel(R, 'kind', w.kind, WORK_KINDS))}${fld('Stage', sel(R, 'status', w.status, WORK_STATUS))}</div>
      <div class="frow">${fld('Built with', inp(R, 'techText', w.tech.join(', '), { ph: 'HTML, CSS, JavaScript' }))}${w.kind === 'client' ? fld('Client project', sel(R, 'pid', w.pid, projects)) : ''}</div>
      ${w.fetched ? `<p class="mut sm">Details last fetched ${fmtDate(w.fetched, 'short')}${w.created ? ` · repository started ${fmtDate(w.created, 'short')}` : ''}. Fields you edit here are kept when you refresh.</p>` : ''}
    </div>
    <div class="modal-f"><button class="btn warn" data-act="wk-del" data-id="${w.id}">Remove</button><span class="grow"></span><button class="btn" data-act="wk-refresh" data-id="${w.id}">Refresh from GitHub</button><button class="btn pri" data-act="modal-close">Done</button></div>`);
}

let wkRerender = null;
function workFieldHook(w, k, v) {
  if (k === 'techText') { w.tech = String(v).split(',').map(s => s.trim()).filter(Boolean); delete w.techText; k = 'tech'; }
  if (!w.locked.includes(k)) w.locked.push(k);
  clearTimeout(wkRerender); wkRerender = setTimeout(() => { if (UI.view === 'works') rerenderView(); }, 250);
}

function shareField(el, e) {
  const sh = shareState(), k = el.dataset.ui.slice(3);
  if (k === 'text') { if (e.type === 'input') { sh.text = el.value; const h = $('.wk-hint'); if (h && !h.dataset.e) { h.dataset.e = 1; h.innerHTML = 'Edited by you — <button class="lnkbtn" data-act="wk-rewrite">write it again</button>'; } } return; }
  if (k === 'to') { if (e.type === 'input') { sh.to = el.value; refreshShareText(); } return; }
  if (e.type !== 'change') return;
  sh[k] = el.checked; sh.text = null; saveShareOpts(); refreshShareText(); updateShowLink();
}

async function shareCopy(t) {
  try { await navigator.clipboard.writeText(t); toast('Message copied'); }
  catch (e) { const ta = $('#sh-text'); if (ta) { ta.select(); try { document.execCommand('copy'); toast('Message copied'); } catch (_) { toast('Select the text and copy it', 'err'); } } }
}

function worksAction(act, a) {
  const sh = shareState();
  switch (act) {
    case 'wk-add': { const box = $('#wk-links'); const items = linesToItems(box ? box.value : ''); if (items.length && box) box.value = ''; addWorks(items); return true; }
    case 'wk-from-projects': { const c = projectWorkCandidates(); (async () => { for (const it of c) await addWorks([it], { pid: it.pid }); })(); return true; }
    case 'wk-pick': { const id = a.dataset.id; sh.sel = sh.sel.includes(id) ? sh.sel.filter(x => x !== id) : [...sh.sel, id]; sh.text = null; rerenderView(); return true; }
    case 'wk-clear': sh.sel = []; sh.text = null; rerenderView(); return true;
    case 'wk-cat': sh.cat = a.dataset.v; sh.type = 'all'; sh.text = null; rerenderView(); return true;
    case 'wk-type': sh.type = a.dataset.v; sh.text = null; rerenderView(); return true;
    case 'wk-style': sh.style = a.dataset.v; sh.text = null; saveShareOpts(); rerenderView(); return true;
    case 'wk-rewrite': sh.text = null; rerenderView(); return true;
    case 'wk-goshare': $('#wk-share')?.scrollIntoView({ behavior: 'smooth', block: 'start' }); return true;
    case 'wk-edit': workModal(a.dataset.id); return true;
    case 'wk-del': { const w = workById(a.dataset.id); if (!w || !confirm(`Remove “${w.name}” from your works? The site and repository are not touched.`)) return true; S.works = S.works.filter(x => x.id !== w.id); Store.save(true); closeModal(); rerenderView(); toast('Work removed'); return true; }
    case 'wk-refresh': {
      const w = workById(a.dataset.id); if (!w) return true;
      closeModal(); w._busy = true; rerenderView();
      enrichWork(w, {}).catch(e => toast(e.message === 'rate' ? 'GitHub look-up limit reached — try again in an hour' : 'Could not reach GitHub', 'err'))
        .finally(() => { delete w._busy; Store.save(true); rerenderView(); });
      return true;
    }
    case 'sh-copy': shareCopy(shareText()); return true;
    case 'sh-link-copy': if (sh.link) navigator.clipboard.writeText(sh.link).then(() => toast('Showcase link copied'), () => { $('#sh-link')?.select(); toast('Select and copy the link', 'err'); }); return true;
    case 'sh-wa': window.open(`https://wa.me/?text=${encodeURIComponent(shareText())}`, '_blank', 'noopener'); return true;
    case 'sh-mail': {
      const ws = pickedWorks(sh), pr = S.profile;
      const subject = ws.length === 1 ? `${ws[0].name} — ${TYPE_ONE[ws[0].type].replace(/^an? /, '')} by ${pr.studio || pr.name || 'me'}` : `Some of my work${pr.studio ? ' — ' + pr.studio : ''}`;
      location.href = `mailto:?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(shareText())}`;
      return true;
    }
    case 'sh-share': navigator.share({ text: shareText(), title: 'My work' }).catch(() => {}); return true;
  }
  return false;
}
