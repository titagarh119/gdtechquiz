/* admin.js - administrator dashboard. Every permission is checked again on the server. */
const view = $('#view');
let me = session('admin'), cache = {}, actions = {};
const LEVELS = ['Easy', 'Medium', 'Hard'], TYPES = [['MCQ', 'MCQ'], ['TF', 'True / False'], ['SHORT', 'Short answer'], ['LONG', 'Long answer']];
const btn = (act, label, id = '', cls = 'ghost') => `<button type="button" class="btn sm ${cls}" data-act="${act}" data-id="${esc(id)}">${esc(label)}</button>`;
const heading = (title, extra = '') => `<h1>${title}</h1><div class="actions">${extra}</div>`;

/* A dialog with a form. save(values, form) returns when the server accepted it. */
function formModal(title, fields, values, save, extra = '') {
  const d = modal(`<h2>${esc(title)}</h2><form><div class="cols">${fieldsHtml(fields, values)}</div>${extra}<div class="actions"><button class="btn">Save</button><button type="button" class="btn ghost" data-close>Cancel</button></div></form>`);
  $('form', d).onsubmit = e => { e.preventDefault(); run(async () => { await save(readForm(e.target), e.target); d.close(); toast('Saved'); show(); }); };
  return d;
}
const confirmCall = async (message, action, data) => { if (await ask(message)) { await api(action, data); toast('Done'); show(); } };
function filterBox(id, rows, render) {
  setTimeout(() => {
    const apply = () => { const f = readForm($('#' + id)); $('#' + id + 'Out').innerHTML = render(rows.filter(r => (!f.q || JSON.stringify(r).toLowerCase().includes(f.q.toLowerCase())) && (!f.status || r.status === f.status) && (!f.quiz || r.quizId === f.quiz) && (!f.date || (r.createdAt && new Date(r.createdAt).toLocaleDateString('en-CA') === f.date))), rows); };
    $('#' + id).oninput = apply; apply();
  });
}

