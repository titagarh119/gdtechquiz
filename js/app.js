/* app.js - API, session, layout and shared helpers. */
'use strict';
const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const store = {
  get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } },
  set(k, v) { try { v === null ? localStorage.removeItem(k) : localStorage.setItem(k, JSON.stringify(v)); } catch { /* private mode */ } }
};
const session = (kind = 'student') => store.get('gd_' + kind);
const setSession = (kind, v) => store.set('gd_' + kind, v);
const fmtDate = s => s ? new Date(s).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' }) : '';
const fmtSecs = n => `${Math.floor(n / 60)}m ${Math.floor(n % 60)}s`;

function toast(msg, isError) {
  let box = $('#toasts'); if (!box) { box = document.createElement('div'); box.id = 'toasts'; box.setAttribute('aria-live', 'polite'); document.body.append(box); }
  const t = document.createElement('div'); t.className = 'toast' + (isError ? ' err' : ''); t.textContent = msg; box.append(t);
  setTimeout(() => t.remove(), isError ? 7000 : 4000);
}
let busy = 0;
function loading(on) {
  busy += on ? 1 : -1; let l = $('#loading');
  if (busy > 0 && !l) { l = document.createElement('div'); l.id = 'loading'; l.setAttribute('role', 'status'); l.setAttribute('aria-label', 'Loading'); l.innerHTML = '<i></i>'; document.body.append(l); }
  if (busy <= 0 && l) l.remove();
}
/* POST as text/plain so the browser sends no CORS preflight (Apps Script cannot answer OPTIONS). */
async function api(action, data = {}, opts = {}) {
  const kind = opts.kind || (action.startsWith('admin.') || document.body.dataset.page === 'admin' ? 'admin' : 'student');
  if (!GD_CONFIG.API_URL.startsWith('http')) throw new Error('The portal is not connected yet. Set API_URL in js/config.js.');
  if (!opts.quiet) loading(true);
  try {
    let res;
    try {
      const r = await fetch(GD_CONFIG.API_URL, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ action, data, token: session(kind)?.token }) });
      res = await r.json();
    } catch { throw Object.assign(new Error('Could not reach the server. Check your internet connection.'), { code: 'NETWORK' }); }
    if (!res.ok) {
      if (res.code === 'AUTH') { setSession(kind, null); if (!opts.quiet) setTimeout(() => location.href = kind === 'admin' ? 'admin.html' : 'login.html', 1500); }
      throw Object.assign(new Error(res.error), { code: res.code });
    }
    return res.data;
  } finally { if (!opts.quiet) loading(false); }
}
/* Runs an async UI action and shows any error as a toast. */
async function run(fn) { try { return await fn(); } catch (e) { toast(e.message, true); } }

function modal(html) {
  const d = document.createElement('dialog');
  d.innerHTML = html; document.body.append(d); d.addEventListener('close', () => d.remove());
  d.addEventListener('click', e => { if (e.target.closest('[data-close]')) d.close(); });
  d.showModal(); return d;
}
function ask(message, yes = 'Yes, continue') {
  return new Promise(resolve => {
    const d = modal(`<p>${esc(message)}</p><div class="actions"><button class="btn" data-yes>${esc(yes)}</button><button class="btn ghost" data-close>Cancel</button></div>`);
    let ok = false; $('[data-yes]', d).onclick = () => { ok = true; d.close(); }; d.addEventListener('close', () => resolve(ok));
  });
}
/* fields: [name, label, type, extra]. type: text|number|password|select|textarea|check|datetime-local|file */
function fieldsHtml(fields, v = {}) {
  return fields.map(([n, label, type = 'text', extra]) => {
    const val = v[n] ?? '';
    if (type === 'check') return `<label><input type="checkbox" name="${n}" ${['1', 'true', true].includes(val) ? 'checked' : ''}>${esc(label)}</label>`;
    let input;
    if (type === 'select') input = `<select name="${n}">${extra.map(o => { const [k, t] = Array.isArray(o) ? o : [o, o]; return `<option value="${esc(k)}" ${String(val) === String(k) ? 'selected' : ''}>${esc(t)}</option>`; }).join('')}</select>`;
    else if (type === 'textarea') input = `<textarea name="${n}">${esc(val)}</textarea>`;
    else if (type === 'datetime-local') input = `<input type="datetime-local" name="${n}" value="${val ? esc(new Date(new Date(val) - new Date(val).getTimezoneOffset() * 60000).toISOString().slice(0, 16)) : ''}">`;
    else input = `<input type="${type}" name="${n}" value="${type === 'file' ? '' : esc(val)}" ${extra || ''}>`;
    return `<div><label>${esc(label)}</label>${input}</div>`;
  }).join('');
}
function readForm(form) {
  const o = {};
  $$('[name]', form).forEach(el => {
    if (el.type === 'file') return;
    if (el.type === 'checkbox') o[el.name] = el.checked;
    else o[el.name] = el.type === 'datetime-local' && el.value ? new Date(el.value).toISOString() : el.value;
  });
  return o;
}
/* Shrinks a chosen photo in the browser before upload. */
function readImage(file, max = 900) {
  return new Promise((resolve, reject) => {
    if (!file) return resolve('');
    if (!/^image\/(png|jpeg|webp)$/.test(file.type) || file.size > 8e6) return reject(new Error('Choose a PNG, JPG or WEBP image under 8 MB.'));
    const img = new Image(), url = URL.createObjectURL(file);
    img.onload = () => {
      const k = Math.min(1, max / Math.max(img.width, img.height)), c = document.createElement('canvas');
      c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
      const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url); resolve(c.toDataURL('image/jpeg', .85));
    };
    img.onerror = () => reject(new Error('This image could not be read.'));
    img.src = url;
  });
}
function download(name, text, type = 'text/csv') {
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([type === 'text/csv' ? '\ufeff' + text : text], { type: type + ';charset=utf-8' }));
  a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
