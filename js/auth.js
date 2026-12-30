/* auth.js - login, register, forgot password. */
const next = () => { const n = new URLSearchParams(location.search).get('next'); return /^(practice|examination)\.html\?quiz=[\w%-]+$/.test(n || '') ? n : 'student-dashboard.html'; };
$('#loginForm')?.addEventListener('submit', e => {
  e.preventDefault();
  run(async () => {
    const r = await api('auth.login', readForm(e.target)); setSession('student', { token: r.token, ...r.user });
    location.href = r.user.mustChange ? 'student-dashboard.html#password' : next();
  });
});
$('#registerForm')?.addEventListener('submit', e => {
  e.preventDefault();
  run(async () => {
    const d = readForm(e.target);
    if (d.password !== d.confirm) throw new Error('Passwords do not match.');
    d.photo = await readImage($('#photo').files[0], 400);
    const r = await api('auth.register', d);
    e.target.innerHTML = `<h2>Registration successful</h2><p>Your Student ID is <strong>${esc(r.id)}</strong>.</p><a class="btn" href="login.html${location.search}">Log in</a>`;
  });
});
$('#forgotBtn')?.addEventListener('click', () => {
  const d = modal(`<h2>Forgot password</h2><form id="f1">${fieldsHtml([['username', 'Username']])}<div class="actions"><button class="btn">Continue</button><button type="button" class="btn ghost" data-close>Close</button></div></form><div id="step2"></div>`);
  $('#f1', d).onsubmit = e => {
    e.preventDefault();
    run(async () => {
      const username = readForm(e.target).username, r = await api('auth.forgot', { username });
      $('#step2', d).innerHTML = `<p>${esc(r.message)}</p>` + (r.otp ? `<form id="f2">${fieldsHtml([['otp', 'Code from email'], ['password', 'New password (8+ characters, letter and number)', 'password']])}<div class="actions"><button class="btn">Reset password</button></div></form>` : '');
      $('#f2', d)?.addEventListener('submit', ev => { ev.preventDefault(); run(async () => { const x = await api('auth.reset', { username, ...readForm(ev.target) }); toast(x.message); d.close(); }); });
    });
  };
});