const views = {
  async overview() {
    const o = await api('admin.overview');
    return heading('Dashboard Overview') + `<div class="stats">${[['Registered students', o.students], ['Active students', o.active], ['Quiz papers', o.quizzes], ['Questions', o.questions], ['Total attempts', o.attempts], ['Completed exams', o.exams], ['Average performance', o.average + '%'], ['Pending evaluation', o.pending]].map(x => statCard(...x)).join('')}</div>
      <h2>Recent registrations</h2>${table(['ID', 'Name', 'Place', 'Joined'], o.recentStudents.map(s => [esc(s.id), esc(s.name), esc(s.place), fmtDate(s.createdAt)]))}
      <h2>Recent examination results</h2>${table(['Student', 'Quiz', 'Score', ''], o.recentResults.map(r => [esc(r.name), esc(r.quizTitle), r.status === 'pending' ? 'Pending' : esc(r.percentage) + '%', `<a href="result.html?admin=1&id=${encodeURIComponent(r.id)}">Open</a>`]))}
      <h2>Performance of recent exams</h2><div class="card">${barChart(o.recentResults.filter(r => r.status === 'final').map(r => ({ label: r.name, value: r.percentage }))) || '<p class="muted">No data yet.</p>'}</div>`;
  },
  async students() {
    const rows = cache.students = await api('admin.students'), rec = me.role === 'super' ? await api('admin.recoveries') : [];
    filterBox('sf', rows, list => { cache.shown = list; return table(['ID', 'Name', 'Mobile', 'Place', 'Status', ''], list.map(s => [esc(s.id), esc(s.name) + `<div class="muted">@${esc(s.username)}</div>`, esc(s.mobile), esc(s.place), `<span class="tag ${s.status === 'Active' ? 'ok' : 'bad'}">${esc(s.status)}</span>`, btn('student', 'Open', s.id)])); });
    return heading('Student Management', btn('exportStudents', 'Export CSV')) + (rec.length ? `<div class="card"><h3>Password recovery requests</h3>${table(['Name', 'Username', 'Asked', ''], rec.map(r => [esc(r.name), esc(r.username), fmtDate(r.createdAt), btn('resetPw', 'Reset password', r.studentId)]))}</div>` : '')
      + `<form id="sf" class="cols">${fieldsHtml([['q', 'Search name, ID, mobile, place'], ['status', 'Status', 'select', [['', 'All'], 'Active', 'Inactive', 'Suspended', 'Blocked']]])}</form><div id="sfOut"></div>`;
  },
  async quizzes() {
    const d = cache.q = await api('admin.quizzes'), cat = Object.fromEntries(d.categories.map(c => [c.id, c.name]));
    return heading('Quiz Management', btn('quizEdit', '+ New quiz', '', 'teal')) + table(['Quiz', 'Mode', 'Status', 'Questions', 'Attempts', 'Actions'], d.quizzes.map(z => [
      `<strong>${esc(z.title)}</strong><div class="muted">${esc(cat[z.categoryId])} · ${esc(z.difficulty)} · ${esc(z.id)}</div>`, z.mode === 'exam' ? `Exam ${esc(z.durationMin)}m` : 'Practice',
      `<span class="tag ${z.status === 'published' ? 'ok' : 'warn'}">${esc(z.status)}</span>${z.publishAt && z.publishAt > new Date().toISOString() ? `<div class="muted">from ${fmtDate(z.publishAt)}</div>` : ''}`, z.questions, z.attempts,
      `<div class="actions">${btn('questions', 'Questions', z.id, '')}${btn('quizEdit', 'Edit', z.id)}${z.status === 'published' ? btn('unpublish', 'Unpublish', z.id) : btn('publish', 'Publish', z.id, 'teal')}${z.resultRelease === 'manual' ? (z.released ? btn('hideResults', 'Hide results', z.id) : btn('release', 'Release results', z.id)) : ''}${btn('invite', 'Invite', z.id)}${btn('duplicate', 'Duplicate', z.id)}${btn('quizDelete', 'Delete', z.id, 'red')}</div>`]));
  },
  async questions() {
    const d = cache.q = await api('admin.quizzes'), quiz = d.quizzes.find(z => z.id === cache.quizId);
    if (!quiz) { location.hash = 'quizzes'; return ''; }
    const list = cache.questions = await api('admin.questions', { quizId: quiz.id });
    return heading('Questions: ' + esc(quiz.title), `<a class="btn ghost sm" href="#quizzes">Back</a>${btn('qEdit', '+ Add question', '', 'teal')}${btn('expJson', 'Export JSON')}${btn('expCsv', 'Export CSV')}`)
      + '<p class="muted">Tick questions to export only those. Use ▲▼ to reorder.</p>'
      + table(['', '#', 'Question', 'Type', 'Marks', 'Actions'], list.map((q, i) => [`<input type="checkbox" class="pick" value="${esc(q.id)}" aria-label="Select">`, i + 1, esc(q.text) + (q.imageId ? ' <span class="tag">image</span>' : ''), esc(q.type), `${esc(q.marks)}${+q.negative ? ' / -' + esc(q.negative) : ''}`,
        `<div class="actions">${btn('up', '▲', i)}${btn('down', '▼', i)}${btn('qEdit', 'Edit', q.id)}${btn('qDelete', 'Delete', q.id, 'red')}</div>`]));
  },
  async categories() {
    const d = cache.q = await api('admin.quizzes');
    return heading('Quiz Categories', btn('catEdit', '+ New category', '', 'teal')) + table(['Order', 'Name', 'Description', ''], d.categories.sort((a, b) => a.order - b.order).map(c => [esc(c.order), esc(c.name), esc(c.description), btn('catEdit', 'Edit', c.id) + ' ' + btn('catDelete', 'Delete', c.id, 'red')]));
  },
  async import() {
    return heading('CSV / JSON Import', btn('tplCsv', 'Download CSV template') + btn('tplJson', 'Download JSON template'))
      + `<div class="card"><label>Choose a .csv or .json file (max 500 questions)</label><input type="file" id="file" accept=".csv,.json"><p class="muted">Nothing is saved until you check the preview and confirm. New quizzes are created as drafts in Practice mode; open each one to set mode and timing before publishing.</p></div><div id="preview"></div>`;
  },
  async results() {
    const rows = await api('admin.results'), quizzes = [...new Map(rows.map(r => [r.quizId, r.quizTitle]))];
    cache.results = rows;
    filterBox('rf', rows, list => { cache.shown = list; return table(['Result', 'Student', 'Quiz', 'Score', 'Date', ''], list.map(r => [esc(r.id), esc(r.studentName) + `<div class="muted">${esc(r.studentId)}</div>`, esc(r.quizTitle) + `<div class="muted">${esc(r.mode)}</div>`,
      r.status === 'pending' ? '<span class="tag warn">Needs marking</span>' : `${esc(r.percentage)}% ${esc(r.passStatus)}`, fmtDate(r.createdAt), `<a class="btn sm" href="result.html?admin=1&id=${encodeURIComponent(r.id)}">Check</a>`])); });
    return heading('Result Management', btn('exportResults', 'Export CSV')) + `<form id="rf" class="cols">${fieldsHtml([['q', 'Student ID or name'], ['quiz', 'Quiz', 'select', [['', 'All'], ...quizzes]], ['date', 'Date', 'date'], ['status', 'Status', 'select', [['', 'All'], ['pending', 'Needs marking'], ['final', 'Final']]]])}</form><div id="rfOut"></div>`;
  },
  async announcements() {
    const list = cache.ann = await api('admin.announcements');
    return heading('Announcements', btn('annEdit', '+ New announcement', '', 'teal')) + table(['Title', 'Type', 'Starts', 'Expires', ''], list.map(a => [esc(a.title) + (a.important ? ' <span class="tag bad">Important</span>' : ''), esc(a.type), fmtDate(a.startAt) || 'Now', fmtDate(a.expiresAt) || 'Never', btn('annEdit', 'Edit', a.id) + ' ' + btn('annDelete', 'Delete', a.id, 'red')]));
  },
  async whatsapp() {
    const [students, q, ann, results] = await Promise.all([api('admin.students'), api('admin.quizzes'), api('admin.announcements'), api('admin.results')]);
    Object.assign(cache, { students, q, ann, results });
    return heading('WhatsApp Communication') + `<p class="muted">Messages open one at a time in WhatsApp and you press Send. Automatic bulk sending needs an approved WhatsApp Business API provider.</p>
      <form id="wa" class="card"><div class="cols">${fieldsHtml([['kind', 'Message type', 'select', [['announcement', 'Announcement'], ['invite', 'Quiz invitation'], ['result', 'Latest result']]], ['ann', 'Announcement', 'select', ann.map(a => [a.id, a.title])], ['quiz', 'Quiz', 'select', q.quizzes.filter(z => z.status === 'published').map(z => [z.id, z.title])]])}</div>
      <label><input type="checkbox" id="all">Select all active students</label><div style="max-height:260px;overflow:auto">${students.filter(s => s.status === 'Active').map(s => `<label><input type="checkbox" class="pick" value="${esc(s.id)}">${esc(s.name)} <span class="muted">${esc(s.whatsapp)} · ${esc(s.place)}</span></label>`).join('')}</div>
      <div class="actions">${btn('waBuild', 'Prepare message links', '', 'teal')}${btn('contacts', 'Download contact list')}</div></form><div id="waOut"></div>`;
  },
  async settings() {
    const s = await api('admin.settings');
    const groups = {
      'Examination defaults': [['durationMin', 'Default duration (minutes)', 'number'], ['reminderMin', 'Reminder (minutes before end)', 'number'], ['negativeMarking', 'Negative marking', 'check'], ['randomQuestions', 'Random question order', 'check'], ['randomOptions', 'Random option order', 'check'], ['resultRelease', 'Result visibility', 'select', [['immediate', 'Immediately'], ['date', 'On a date'], ['manual', 'When admin releases']]], ['maxAttempts', 'Attempts allowed (0 = unlimited)', 'number'], ['passPercent', 'Pass percentage', 'number'], ['maxViolations', 'Maximum warnings', 'number'], ['autoSubmit', 'Auto submit after maximum warnings', 'check'], ['instructions', 'Examination instructions', 'textarea']],
      'Contact and social links': [['contactEmail', 'Email'], ['contactPhone', 'Phone'], ['contactWhatsapp', 'WhatsApp'], ['address', 'Address'], ['website', 'Academy website'], ['portfolio', 'Portfolio'], ['hireMe', 'Hire Me'], ['facebook', 'Facebook'], ['instagram', 'Instagram'], ['youtube', 'YouTube'], ['telegram', 'Telegram'], ['linkedin', 'LinkedIn'], ['aboutText', 'About the Academy', 'textarea']],
      'Messaging and recovery': [['countryCode', 'WhatsApp country code'], ['emailOtp', 'Email OTP password reset', 'check'], ['tplResult', 'Result template {name} {quiz} {marks} {percent}', 'textarea'], ['tplAnnouncement', 'Announcement template {name} {title} {body}', 'textarea'], ['tplInvite', 'Invitation template {name} {quiz} {link}', 'textarea']]
    };
    return heading('Settings') + `<form id="settingsForm">${Object.entries(groups).map(([g, f]) => `<div class="card" style="margin-bottom:12px"><h3>${g}</h3><div class="cols">${fieldsHtml(f, { ...s, negativeMarking: s.negativeMarking, emailOtp: s.emailOtp })}</div></div>`).join('')}<button class="btn">Save settings</button></form>
      <div class="card" style="margin-top:12px"><h3>Founder photograph</h3><input type="file" id="founder" accept="image/*"><div class="actions">${btn('founder', 'Upload photo')}</div></div>`;
  },
  async admins() {
    const list = await api('admin.admins');
    return heading('Administrators', btn('adminNew', '+ Add administrator', '', 'teal')) + '<p class="muted">Teachers manage quizzes, questions, results and announcements. Only Super Admins manage student accounts, settings and backups.</p>'
      + table(['Name', 'Username', 'Role', 'Status', ''], list.map(a => [esc(a.name), esc(a.username), esc(a.role), esc(a.status), a.id === me.id ? '' : btn(a.status === 'Active' ? 'adminBlock' : 'adminAllow', a.status === 'Active' ? 'Block' : 'Activate', a.id)]));
  },
  async backups() {
    const list = await api('admin.backups');
    return heading('Backup and Restore', btn('backup', 'Create backup now', '', 'teal') + btn('health', 'Run health check')) + '<p class="muted">Backups are private files in Drive. A restore makes a safety backup first and never changes admin accounts or logs.</p>'
      + '<div class="card"><label>Restore from a downloaded backup file</label><input type="file" id="bfile" accept=".json"><div class="actions">' + btn('bUpload', 'Restore from file', '', 'red') + '</div></div>'
      + table(['Backup', 'Created', 'Size', ''], list.map(b => [esc(b.name), fmtDate(b.createdAt), Math.ceil(b.size / 1024) + ' KB', btn('bDownload', 'Download', b.id) + ' ' + btn('bRestore', 'Restore', b.id, 'red')]));
  },
  async logs() { const l = await api('admin.logs'); return heading('Activity Log') + table(['When', 'Administrator', 'Action', 'Detail'], l.map(x => [fmtDate(x.createdAt), esc(x.adminName), esc(x.action), esc(x.detail)])); }
};

