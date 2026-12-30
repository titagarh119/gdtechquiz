/* practice.js - no timer, instant feedback, retry and restart. */
const quizId = new URLSearchParams(location.search).get('quiz');
if (!session()) location.href = 'login.html?next=' + encodeURIComponent('practice.html' + location.search);
let paper, i = 0, checked = {}, picked = {};
const view = $('#view');
async function start(retryOf) {
  await run(async () => {
    if (!quizId) { location.href = 'student-dashboard.html#practice'; return; }
    paper = await api('practice.start', { quizId, retryOf }); i = 0; checked = {}; picked = {}; render();
  });
}
function render() {
  const q = paper.questions[i], c = checked[q.id], value = c ? c.response : picked[q.id] || '';
  const answer = q.options
    ? q.options.map(o => `<label class="option ${c ? (o.key === c.correct ? 'right' : o.key === value ? 'wrong' : '') : o.key === value ? 'sel' : ''}"><input type="radio" name="a" value="${o.key}" ${o.key === value ? 'checked' : ''} ${c ? 'disabled' : ''}>${esc(o.text)}</label>`).join('')
    : `<textarea id="text" ${c ? 'disabled' : ''} maxlength="${q.type === 'LONG' ? 5000 : 500}" placeholder="Type your answer">${esc(value)}</textarea>`;
  view.innerHTML = `<h1>${esc(paper.title)}</h1><p class="muted">Question ${i + 1} of ${paper.questions.length} · ${esc(q.difficulty)}</p><div class="card">
    <p class="qtext">${esc(q.text)}</p>${q.hasImage ? '<img id="qimg" alt="Question image">' : ''}${answer}
    ${c ? `<p><span class="tag ${c.status === 'correct' ? 'ok' : c.status === 'incorrect' ? 'bad' : 'warn'}">${c.status === 'self' ? 'Compare your answer yourself' : c.status === 'correct' ? 'Correct' : 'Incorrect'}</span></p>
      ${c.correct && !q.options ? `<p><strong>Accepted answer:</strong> ${esc(c.correct.split('|').join(' / '))}</p>` : ''}${c.explanation ? `<p><strong>Explanation:</strong> ${esc(c.explanation)}</p>` : ''}` : '<div class="actions"><button class="btn teal" data-do="check">Check answer</button></div>'}</div>
    <div class="actions"><button class="btn ghost" data-do="prev" ${i ? '' : 'disabled'}>Previous</button><button class="btn" data-do="next" ${i < paper.questions.length - 1 ? '' : 'disabled'}>Next</button>
    <button class="btn ghost" data-do="restart">Restart</button><button class="btn teal" data-do="finish">Finish and see score</button></div>`;
  if (q.hasImage) api('question.image', { id: q.id }, { quiet: true }).then(r => { if ($('#qimg')) $('#qimg').src = r.image; }).catch(() => {});
}
view.addEventListener('input', e => { const q = paper.questions[i]; picked[q.id] = e.target.value; if (e.target.name === 'a') $$('.option', view).forEach(l => l.classList.toggle('sel', l.contains(e.target))); });
view.addEventListener('click', e => {
  const act = e.target.closest('[data-do]')?.dataset.do; if (!act) return;
  run(async () => {
    const q = paper.questions[i];
    if (act === 'prev') { i--; render(); }
    if (act === 'next') { i++; render(); }
    if (act === 'restart' && await ask('Start this practice again from the beginning?')) start();
    if (act === 'check') { checked[q.id] = await api('practice.check', { attemptId: paper.attemptId, questionId: q.id, response: picked[q.id] || '' }); render(); }
    if (act === 'finish' && await ask('Finish this practice? Unchecked questions count as unanswered.')) {
      const r = await api('practice.finish', { attemptId: paper.attemptId }); const id = paper.attemptId;
      const score = await api('result.get', { id: r.resultId });
      view.innerHTML = `<h1>Practice score: ${esc(score.result.percentage)}%</h1><div class="stats">${statCard('Correct', score.result.correct)}${statCard('Incorrect', score.result.incorrect)}${statCard('Unanswered', score.result.unanswered)}</div>
        <div class="actions">${+score.result.incorrect + +score.result.unanswered ? '<button class="btn" id="retry">Retry incorrect questions</button>' : ''}<button class="btn ghost" id="again">Restart quiz</button><a class="btn teal" href="result.html?id=${encodeURIComponent(r.resultId)}">Full result</a></div>`;
      $('#retry')?.addEventListener('click', () => start(id)); $('#again').onclick = () => start();
    }
  });
});
if (session()) start();
