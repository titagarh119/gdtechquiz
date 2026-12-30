/* student.js - student dashboard. */
if (!session()) location.href = 'login.html';
let data;
const tabs = { home: 'Overview', profile: 'My Profile', practice: 'Practice Quiz', exams: 'Timed Examination', papers: 'Available Quiz Papers', results: 'My Results', history: 'Performance History', leaderboard: 'Leaderboard', announcements: 'Announcements', password: 'Change Password' };
const resultRows = list => table(['Quiz', 'Type', 'Date', 'Score', ''], list.map(r => [esc(r.quizTitle), r.mode === 'exam' ? 'Exam' : 'Practice', fmtDate(r.createdAt),
  !r.released ? '<span class="tag warn">Awaiting release</span>' : r.status === 'pending' ? '<span class="tag warn">Pending evaluation</span>' : `${esc(r.percentage)}% ${r.passStatus ? `<span class="tag ${r.passStatus === 'Pass' ? 'ok' : 'bad'}">${r.passStatus}</span>` : ''}`,
  `<a href="result.html?id=${encodeURIComponent(r.id)}">View</a>`]));
const notices = list => list.length ? list.map(a => `<div class="card notice ${a.important ? 'important' : ''}"><span class="tag">${esc(a.type)}</span> ${esc(a.title)}<div class="muted">${esc(a.body)}</div></div>`).join('') : '<p class="muted">No announcements.</p>';

const views = {
  async home() {
    const p = data.profile, s = data.stats;
    return `<h1>Welcome, ${esc(p.name)}</h1><p><span class="tag">${esc(p.id)}</span><span class="tag">${esc(p.mobile)}</span><span class="tag ok">${esc(p.status)}</span></p>
      <div class="stats">${statCard('Quizzes attempted', s.attempts)}${statCard('Exams completed', s.exams)}${statCard('Average score', s.average + '%')}${statCard('Best score', s.best + '%')}${statCard('Different quizzes', s.quizzes)}</div>
      <h2>Learning progress</h2><div class="card">${barChart(data.results.filter(r => r.released && r.status === 'final').slice(0, 15).reverse().map(r => ({ label: r.quizTitle, value: r.percentage }))) || '<p class="muted">Attempt a quiz to see your progress.</p>'}</div>
      <h2>Recent results</h2>${resultRows(data.results.slice(0, 5))}`;
  },
  async profile() {
    const p = data.profile, photo = data.hasPhoto ? (await api('student.photo')).image : '';
    return `<h1>My Profile</h1><form class="card" id="profileForm">${photo ? `<img src="${photo}" alt="Profile photo" style="width:96px;border-radius:50%">` : ''}
      <p class="muted">Student ID ${esc(p.id)} · Username ${esc(p.username)} · Mobile ${esc(p.mobile)} (ask the admin to change it)</p>
      <div class="cols">${fieldsHtml([['name', 'Full name'], ['whatsapp', 'WhatsApp number', 'tel'], ['place', 'Place / City / Village'], ['email', 'Email (optional)', 'email']], p)}<div><label>New photo</label><input type="file" id="photo" accept="image/png,image/jpeg,image/webp"></div></div>
      <div class="actions"><button class="btn">Save profile</button></div></form>`;
  },
  practice: () => papers('practice', 'Practice Quiz'), exams: () => papers('exam', 'Timed Examination'), papers: () => papers('', 'Available Quiz Papers'),
  async results() { return `<h1>My Results</h1>${resultRows(data.results)}`; },
  async history() {
    const by = {};
    data.results.filter(r => r.released && r.status === 'final').forEach(r => (by[r.quizTitle] ||= []).push(+r.percentage));
    return `<h1>Performance History</h1>${table(['Quiz', 'Attempts', 'Best', 'Latest', 'Average'], Object.entries(by).map(([t, v]) => [esc(t), v.length, Math.max(...v) + '%', v[0] + '%', Math.round(v.reduce((a, b) => a + b) / v.length) + '%']))}`;
  },
  async leaderboard() {
    const rows = await api('leaderboard');
    return `<h1>Leaderboard</h1><p class="muted">Average of each student's best score in every released examination.</p>${table(['Rank', 'Student', 'Exams', 'Average'], rows.map((r, i) => [i + 1, esc(r.name), r.exams, r.average + '%']))}`;
  },
  async announcements() { return `<h1>Announcements</h1>${notices(data.announcements)}`; },
  async password() {
    return `<h1>Change Password</h1><form class="card" id="passwordForm">${session().mustChange ? '<p class="tag warn">Please replace your temporary password.</p>' : ''}${fieldsHtml([['current', 'Current password', 'password'], ['password', 'New password', 'password'], ['confirm', 'Confirm new password', 'password']])}<div class="actions"><button class="btn">Change password</button></div></form>`;
  }
};
async function papers(mode, title) {
  const list = (await api('quiz.available')).filter(q => !mode || q.mode === mode);
  return `<h1>${title}</h1><div class="grid">${list.map(q => {
    const done = q.mode === 'exam' && q.maxAttempts && q.used >= q.maxAttempts;
    return `<div class="card"><h3>${esc(q.title)}</h3><span class="tag">${esc(q.category)}</span><span class="tag">${esc(q.difficulty)}</span><span class="tag">${q.questions} Q</span>${q.mode === 'exam' ? `<span class="tag warn">${q.durationMin} min</span>` : ''}<p class="muted">${esc(q.description)}</p>
    <a class="btn sm" href="${q.mode === 'exam' ? 'examination' : 'practice'}.html?quiz=${encodeURIComponent(q.id)}">${q.mode === 'exam' ? (done ? 'View / resume' : 'Open exam') : 'Practise'}</a></div>`;
  }).join('') || '<p class="muted">Nothing published yet.</p>'}</div>`;
}
async function show() {
  const tab = session()?.mustChange ? 'password' : location.hash.slice(1) in tabs ? location.hash.slice(1) : 'home';
  $$('.side a').forEach(a => a.classList.toggle('on', a.hash === '#' + tab));
  await run(async () => { $('#view').innerHTML = await views[tab](); });
}
$('#view').addEventListener('submit', e => {
  e.preventDefault();
  run(async () => {
    if (e.target.id === 'profileForm') {
      const d = readForm(e.target); d.photo = await readImage($('#photo').files[0], 400);
      await api('student.updateProfile', d); data = await api('student.dashboard'); toast('Profile saved'); show();
    } else {
      const r = await api('auth.changePassword', readForm(e.target));
      setSession('student', { ...session(), token: r.token, mustChange: false }); e.target.reset(); toast('Password changed'); show();
    }
  });
});
$('.side').innerHTML = Object.entries(tabs).map(([k, t]) => `<a href="#${k}">${t}</a>`).join('') + '<button id="logout">Logout</button>';
$('#logout').onclick = async () => { if (!await ask('Log out now?')) return; await run(() => api('auth.logout')); setSession('student', null); location.href = 'index.html'; };
addEventListener('hashchange', show);
run(async () => { data = await api('student.dashboard'); await show(); });