/* ---------- import helpers ---------- */
function parseCsv(text) {
  const rows = []; let row = [], cell = '', quoted = false;
  text = text.replace(/^\ufeff/, '');
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) { if (c === '"' && text[i + 1] === '"') { cell += '"'; i++; } else if (c === '"') quoted = false; else cell += c; }
    else if (c === '"' && !cell) quoted = true;
    else if (c === ',') { row.push(cell); cell = ''; }
    else if (c === '\n' || c === '\r') { if (c === '\r' && text[i + 1] === '\n') i++; row.push(cell); rows.push(row); row = []; cell = ''; }
    else cell += c;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  const [head, ...body] = rows.filter(r => r.some(x => x.trim()));
  if (!head) throw new Error('The file is empty.');
  const keys = head.map(h => h.trim().toLowerCase());
  const missing = ['quiz_title', 'category', 'difficulty', 'question_type', 'question', 'correct_answer', 'marks'].filter(k => !keys.includes(k));
  if (missing.length) throw new Error('Missing columns: ' + missing.join(', '));
  return body.map(r => Object.fromEntries(keys.map((k, i) => [k, r[i] ?? ''])));
}
const TEMPLATE = [
  { quiz_title: 'Computer Basics', category: 'Computer Fundamentals', difficulty: 'Easy', question_type: 'MCQ', question: 'What is CPU?', option_a: 'Central Processing Unit', option_b: 'Control Processing Unit', option_c: 'Computer Personal Unit', option_d: 'Central Program Unit', correct_answer: 'A', explanation: 'CPU stands for Central Processing Unit', marks: 1 },
  { quiz_title: 'Computer Basics', category: 'Computer Fundamentals', difficulty: 'Easy', question_type: 'TF', question: 'RAM is volatile memory.', correct_answer: 'TRUE', explanation: 'RAM loses data when power is off.', marks: 1 },
  { quiz_title: 'Computer Basics', category: 'Computer Fundamentals', difficulty: 'Medium', question_type: 'SHORT', question: 'Which key copies selected text together with Ctrl?', correct_answer: 'C|Ctrl+C', explanation: 'Ctrl+C copies.', marks: 2, match_mode: 'exact' },
  { quiz_title: 'Computer Basics', category: 'Computer Fundamentals', difficulty: 'Hard', question_type: 'LONG', question: 'Explain the difference between RAM and ROM.', correct_answer: '', explanation: 'Mention volatility and use.', marks: 5 }
];
const CSV_COLS = ['quiz_title', 'category', 'difficulty', 'question_type', 'question', 'option_a', 'option_b', 'option_c', 'option_d', 'correct_answer', 'explanation', 'marks', 'negative_marks', 'match_mode'];
async function preview(file) {
  if (file.size > 1e6) throw new Error('The file is larger than 1 MB.');
  const text = await file.text();
  let rows;
  if (file.name.toLowerCase().endsWith('.json')) { let j; try { j = JSON.parse(text); } catch { throw new Error('This is not valid JSON.'); } rows = Array.isArray(j) ? j : j.questions; if (!Array.isArray(rows)) throw new Error('JSON must be a list, or an object with a "questions" list.'); }
  else rows = parseCsv(text);
  const checked = await api('admin.importPreview', { rows }); cache.importRows = rows;
  const bad = checked.filter(c => c.errors.length).length, dup = checked.filter(c => c.duplicate).length;
  $('#preview').innerHTML = `<p><span class="tag ok">${checked.length - bad - dup} ready</span><span class="tag warn">${dup} duplicate</span><span class="tag bad">${bad} with errors</span></p>`
    + table(['Row', 'Quiz', 'Question', 'Check'], checked.map((c, i) => [c.line, esc(rows[i].quiz_title), esc(rows[i].question), c.errors.length ? `<span class="tag bad">${esc(c.errors.join(' '))}</span>` : c.duplicate ? '<span class="tag warn">Duplicate, will be skipped</span>' : `<span class="tag ok">OK</span>${c.newQuiz ? '<span class="tag">new quiz</span>' : ''}`]))
    + `<div class="actions">${checked.length - bad - dup ? btn('commit', bad ? 'Import valid rows only' : 'Confirm import', bad ? '1' : '', 'teal') : ''}</div>`;
}

