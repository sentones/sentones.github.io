/* Shared helpers for every page */
(function () {
  const cfg = window.APP_CONFIG || {};
  const memory = {};
  const store = {
    get(k) { try { return localStorage.getItem(k); } catch (e) { return k in memory ? memory[k] : null; } },
    set(k, v) { try { localStorage.setItem(k, v); } catch (e) { memory[k] = v; } },
    del(k) { try { localStorage.removeItem(k); } catch (e) { delete memory[k]; } }
  };

  const App = {
    cfg,

    getSession() {
      try { return JSON.parse(store.get('ec_session') || 'null'); } catch (e) { return null; }
    },
    setSession(s) { store.set('ec_session', JSON.stringify(s)); },
    clearSession() { store.del('ec_session'); },

    /** Calls the Apps Script backend. Sent as text/plain so the browser skips the CORS preflight. */
    async call(action, payload, opts) {
      opts = opts || {};
      if (!cfg.API_URL || cfg.API_URL.indexOf('PASTE_') === 0) {
        throw new Error('This app is not connected yet. Put your Apps Script URL in config.js.');
      }
      const body = Object.assign({ action }, payload || {});
      if (opts.auth) {
        const s = App.getSession();
        body.token = s && s.token;
      }
      let res;
      try {
        res = await fetch(cfg.API_URL, { method: 'POST', body: JSON.stringify(body) });
      } catch (e) {
        throw new Error('Could not reach the server. Check your internet connection and try again.');
      }
      let data;
      try { data = await res.json(); } catch (e) { throw new Error('The server sent an unexpected reply. Please try again.'); }
      if (!data.ok) {
        if (data.code === 'AUTH' && opts.auth) {
          App.clearSession();
          if (!/index\.html$|\/$/.test(location.pathname)) {
            location.href = App.url('index.html', { next: location.pathname.split('/').pop() + location.search });
            return new Promise(() => {});
          }
        }
        throw new Error(data.error || 'Something went wrong.');
      }
      return data.data;
    },

    param(name) { return new URLSearchParams(location.search).get(name); },

    url(page, params) {
      const u = new URL(page, location.href);
      u.search = ''; u.hash = '';
      Object.keys(params || {}).forEach(k => u.searchParams.set(k, params[k]));
      return u.toString();
    },

    esc(s) {
      return String(s == null ? '' : s).replace(/[&<>"']/g, c =>
        ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    },

    fmtDate(s) {
      if (!s) return '';
      const d = new Date(s);
      if (isNaN(d)) return s;
      return d.toLocaleString(undefined, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' });
    },

    fmtTime(s) {
      if (!s) return '';
      const d = new Date(s);
      if (isNaN(d)) return s;
      const today = new Date().toDateString() === d.toDateString();
      return today
        ? d.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })
        : d.toLocaleString(undefined, { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
    },

    toast(msg, type) {
      let box = document.getElementById('toasts');
      if (!box) { box = document.createElement('div'); box.id = 'toasts'; document.body.appendChild(box); }
      const t = document.createElement('div');
      t.className = 'toast ' + (type || '');
      t.textContent = msg;
      box.appendChild(t);
      setTimeout(() => t.classList.add('out'), 3200);
      setTimeout(() => t.remove(), 3600);
    },

    busy(btn, on, label) {
      if (!btn) return;
      if (on) { btn.dataset.label = btn.textContent; btn.textContent = label || 'Please wait…'; btn.disabled = true; }
      else { btn.textContent = btn.dataset.label || btn.textContent; btn.disabled = false; }
    },

    /** Draws a QR code into el (needs qrcode.min.js). Returns the canvas. */
    qr(el, text, size) {
      el.innerHTML = '';
      new QRCode(el, { text, width: size, height: size, correctLevel: QRCode.CorrectLevel.M });
      return el.querySelector('canvas');
    },

    /** A printable PNG: title, QR and caption on white. */
    qrPoster(text, title, caption) {
      const tmp = document.createElement('div');
      const qrCanvas = App.qr(tmp, text, 600);
      const W = 800, H = 1000;
      const c = document.createElement('canvas');
      c.width = W; c.height = H;
      const g = c.getContext('2d');
      g.fillStyle = '#fff'; g.fillRect(0, 0, W, H);
      g.fillStyle = '#111827'; g.textAlign = 'center';
      g.font = 'bold 44px system-ui, sans-serif';
      App._wrap(g, title, W / 2, 90, W - 100, 54, 2);
      g.drawImage(qrCanvas, 100, 210, 600, 600);
      g.font = '28px system-ui, sans-serif'; g.fillStyle = '#4b5563';
      App._wrap(g, caption || 'Scan to register', W / 2, 880, W - 100, 36, 3);
      return c;
    },

    _wrap(g, text, x, y, maxW, lineH, maxLines) {
      const words = String(text).split(/\s+/);
      let line = '', lines = [];
      words.forEach(w => {
        const test = line ? line + ' ' + w : w;
        if (g.measureText(test).width > maxW && line) { lines.push(line); line = w; } else line = test;
      });
      if (line) lines.push(line);
      lines.slice(0, maxLines).forEach((l, i) => g.fillText(l, x, y + i * lineH));
    },

    download(canvas, filename) {
      const a = document.createElement('a');
      a.href = canvas.toDataURL('image/png');
      a.download = filename;
      document.body.appendChild(a); a.click(); a.remove();
    },

    async copy(text) {
      try { await navigator.clipboard.writeText(text); App.toast('Copied', 'ok'); }
      catch (e) { window.prompt('Copy this:', text); }
    },

    slug(s) { return String(s || 'event').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'event'; }
  };

  window.App = App;
  document.addEventListener('DOMContentLoaded', () => {
    document.querySelectorAll('[data-app-name]').forEach(el => { el.textContent = cfg.APP_NAME || 'Event Check-in'; });
  });
})();
