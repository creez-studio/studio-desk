/* Studio Desk inside the Mac or Android app: saving files, printing, sharing and outside links go through the app.
   In a normal browser this file does nothing. */
(() => {
  const mac = window.webkit && window.webkit.messageHandlers && window.webkit.messageHandlers.sd;
  const droid = window.SDNative;
  if (!mac && !droid) return;
  const send = msg => (mac ? mac.postMessage(msg) : droid.post(JSON.stringify(msg)));
  const base64 = blob => new Promise((res, rej) => {
    const r = new FileReader();
    r.onload = () => res(String(r.result).split(',')[1] || '');
    r.onerror = () => rej(r.error);
    r.readAsDataURL(blob);
  });
  window.SD_APP = mac ? 'mac' : 'android';
  document.documentElement.classList.add('in-app', 'in-' + window.SD_APP);
  window.sdNativeSave = async (blob, name) => send({ type: 'save', name, mime: blob.type || 'application/octet-stream', data: await base64(blob) });
  window.print = () => send({ type: 'print', title: document.title });
  window.open = url => { if (url) send({ type: 'open', url: new URL(String(url), location.href).href }); return null; };
  document.addEventListener('click', e => {
    const a = e.target.closest && e.target.closest('a[target="_blank"]');
    if (a && a.href) { e.preventDefault(); send({ type: 'open', url: a.href }); }
  }, true);
  /* apps from version 2 add: sharing on Mac, the client's chat on Android, and reminders */
  const ver = +((navigator.userAgent.match(/StudioDesk\/(\d+)/) || [])[1] || 1);
  window.SD_APP_VERSION = ver;
  if (droid || ver >= 2) {
    navigator.canShare = d => !!d;
    navigator.share = async d => {
      const f = (d && d.files || [])[0];
      send({ type: 'share', text: d.text || '', title: d.title || '', phone: d.sdPhone || '', name: f ? f.name : '', mime: f ? f.type : '', data: f ? await base64(f) : '' });
    };
  }
  if (ver >= 2) {
    window.sdNativeReminders = items => send({ type: 'reminders', items });
    window.sdNativeDue = r => send({ type: 'due', id: r.id, title: r.title, body: r.body });
  }
})();