/* ---------- actions ---------- */
const quizFields = d => [['title', 'Quiz title'], ['categoryId', 'Category', 'select', d.categories.map(c => [c.id, c.name])], ['difficulty', 'Difficulty', 'select', LEVELS], ['mode', 'Mode', 'select', [['practice', 'Practice'], ['exam', 'Timed examination']]], ['description', 'Description', 'textarea'], ['instructions', 'Instructions', 'textarea'],
  ['publishAt', 'Visible from (optional schedule)', 'datetime-local'], ['durationMin', 'Duration (minutes)', 'number'], ['reminderMin', 'Reminder (minutes before end)', 'number'], ['passPercent', 'Passing marks (%)', 'number'], ['totalMarks', 'Total marks (blank = sum of questions)', 'number'], ['questionCount', 'Questions per attempt (blank = all)', 'number'], ['maxAttempts', 'Attempts (0 = unlimited)', 'number'],
  ['resultRelease', 'Result release', 'select', [['immediate', 'Immediately'], ['date', 'On a date'], ['manual', 'Manual']]], ['releaseAt', 'Release date', 'datetime-local'], ['maxViolations', 'Maximum warnings', 'number'],
  ['negativeMarking', 'Negative marking', 'check'], ['randomQuestions', 'Random questions', 'check'], ['randomOptions', 'Random options', 'check'], ['lockNavigation', 'Forward-only navigation', 'check'], ['autoSubmit', 'Auto submit at maximum warnings', 'check'], ['showExplanations', 'Show answers and explanations after release', 'check']];