/* Cells that start with = + - @ are prefixed so that spreadsheet programs do not run them as formulas. */
function toCsv(rows, cols = Object.keys(rows[0] || {})) {
  const cell = v => { let s = String(v ?? ''); if (/^[=+\-@\t\r]/.test(s) && !/^-?\d+(\.\d+)?$/.test(s)) s = "'" + s; return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
  return [cols.join(','), ...rows.map(r => cols.map(c => cell(r[c])).join(','))].join('\r\n');
}
const table = (heads, rows) => rows.length ? `<div class="table"><table><thead><tr>${heads.map(h => `<th>${esc(h)}</th>`).join('')}</tr></thead><tbody>${rows.map(r => `<tr>${r.map(c => `<td>${c}</td>`).join('')}</tr>`).join('')}</tbody></table></div>` : '<p class="muted">Nothing here yet.</p>';
const statCard = (label, value) => `<div class="card stat"><b>${esc(value)}</b><span class="muted">${esc(label)}</span></div>`;
/* Small SVG bar chart of percentages. */
function barChart(points) {
  if (!points.length) return '';
  const w = 40 * points.length;
  return `<div class="table"><svg viewBox="0 0 ${w} 130" style="height:160px;min-width:${w}px" role="img" aria-label="Score history">${points.map((p, i) => {
    const h = Math.max(1, Math.min(100, +p.value || 0));
    return `<rect x="${i * 40 + 8}" y="${110 - h}" width="24" height="${h}" rx="4" fill="#02ccad"><title>${esc(p.label)}: ${esc(p.value)}%</title></rect><text x="${i * 40 + 20}" y="124" font-size="10" text-anchor="middle" fill="currentColor">${Math.round(p.value)}%</text>`;
  }).join('')}</svg></div>`;
}
const waLink = (number, text, cc = '91') => `https://wa.me/${number ? cc + String(number).replace(/\D/g, '').slice(-10) : ''}?text=${encodeURIComponent(text)}`;

function layout() {
  const head = $('#header'), foot = $('#footer'), s = session();
  if (head) {
    head.className = 'top no-print';
    head.innerHTML = `<div class="wrap bar"><a class="brand" href="index.html"><img src="assets/icon-192.png" alt="GD Tech Academy logo">GD TECH ACADEMY</a>
      <button class="btn ghost sm" id="themeBtn" aria-label="Switch light or dark mode">◐</button>
      <button class="btn ghost sm menu-btn" aria-label="Menu" aria-expanded="false">☰</button>
      <nav class="main">${[['index.html', 'Home'], ['about.html', 'About'], ['index.html#categories', 'Quiz Categories'], ['index.html#practice', 'Practice'], ['index.html#exams', 'Examination'],
        ...(s ? [['student-dashboard.html', 'Dashboard']] : [['login.html', 'Student Login'], ['register.html', 'Register']]), ['contact.html', 'Contact']]
        .map(([h, t]) => `<a href="${h}">${t}</a>`).join('')}</nav></div>`;
    $('.menu-btn', head).onclick = e => e.currentTarget.setAttribute('aria-expanded', $('nav.main', head).classList.toggle('open'));
    $('#themeBtn').onclick = () => { const t = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark'; document.documentElement.dataset.theme = t; store.set('gd_theme', t); };
  }
  if (foot) foot.innerHTML = `<div class="wrap"><strong>GD TECH ACADEMY</strong><br>Learn Today, Practice Better, Succeed Tomorrow.<div id="social"></div><small>© ${new Date().getFullYear()} GD TECH ACADEMY · <a href="admin.html">Admin</a></small></div>`;
}
function socialLinks(s) {
  const names = { website: 'Official Academy', portfolio: 'Founder Portfolio', hireMe: 'Hire Me', facebook: 'Facebook', instagram: 'Instagram', youtube: 'YouTube', telegram: 'Telegram', linkedin: 'LinkedIn' };
  const links = Object.keys(names).filter(k => /^https:\/\//.test(s[k] || '')).map(k => `<a href="${esc(s[k])}" target="_blank" rel="noopener">${names[k]}</a>`);
  if (s.contactEmail) links.push(`<a href="mailto:${esc(s.contactEmail)}">Email</a>`);
  if (s.contactWhatsapp) links.push(`<a href="${waLink(s.contactWhatsapp, 'Hello GD TECH ACADEMY', s.countryCode)}" target="_blank" rel="noopener">WhatsApp</a>`);
  if ($('#social')) $('#social').innerHTML = links.join('');
}
document.documentElement.dataset.theme = store.get('gd_theme') || (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
layout();
if ('serviceWorker' in navigator) navigator.serviceWorker.register('service-worker.js').catch(() => {});
