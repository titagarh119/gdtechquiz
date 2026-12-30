/* result.js - printable result report and certificate. Admin view adds manual marking. */
const params = new URLSearchParams(location.search), asAdmin = params.has('admin'), view = $('#view');
if (asAdmin) document.body.dataset.page = 'admin';
if (!session(asAdmin ? 'admin' : 'student')) location.href = asAdmin ? 'admin.html' : 'login.html';
const opts = { kind: asAdmin ? 'admin' : 'student' };
async function load() {
  const d = await api('result.get', { id: params.get('id') }, opts), r = d.result;
  const rows = [['Student Name', d.student.name], ['Student ID', d.student.id], ['Quiz Title', r.quizTitle], ['Examination ID', r.attemptId], ['Date and Time', fmtDate(r.createdAt)], ['Time Taken', fmtSecs(+r.timeTaken || 0)]];
  const scored = r.released !== false || asAdmin;
  if (scored) rows.push(['Total Questions', r.total], ['Attempted', r.attempted], ['Correct', r.correct], ['Incorrect', r.incorrect], ['Unanswered', r.unanswered], ['Awaiting manual marking', r.pending], ['Total Marks', r.totalMarks], ['Marks Obtained', r.obtained], ['Percentage', r.percentage + '%']);
  if (r.passStatus) rows.push(['Result', r.passStatus]);
  const share = waLink('', `My result in "${r.quizTitle}" at GD TECH ACADEMY: ${r.obtained}/${r.totalMarks} (${r.percentage}%)`);
  view.innerHTML = `<h1>Result ${esc(params.get('id'))}</h1>
    ${!scored ? '<div class="card"><p class="tag warn">Submitted. The academy has not released this result yet.</p></div>' : ''}${r.status === 'pending' ? '<p class="tag warn">Provisional: written answers are pending evaluation.</p>' : ''}
    <div class="card">${table(['Detail', 'Value'], rows.map(([a, b]) => [a, esc(b)]))}</div>
    <div class="actions no-print"><button class="btn" id="print">Print / Save PDF</button>${scored && !asAdmin ? `<a class="btn teal" href="${share}" target="_blank" rel="noopener">Share on WhatsApp</a>` : ''}
      ${r.passStatus === 'Pass' && r.mode === 'exam' && !asAdmin ? '<button class="btn ghost" id="cert">Print certificate</button>' : ''}
      ${asAdmin ? `<a class="btn teal" target="_blank" rel="noopener" href="${waLink(d.student.whatsapp, `Hello ${d.student.name}, your result for ${r.quizTitle}: ${r.obtained}/${r.totalMarks} (${r.percentage}%). - GD TECH ACADEMY`)}">Send on WhatsApp</a><button class="btn ghost" id="save">Save PDF to Drive</button>` : ''}
      <a class="btn ghost" href="${asAdmin ? 'admin.html#results' : 'student-dashboard.html#results'}">Back</a></div>
    ${asAdmin && d.violations?.length ? `<div class="card"><h3>Warnings recorded: ${d.violations.length}</h3><p class="muted">${d.violations.map(v => esc(v.type + ' at ' + fmtDate(v.at))).join('<br>')}</p></div>` : ''}
    <form id="marks">${d.review.map((a, i) => `<div class="card" style="margin-top:12px"><p class="qtext">${i + 1}. ${esc(a.question)}</p><p><strong>Answer:</strong> ${esc(a.response || '(not answered)')}</p>${a.correct ? `<p><strong>Correct:</strong> ${esc(a.correct.split('|').join(' / '))}</p>` : ''}
      ${a.explanation ? `<p class="muted">${esc(a.explanation)}</p>` : ''}<span class="tag ${a.status === 'correct' ? 'ok' : a.status === 'incorrect' ? 'bad' : 'warn'}">${esc(a.status)}</span><span class="tag">${a.status === 'self' ? 'Not scored' : `${a.marks} / ${a.maxMarks}`}</span>
      ${asAdmin ? `<div class="cols" data-answer="${esc(a.answerId)}">${fieldsHtml([['marks', 'Marks', 'number', 'step="0.25"'], ['feedback', 'Teacher feedback']], { marks: a.status === 'pending' ? '' : a.marks, feedback: a.feedback })}</div>` : a.feedback ? `<p><strong>Teacher feedback:</strong> ${esc(a.feedback)}</p>` : ''}</div>`).join('')}
      ${asAdmin ? '<div class="actions"><button class="btn">Save marks and feedback</button></div>' : ''}</form>
    <div class="cert" hidden><img src="assets/logo.png" alt="GD Tech Academy"><h1>Certificate of Achievement</h1><p>This certifies that</p><h2>${esc(d.student.name)}</h2><p>(${esc(d.student.id)}) passed <strong>${esc(r.quizTitle)}</strong> with ${esc(r.percentage)}%.</p><p>${fmtDate(r.createdAt)} · Result ID ${esc(params.get('id'))}</p><p style="margin-top:40px">______________________<br>Md. Sabbir, Founder and Instructor</p></div>`;
  $('#print').onclick = () => print();
  $('#cert')?.addEventListener('click', () => { document.body.classList.add('print-cert'); $('.cert').hidden = false; print(); });
  $('#save')?.addEventListener('click', () => run(async () => { const x = await api('admin.saveReport', { id: params.get('id') }, opts); modal(`<p>Saved in Drive &gt; Student Reports.</p><div class="actions"><a class="btn" href="${esc(x.url)}" target="_blank" rel="noopener">Open PDF</a><button class="btn ghost" data-close>Close</button></div>`); }));
}
addEventListener('afterprint', () => { document.body.classList.remove('print-cert'); if ($('.cert')) $('.cert').hidden = true; });
$('#view').addEventListener('submit', e => {
  e.preventDefault();
  run(async () => {
    const items = $$('[data-answer]', e.target).map(el => ({ answerId: el.dataset.answer, ...readForm(el) }));
    await api('admin.evaluate', { resultId: params.get('id'), items }, opts); toast('Saved'); await load();
  });
});
run(load);