const questionFields = [['type', 'Type', 'select', TYPES], ['difficulty', 'Difficulty', 'select', LEVELS], ['categoryId', 'Category', 'select', []], ['text', 'Question', 'textarea'], ['optionA', 'Option A (MCQ)'], ['optionB', 'Option B'], ['optionC', 'Option C'], ['optionD', 'Option D'],
  ['correct', 'Correct answer: A-D, TRUE/FALSE, or accepted answers split by |'], ['matchMode', 'Short answer checking', 'select', [['exact', 'Exact match'], ['keyword', 'All keywords present'], ['manual', 'Manual']]], ['explanation', 'Explanation', 'textarea'], ['marks', 'Marks', 'number', 'step="0.25"'], ['negative', 'Negative marks', 'number', 'step="0.25"'], ['removeImage', 'Remove current image', 'check']];
const studentById = id => cache.students.find(s => s.id === id);

actions = {
  async student(id) {
    const d = await api('admin.student', { id }), s = d.student;
    const m = modal(`<h2>${esc(s.name)}</h2>${d.photo ? `<img src="${d.photo}" alt="" style="width:90px;border-radius:50%">` : ''}<p class="muted">${esc(s.id)} · @${esc(s.username)} · joined ${fmtDate(s.createdAt)}</p>
      <div class="stats">${statCard('Attempts', d.stats.attempts)}${statCard('Average', d.stats.average + '%')}${statCard('Best', d.stats.best + '%')}</div>
      ${table(['Quiz', 'Score', 'Date'], d.results.slice(0, 15).map(r => [esc(r.quizTitle), r.status === 'pending' ? 'Pending' : esc(r.percentage) + '%', fmtDate(r.createdAt)]))}
      ${me.role === 'super' ? `<form><div class="cols">${fieldsHtml([['name', 'Name'], ['mobile', 'Mobile'], ['whatsapp', 'WhatsApp'], ['place', 'Place'], ['email', 'Email'], ['status', 'Account status', 'select', ['Active', 'Inactive', 'Suspended', 'Blocked']]], s)}</div><div class="actions"><button class="btn">Save</button>${btn('resetPw', 'Reset password', s.id)}<button type="button" class="btn ghost" data-close>Close</button></div></form>` : '<button class="btn ghost" data-close>Close</button>'}`);
    $('form', m)?.addEventListener('submit', e => { e.preventDefault(); run(async () => { await api('admin.studentSave', { id, ...readForm(e.target) }); m.close(); toast('Saved'); show(); }); });
    m.addEventListener('click', e => { const b = e.target.closest('[data-act]'); if (b) run(() => actions[b.dataset.act](b.dataset.id)); });
  },
  async resetPw(id) {
    if (!await ask('Create a new temporary password for this student? Their old password will stop working.')) return;
    const r = await api('admin.resetPassword', { id }); $$('dialog').forEach(d => d.close()); const s = studentById(id) || {};
    modal(`<h2>Temporary password</h2><p>Shown only once. The student must change it after login.</p><p class="qtext">${esc(r.temporaryPassword)}</p><div class="actions"><a class="btn teal" target="_blank" rel="noopener" href="${waLink(s.whatsapp, `Hello ${s.name}, your temporary GD TECH ACADEMY password is ${r.temporaryPassword}. Change it after login.`)}">Send on WhatsApp</a><button class="btn ghost" data-close>Close</button></div>`).addEventListener('close', show);
  },
  exportStudents: () => download('students.csv', toCsv(cache.shown, ['id', 'name', 'username', 'mobile', 'whatsapp', 'place', 'email', 'status', 'createdAt'])),
  exportResults: () => download('results.csv', toCsv(cache.shown, ['id', 'attemptId', 'studentId', 'studentName', 'quizTitle', 'mode', 'total', 'correct', 'incorrect', 'unanswered', 'obtained', 'totalMarks', 'percentage', 'passStatus', 'status', 'timeTaken', 'createdAt'])),
  quizEdit(id) {
    const d = cache.q, s = d.defaults;
    const values = d.quizzes.find(z => z.id === id) || { difficulty: 'Medium', mode: 'practice', showExplanations: '1', durationMin: s.durationMin, reminderMin: s.reminderMin, passPercent: s.passPercent, maxAttempts: s.maxAttempts, resultRelease: s.resultRelease, maxViolations: s.maxViolations, negativeMarking: s.negativeMarking, randomQuestions: s.randomQuestions, randomOptions: s.randomOptions, autoSubmit: s.autoSubmit, instructions: s.instructions };
    formModal(id ? 'Edit quiz' : 'New quiz', quizFields(d), values, v => api('admin.quizSave', { ...v, id, released: ['1', true].includes(values.released) }));
  },
  questions(id) { cache.quizId = id; location.hash = 'questions'; },
  publish: id => api('admin.quizStatus', { id, status: 'published' }).then(() => { toast('Published'); show(); }),
  unpublish: id => confirmCall('Hide this quiz from students?', 'admin.quizStatus', { id, status: 'unpublished' }),
  release: id => confirmCall('Release results of this quiz to students?', 'admin.quizStatus', { id, released: true }),
  hideResults: id => confirmCall('Hide results of this quiz again?', 'admin.quizStatus', { id, released: false }),
  duplicate: id => confirmCall('Duplicate this quiz with all its questions?', 'admin.quizDuplicate', { id }),
  quizDelete: id => confirmCall('Delete this quiz and its questions permanently?', 'admin.quizDelete', { id }),
  invite(id) {
    const z = cache.q.quizzes.find(x => x.id === id), link = new URL(`${z.mode === 'exam' ? 'examination' : 'practice'}.html?quiz=${encodeURIComponent(id)}`, location.href).href;
    const text = cache.q.defaults.tplInvite.replace('{name}', 'student').replace('{quiz}', z.title).replace('{link}', link);
    modal(`<h2>Quiz invitation</h2><textarea readonly>${esc(text)}</textarea><div class="actions"><a class="btn teal" target="_blank" rel="noopener" href="${waLink('', text)}">Share on WhatsApp</a><button class="btn ghost" data-close>Close</button></div>`);
  },
  qEdit(id) {
    const q = cache.questions.find(x => x.id === id) || { type: 'MCQ', difficulty: 'Medium', marks: 1, negative: 0, categoryId: cache.q.quizzes.find(z => z.id === cache.quizId).categoryId };
    const fields = questionFields.map(f => f[0] === 'categoryId' ? [f[0], f[1], f[2], cache.q.categories.map(c => [c.id, c.name])] : f);
    formModal(id ? 'Edit question' : 'New question', fields, q, async (v, form) => api('admin.questionSave', { ...v, id, quizId: cache.quizId, image: await readImage($('#qImage', form).files[0]) }), '<label>Image (optional)</label><input type="file" id="qImage" accept="image/*">');
  },
  qDelete: id => confirmCall('Delete this question?', 'admin.questionDelete', { id }),
  up: i => move(+i, -1), down: i => move(+i, 1),
  async expJson() { const r = await exportRows(); download('quiz-export.json', JSON.stringify({ questions: r }, null, 2), 'application/json'); },
  async expCsv() { download('quiz-export.csv', toCsv(await exportRows(), CSV_COLS)); },
  catEdit(id) { const c = cache.q.categories.find(x => x.id === id) || {}; formModal('Category', [['name', 'Name'], ['description', 'Description'], ['order', 'Order', 'number']], c, v => api('admin.categorySave', { ...v, id })); },
  catDelete: id => confirmCall('Delete this category?', 'admin.categoryDelete', { id }),
  tplCsv: () => download('question-template.csv', toCsv(TEMPLATE, CSV_COLS)),
  tplJson: () => download('question-template.json', JSON.stringify({ questions: TEMPLATE }, null, 2), 'application/json'),
  async commit(skip) { if (!await ask('Import these questions into the live database?')) return; const r = await api('admin.importCommit', { rows: cache.importRows, skipInvalid: !!skip }); toast(`${r.imported} imported, ${r.skipped} skipped`); location.hash = 'quizzes'; },
  annEdit(id) { const a = cache.ann.find(x => x.id === id) || { type: 'General' }; formModal('Announcement', [['type', 'Type', 'select', ['General', 'Examination', 'New Quiz', 'Admission', 'Important']], ['title', 'Title'], ['body', 'Message', 'textarea'], ['startAt', 'Start', 'datetime-local'], ['expiresAt', 'Expiry', 'datetime-local'], ['important', 'Highlight as important', 'check']], a, v => api('admin.announcementSave', { ...v, id })); },
  annDelete: id => confirmCall('Delete this announcement?', 'admin.announcementDelete', { id }),
  waBuild() {
    const f = readForm($('#wa')), ids = $$('.pick:checked').map(x => x.value), t = cache.q.defaults;
    if (!ids.length) return toast('Select at least one student.', true);
    const fill = (tpl, v) => tpl.replace(/\{(\w+)\}/g, (m, k) => v[k] ?? m);
    const items = ids.map(id => {
      const s = studentById(id);
      if (f.kind === 'announcement') { const a = cache.ann.find(x => x.id === f.ann); return a && [s, fill(t.tplAnnouncement, { name: s.name, title: a.title, body: a.body })]; }
      if (f.kind === 'invite') { const z = cache.q.quizzes.find(x => x.id === f.quiz); return z && [s, fill(t.tplInvite, { name: s.name, quiz: z.title, link: new URL(`${z.mode === 'exam' ? 'examination' : 'practice'}.html?quiz=${z.id}`, location.href).href })]; }
      const r = cache.results.find(x => x.studentId === id && x.mode === 'exam' && x.status === 'final'); return r && [s, fill(t.tplResult, { name: s.name, quiz: r.quizTitle, marks: `${r.obtained}/${r.totalMarks}`, percent: r.percentage })];
    }).filter(Boolean);
    cache.wa = items; cache.waKind = f.kind;
    $('#waOut').innerHTML = table(['Student', 'Message', ''], items.map(([s, text], i) => [esc(s.name), esc(text), `<a class="btn sm teal" data-act="waSent" data-id="${i}" target="_blank" rel="noopener" href="${waLink(s.whatsapp, text, t.countryCode)}">Open WhatsApp</a>`])) || '';
  },
  async waSent(i) { const [s, message] = cache.wa[i]; await api('admin.notifyLog', { studentId: s.id, kind: cache.waKind, message: message.slice(0, 1400) }, { quiet: true }); },
  contacts() { const ids = $$('.pick:checked').map(x => x.value); download('contacts.csv', toCsv(cache.students.filter(s => ids.length ? ids.includes(s.id) : s.status === 'Active'), ['id', 'name', 'whatsapp', 'mobile', 'place'])); },
  async founder() { const file = $('#founder').files[0]; if (!file) return toast('Choose a photo first.', true); await api('admin.uploadFounder', { image: await readImage(file, 700) }); toast('Photo updated'); },
  adminNew() { formModal('New administrator', [['name', 'Name'], ['username', 'Username'], ['password', 'Password', 'password'], ['role', 'Role', 'select', [['teacher', 'Teacher'], ['super', 'Super Admin']]]], {}, v => api('admin.adminSave', v)); },
  adminBlock: id => confirmCall('Block this administrator?', 'admin.adminSave', { id, status: 'Blocked' }),
  adminAllow: id => confirmCall('Activate this administrator?', 'admin.adminSave', { id, status: 'Active' }),
  async backup() { const r = await api('admin.backupCreate'); toast('Created ' + r.name); show(); },
  async bDownload(id) { const r = await api('admin.backupDownload', { id }); download(r.name, r.content, 'application/json'); },
  bRestore(id) { formModal('Restore backup', [['confirm', 'Current data will be replaced. Type RESTORE']], {}, v => api('admin.backupRestore', { id, ...v })); },
  async bUpload() {
    const file = $('#bfile').files[0]; if (!file) return toast('Choose a backup file first.', true);
    const content = await file.text();
    formModal('Restore from file', [['confirm', 'Current data will be replaced. Type RESTORE']], {}, v => api('admin.backupRestore', { content, ...v }));
  },
  async health() { const h = await api('admin.health'); modal(`<h2>Health check</h2>${h.map(c => `<p><span class="tag ${c.ok ? 'ok' : 'bad'}">${c.ok ? 'OK' : 'FAIL'}</span> ${esc(c.name)} ${esc(c.error || '')}</p>`).join('')}<button class="btn" data-close>Close</button>`); }
};
async function move(i, step) {
  const ids = cache.questions.map(q => q.id), j = i + step;
  if (j < 0 || j >= ids.length) return;
  [ids[i], ids[j]] = [ids[j], ids[i]]; await api('admin.questionReorder', { quizId: cache.quizId, ids }); show();
}
async function exportRows() { return (await api('admin.export', { quizId: cache.quizId, ids: $$('.pick:checked').map(x => x.value) })).rows; }

