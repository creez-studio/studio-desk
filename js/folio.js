/* Four Fold — the folio: files stand in a 3D row like paper folders and the open one comes forward,
   glowing. Swipe, drag, use the arrow keys or the wheel, or click a folder. Live sites show as real thumbnails.
   Used by the app (project files), the client status page and the public showcase. Needs no other script. */
(function () {
  const FO_ICONS = {
    doc: '<path d="M7.5 3H14l5 5v11.5a1.5 1.5 0 0 1-1.5 1.5h-10A1.5 1.5 0 0 1 6 19.5v-15A1.5 1.5 0 0 1 7.5 3z"/><path d="M14 3v5h5M9 13h6M9 16.5h4"/>',
    site: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c2.5 2.6 3.8 5.6 3.8 9s-1.3 6.4-3.8 9c-2.5-2.6-3.8-5.6-3.8-9S9.5 5.6 12 3z"/>',
    editor: '<path d="M4 20h4L19 9a2.8 2.8 0 0 0-4-4L4 16z"/><path d="M13.5 6.5l4 4"/>',
    work: '<rect x="3" y="4.5" width="18" height="13" rx="2"/><path d="M8 20.5h8M12 17.5v3"/>'
  };
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const icon = k => `<svg viewBox="0 0 24 24" aria-hidden="true">${FO_ICONS[k] || FO_ICONS.doc}</svg>`;
  const states = {};   // remembered open folder per folio key, so a redraw keeps your place

  function face(it) {
    if (it.img) return `<span class="fo-shot"><img src="${esc(it.img)}" alt="" loading="lazy" referrerpolicy="no-referrer" onerror="this.parentNode.classList.add('nf');this.remove()"></span>`;
    if (it.frame) return `<span class="fo-shot fr" data-frame="${esc(it.frame)}"><i class="fo-url">${esc(String(it.frame).replace(/^https?:\/\//, '').replace(/\/$/, ''))}</i></span>`;
    return `<span class="fo-shot paper"><b>${esc(it.paperTitle || it.title)}</b><i></i><i></i><i class="s"></i><i></i><i class="s"></i>${it.paperAmt ? `<em>${esc(it.paperAmt)}</em>` : ''}</span>`;
  }

  function mount(el, items, opts = {}) {
    if (!el) return null;
    const key = opts.key || 'fo';
    const f = { el, items, opts, active: Math.min(opts.start != null ? opts.start : states[key] != null ? states[key] : 0, Math.max(0, items.length - 1)) };
    if (!items.length) { el.innerHTML = `<div class="fo-empty">${esc(opts.empty || 'Nothing here yet')}</div>`; return f; }
    el.classList.add('folio');
    el.innerHTML = `
      <div class="fo-stage" tabindex="0" role="tablist" aria-label="${esc(opts.label || 'Files')}">
        <div class="fo-arc" aria-hidden="true"><svg viewBox="0 0 400 120" preserveAspectRatio="none"><path d="M10 118 Q200 -38 390 118"/></svg>
          <span class="fo-knob"><button class="fo-nav" data-fo="-1" aria-label="Previous">‹</button><button class="fo-nav" data-fo="1" aria-label="Next">›</button></span></div>
        <div class="fo-track">${items.map((it, i) => `
          <button class="fo-card k-${esc(it.kind || 'doc')}" data-fi="${i}" role="tab" title="${esc(it.title)}">
            <span class="fo-sheet s1"></span><span class="fo-sheet s2"></span>
            <span class="fo-face">${face(it)}
              <span class="fo-ico">${icon(it.kind)}</span>
              <span class="fo-lab"><b>${esc(it.label || it.title)}</b>${it.meta ? `<small>${esc(it.meta)}</small>` : ''}</span></span>
          </button>`).join('')}</div>
        <div class="fo-chip" aria-live="polite"></div>
        <div class="fo-count"></div>
      </div>
      <div class="fo-detail"></div>`;
    f.stage = el.querySelector('.fo-stage');
    f.cards = [...el.querySelectorAll('.fo-card')];
    f.chip = el.querySelector('.fo-chip');
    f.detail = el.querySelector('.fo-detail');
    f.knob = el.querySelector('.fo-knob');
    f.count = el.querySelector('.fo-count');

    const go = (i, why) => {
      i = Math.max(0, Math.min(items.length - 1, i));
      const changed = i !== f.active || why === 'init';
      f.active = i; states[key] = i;
      place(f);
      if (changed) {
        const it = items[i];
        f.chip.innerHTML = `<span><b>${esc(it.title)}</b>${it.sub ? `<small>${esc(it.sub)}</small>` : ''}</span>${it.stat ? `<em>${esc(it.stat)}</em>` : ''}<i></i>`;
        f.chip.classList.remove('in'); void f.chip.offsetWidth; f.chip.classList.add('in');
        f.count.textContent = `${i + 1} / ${items.length}`;
        if (opts.detail) { f.detail.innerHTML = opts.detail(it, i); f.detail.classList.remove('in'); void f.detail.offsetWidth; f.detail.classList.add('in'); loadFrames(f.detail); }
        if (opts.onChange && why !== 'init') opts.onChange(it, i, why);
      }
    };
    f.go = go;

    el.addEventListener('click', e => {
      const nav = e.target.closest('[data-fo]');
      if (nav) { e.preventDefault(); e.stopPropagation(); go(f.active + +nav.dataset.fo, 'nav'); return; }
      const c = e.target.closest('.fo-card');
      if (c && !f.dragged) { e.preventDefault(); e.stopPropagation(); const i = +c.dataset.fi; if (i === f.active && opts.onOpen) opts.onOpen(items[i], i); else go(i, 'click'); }
    });
    f.stage.addEventListener('keydown', e => {
      if (e.key === 'ArrowRight') { e.preventDefault(); go(f.active + 1, 'key'); }
      if (e.key === 'ArrowLeft') { e.preventDefault(); go(f.active - 1, 'key'); }
      if (e.key === 'Enter' && opts.onOpen) opts.onOpen(items[f.active], f.active);
    });
    let acc = 0, wt = 0;
    f.stage.addEventListener('wheel', e => {
      const d = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : (e.shiftKey ? e.deltaY : 0);
      if (!d) return;
      e.preventDefault(); acc += d; clearTimeout(wt); wt = setTimeout(() => (acc = 0), 180);
      if (Math.abs(acc) > 40) { go(f.active + Math.sign(acc), 'wheel'); acc = 0; }
    }, { passive: false });
    let sx = null;
    f.stage.addEventListener('pointerdown', e => { if (e.button || e.target.closest('[data-fo]')) return; sx = e.clientX; f.dragged = false; });
    f.stage.addEventListener('pointermove', e => {
      if (sx == null) return;
      const dx = e.clientX - sx, step = e.pointerType === 'touch' ? 34 : 44;
      if (Math.abs(dx) > step) {
        if (!f.dragged) { try { f.stage.setPointerCapture(e.pointerId); } catch (x) {} }
        go(f.active - Math.sign(dx), 'drag'); sx = e.clientX; f.dragged = true;
      }
    });
    const up = () => { sx = null; setTimeout(() => (f.dragged = false), 0); };
    f.stage.addEventListener('pointerup', up); f.stage.addEventListener('pointercancel', up);
    if (window.ResizeObserver) new ResizeObserver(() => place(f)).observe(el);
    requestAnimationFrame(() => { el.classList.add('ready'); go(f.active, 'init'); });
    return f;
  }

  function place(f) {
    const n = f.cards.length, a = f.active, w = f.stage.clientWidth || 800;
    const small = w < 620;
    const cw = small ? 112 : 148, gap = small ? 17 : 28, open = small ? 80 : 128, rot = 62;
    const vis = Math.max(3, Math.floor((w / 2 - open) / gap) + 1);
    f.stage.style.setProperty('--cw', cw + 'px');
    f.cards.forEach((c, i) => {
      const d = i - a, ad = Math.abs(d), s = Math.sign(d);
      const x = d === 0 ? 0 : s * (open + (ad - 1) * gap);
      c.style.transform = d === 0 ? `translate3d(-50%, -8px, ${small ? 70 : 120}px)` : `translate3d(calc(-50% + ${x}px), 0, ${-ad * 16}px) rotateY(${-s * rot}deg)`;
      c.style.zIndex = String(200 - ad);
      const hide = ad > vis;
      c.style.opacity = hide ? '0' : String(Math.max(0.35, 1 - Math.max(0, ad - vis + 3) * 0.2));
      c.style.pointerEvents = hide ? 'none' : '';
      c.classList.toggle('on', d === 0);
      c.setAttribute('aria-selected', String(d === 0));
      c.tabIndex = -1;
      if (ad <= 2) loadFrames(c);
    });
    if (f.knob) f.knob.style.setProperty('--p', n > 1 ? (a / (n - 1)).toFixed(3) : '0.5');
  }

  /* live-site thumbnails load only for folders near the front */
  function loadFrames(root) {
    root.querySelectorAll('.fr[data-frame]:not(.ld)').forEach(s => {
      s.classList.add('ld');
      const fr = document.createElement('iframe');
      fr.src = s.dataset.frame; fr.loading = 'lazy'; fr.tabIndex = -1; fr.setAttribute('aria-hidden', 'true');
      fr.setAttribute('scrolling', 'no'); fr.referrerPolicy = 'no-referrer';
      fr.setAttribute('sandbox', 'allow-scripts allow-same-origin');
      fr.onload = () => s.classList.add('ok');
      const fit = () => { fr.style.transform = `scale(${(s.clientWidth || 1) / 1280})`; };
      s.appendChild(fr); fit();
      if (window.ResizeObserver) new ResizeObserver(fit).observe(s);
    });
  }

  window.Folio = { mount, loadFrames, icon, state: k => states[k] };
})();
