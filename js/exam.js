/* exam.js - timed examination. The server owns the deadline; this only displays it. */
const quizId = new URLSearchParams(location.search).get('quiz');
if (!session()) location.href = 'login.html?next=' + encodeURIComponent('examination.html' + location.search);
const view = $('#view');
let X = null; /* running exam */
const key = () => 'gd_exam_' + X.attemptId;

async function intro() {
  if (!quizId) { location.href = 'student-dashboard.html#exams'; return; }
  const info = await api('exam.info', { quizId }), q = info.quiz;
  const blocked = !info.resume && q.maxAttempts && info.used >= q.maxAttempts;
  view.innerHTML = `<h1>${esc(q.title)}</h1><div class="card"><p><span class="tag">${q.questions} questions</span><span class="tag warn">${q.durationMin} minutes</span>${info.negativeMarking ? '<span class="tag bad">Negative marking</span>' : ''}${info.lockNavigation ? '<span class="tag warn">Forward only</span>' : ''}<span class="tag">Attempts: ${info.used} / ${q.maxAttempts || 'unlimited'}</span></p>
    <p style="white-space:pre-wrap">${esc(info.instructions)}</p><ul><li>The timer keeps running on the server even if you close this page.</li><li>Leaving the screen is recorded${info.autoSubmit && info.maxViolations ? `. After ${info.maxViolations} warnings the exam is submitted automatically` : ''}.</li><li>Keep your internet connection on. Answers cannot be submitted offline.</li></ul>
    <div class="actions"><button class="btn teal" id="go" ${blocked ? 'disabled' : ''}>${info.resume ? 'Resume examination' : blocked ? 'No attempts left' : 'Start examination'}</button><a class="btn ghost" href="student-dashboard.html#exams">Back</a></div></div>`;
  $('#go').onclick = () => {
    document.documentElement.requestFullscreen?.().catch(() => {});
    run(async () => begin(await api('exam.start', { quizId })));
  };
}
function begin(p) {
  X = { ...p, i: p.position || 0, left: (Date.parse(p.deadline) - Date.parse(p.serverNow)) / 1000, t0: performance.now(), dirty: false, warned: {}, done: false, lastViolation: 0 };
  const local = store.get(key()) || {};
  X.answers = { ...p.answers, ...(local.answers || {}) }; X.review = local.review || {}; X.dirty = !!local.answers;
  $('#header').hidden = $('#footer').hidden = true;
  view.innerHTML = `<div class="examhead"><div class="wrap"><strong>${esc(X.title)}</strong><span id="counts"></span><span class="timer" id="timer" role="timer"></span></div></div>
    <div class="wrap"><p id="net" class="tag bad" hidden>You are offline. Reconnect before the time ends, or only your last saved answers will count.</p><div id="qbox"></div>
    <div class="card"><div class="palette" id="palette"></div><div class="actions"><button class="btn red" data-do="submit">Submit Examination</button></div></div></div>`;
  render(); tick(); X.clock = setInterval(tick, 500); X.saver = setInterval(save, 45000 + Math.random() * 15000);
}
function remaining() { return Math.max(0, X.left - (performance.now() - X.t0) / 1000); }
function tick() {
  const s = Math.ceil(remaining()), el = $('#timer');
  el.textContent = `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
  el.className = 'timer ' + (s <= 60 ? 'critical' : s <= 300 ? 'low' : '');
  const warn = (at, msg) => { if (s <= at && s > at - 5 && !X.warned[at]) { X.warned[at] = 1; toast(msg, true); navigator.vibrate?.(200); } };
  if (X.reminderMin > 5) warn(X.reminderMin * 60, `${X.reminderMin} minutes remaining.`);
  warn(300, '5 minutes remaining.'); warn(60, '1 minute remaining.'); warn(10, 'Final countdown: 10 seconds.');
  if (s <= 0) submit(true);
}
function render() {
  const q = X.questions[X.i], v = X.answers[q.id] || '';
  $('#qbox').innerHTML = `<div class="card" style="margin:14px 0"><p class="muted">Question ${X.i + 1} of ${X.questions.length} · ${q.marks} mark(s)</p><p class="qtext">${esc(q.text)}</p>${q.hasImage ? '<img id="qimg" alt="Question image">' : ''}
    ${q.options ? q.options.map(o => `<label class="option ${v === o.key ? 'sel' : ''}"><input type="radio" name="a" value="${o.key}" ${v === o.key ? 'checked' : ''}>${esc(o.text)}</label>`).join('') : `<textarea id="text" maxlength="${q.type === 'LONG' ? 5000 : 500}" placeholder="Type your answer">${esc(v)}</textarea>`}
    <div class="actions"><button class="btn ghost" data-do="prev" ${X.i && !X.lockNavigation ? '' : 'disabled'}>Previous</button><button class="btn" data-do="next" ${X.i < X.questions.length - 1 ? '' : 'disabled'}>Next</button>
    <button class="btn ghost" data-do="review">${X.review[q.id] ? 'Unmark review' : 'Mark for Review'}</button><button class="btn ghost" data-do="clear">Clear Answer</button></div></div>`;
  if (q.hasImage) api('question.image', { id: q.id }, { quiet: true }).then(r => { if ($('#qimg')) $('#qimg').src = r.image; }).catch(() => {});
  summary();
}
function summary() {
  const done = X.questions.filter(q => X.answers[q.id]).length;
  $('#counts').textContent = `Attempted ${done} · Unattempted ${X.questions.length - done}`;
  $('#palette').innerHTML = X.questions.map((q, n) => `<button data-n="${n}" class="${X.answers[q.id] ? 'done' : ''} ${X.review[q.id] ? 'review' : ''} ${n === X.i ? 'cur' : ''}" ${X.lockNavigation && n < X.i ? 'disabled' : ''} aria-label="Question ${n + 1}">${n + 1}</button>`).join('');
}
function keep() { X.dirty = true; store.set(key(), { answers: X.answers, review: X.review }); summary(); }
const full = () => Object.fromEntries(X.questions.map(q => [q.id, X.answers[q.id] || '']));
async function save() {
  if (X.done || !X.dirty || !navigator.onLine) return;
  X.dirty = false;
  try { const r = await api('exam.save', { attemptId: X.attemptId, answers: full(), position: X.i }, { quiet: true }); if (r.closed) submit(true); }
  catch { X.dirty = true; }
}
function stop() { X.done = true; clearInterval(X.clock); clearInterval(X.saver); store.set(key(), null); if (document.fullscreenElement) document.exitFullscreen().catch(() => {}); }
const toResult = id => location.replace('result.html?id=' + encodeURIComponent(id));
async function submit(auto) {
  if (X.done || X.sending) return;
  X.sending = true;
  if (auto) $$('dialog').forEach(d => d.close());
  try {
    const r = await api('exam.submit', { attemptId: X.attemptId, answers: full(), position: X.i });
    stop(); toResult(r.resultId);
  } catch (e) {
    X.sending = false; toast(e.message + ' Trying again…', true);
    if (auto) setTimeout(() => submit(true), 5000);
  }
}
async function violation(type) {
  if (!X || X.done || X.sending || Date.now() - X.lastViolation < 3000) return;
  X.lastViolation = Date.now();
  try {
    const r = await api('exam.violation', { attemptId: X.attemptId, type, answers: full(), position: X.i }, { quiet: true });
    if (r.closed) { stop(); if (r.resultId) toResult(r.resultId); else submit(true); return; }
    toast(`Warning ${r.count}${r.max ? ' of ' + r.max : ''}: leaving the exam screen was recorded.`, true);
  } catch { toast('Leaving the exam screen is not allowed.', true); }
}
view.addEventListener('input', e => {
  if (!X || !e.target.matches('[name=a],#text')) return;
  X.answers[X.questions[X.i].id] = e.target.value;
  if (e.target.name === 'a') $$('.option', view).forEach(l => l.classList.toggle('sel', l.contains(e.target)));
  keep();
});
view.addEventListener('click', e => {
  if (!X) return;
  const n = e.target.closest('[data-n]'), act = e.target.closest('[data-do]')?.dataset.do, q = X.questions[X.i];
  if (n) { X.i = +n.dataset.n; render(); if (X.lockNavigation) save(); }
  if (act === 'prev') { X.i--; render(); }
  if (act === 'next') { X.i++; render(); if (X.lockNavigation) save(); }
  if (act === 'review') { X.review[q.id] = !X.review[q.id]; keep(); render(); }
  if (act === 'clear') { delete X.answers[q.id]; keep(); render(); }
  if (act === 'submit') {
    const left = X.questions.filter(x => !X.answers[x.id]).length, marked = Object.values(X.review).filter(Boolean).length;
    ask(`Submit the examination? ${left} unanswered, ${marked} marked for review. You cannot change answers afterwards.`, 'Submit').then(ok => ok && submit(false));
  }
});
document.addEventListener('visibilitychange', () => document.hidden && violation('tab-hidden'));
addEventListener('blur', () => violation('window-blur'));
document.addEventListener('fullscreenchange', () => !document.fullscreenElement && violation('fullscreen-exit'));
addEventListener('online', () => { if (X) { $('#net').hidden = true; save(); } });
addEventListener('offline', () => { if (X) $('#net').hidden = false; });
addEventListener('beforeunload', e => { if (X && !X.done) e.preventDefault(); });
if (session()) run(intro);