/* ---------- shell ---------- */
const menu = { overview: 'Overview', students: 'Students', quizzes: 'Quizzes', categories: 'Categories', import: 'CSV / JSON Import', results: 'Results', announcements: 'Announcements', whatsapp: 'WhatsApp' };
const superMenu = { settings: 'Settings', admins: 'Administrators', backups: 'Backup & Restore', logs: 'Activity Log' };
async function show() {
  if (!me) return;
  const all = { ...menu, ...(me.role === 'super' ? superMenu : {}) };
  let tab = location.hash.slice(1); if (!(tab in all) && tab !== 'questions') tab = 'overview';
  $$('.side a').forEach(a => a.classList.toggle('on', a.hash === '#' + (tab === 'questions' ? 'quizzes' : tab)));
  await run(async () => { view.innerHTML = await views[tab](); });
}
view.addEventListener('click', e => { const b = e.target.closest('[data-act]'); if (b) run(async () => actions[b.dataset.act](b.dataset.id)); });
view.addEventListener('change', e => {
  if (e.target.id === 'file' && e.target.files[0]) run(() => preview(e.target.files[0]));
  if (e.target.id === 'all') $$('.pick').forEach(x => x.checked = e.target.checked);
});
view.addEventListener('submit', e => {
  e.preventDefault();
  if (e.target.id !== 'settingsForm') return;
  run(async () => { const v = readForm(e.target); Object.keys(v).forEach(k => { if (typeof v[k] === 'boolean') v[k] = v[k] ? '1' : '0'; }); await api('admin.settingsSave', v); toast('Settings saved'); });
});
async function signedOut() {
  $('#app').className = 'wrap';
  $('.side').hidden = true;
  const { needsAdmin } = await api('admin.setupStatus');
  view.innerHTML = `<form class="card narrow" id="adminForm"><h1>${needsAdmin ? 'Create the first administrator' : 'Admin Login'}</h1>
    ${fieldsHtml([...(needsAdmin ? [['code', 'One-time setup code (from the Apps Script log)'], ['name', 'Your name']] : []), ['username', 'Username'], ['password', 'Password', 'password']])}<div class="actions"><button class="btn">${needsAdmin ? 'Create account' : 'Log in'}</button></div></form>`;
  $('#adminForm').onsubmit = e => {
    e.preventDefault();
    run(async () => {
      if (needsAdmin) { await api('admin.createFirst', readForm(e.target)); toast('Administrator created. Please log in.'); return signedOut(); }
      const r = await api('admin.login', readForm(e.target)); setSession('admin', { token: r.token, ...r.user }); location.reload();
    });
  };
}
if (me) {
  $('.side').innerHTML = Object.entries({ ...menu, ...(me.role === 'super' ? superMenu : {}) }).map(([k, t]) => `<a href="#${k}">${t}</a>`).join('') + '<button id="logout">Logout</button>';
  $('#logout').onclick = async () => { if (!await ask('Log out of the admin panel?')) return; await run(() => api('auth.logout', {}, { kind: 'admin' })); setSession('admin', null); location.reload(); };
  addEventListener('hashchange', () => { $$('dialog').forEach(d => d.close()); show(); }); show();
} else run(signedOut);
