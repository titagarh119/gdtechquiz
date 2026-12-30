/* home.js - public pages: home, about, contact. */
const page = document.body.dataset.page;
function card(q) {
  const go = `${q.mode === 'exam' ? 'examination' : 'practice'}.html?quiz=${encodeURIComponent(q.id)}`;
  return `<article class="card"><h3>${esc(q.title)}</h3><span class="tag">${esc(q.category)}</span><span class="tag">${esc(q.difficulty)}</span><span class="tag">${q.questions} questions</span>${q.mode === 'exam' ? `<span class="tag warn">${q.durationMin} min timed</span>` : '<span class="tag ok">Free practice</span>'}
    <p class="muted">${esc(q.description)}</p><a class="btn sm" href="${go}">${q.mode === 'exam' ? 'Take examination' : 'Start practice'}</a></article>`;
}
const fill = (id, list, empty) => { const el = $(id); if (el) el.innerHTML = list.length ? list.map(card).join('') : `<p class="muted">${empty}</p>`; };
(async () => {
  let data;
  try { data = await api('public.home', {}, { quiet: true }); }
  catch (e) { $$('[data-live]').forEach(el => el.innerHTML = `<p class="muted">${esc(e.message)}</p>`); return; }
  const s = data.settings, q = data.quizzes;
  socialLinks(s);
  if ($('#aboutText')) $('#aboutText').textContent = s.aboutText;
  if ($('#contactList')) $('#contactList').innerHTML = [['Email', s.contactEmail], ['Phone', s.contactPhone], ['WhatsApp', s.contactWhatsapp], ['Address', s.address]].filter(x => x[1]).map(([k, v]) => `<p><strong>${k}:</strong> ${esc(v)}</p>`).join('');
  if ($('#founderPhoto') && s.founderImageId) api('public.asset', {}, { quiet: true }).then(r => { $('#founderPhoto').src = r.image; $('#founderPhoto').hidden = false; }).catch(() => {});
  if (page !== 'home') return;
  if (data.announcements.length) {
    $('#notices').hidden = false;
    $('#notices .wrap').innerHTML = data.announcements.slice(0, 6).map(a => `<div class="notice ${a.important ? 'important' : ''}"><span class="tag">${esc(a.type)}</span> ${esc(a.title)} <span class="muted">${esc(a.body)}</span></div>`).join('');
  }
  const cats = data.categories;
  $('#categoryList').innerHTML = cats.map(c => `<button class="card" data-cat="${esc(c.id)}" style="cursor:pointer;text-align:left;color:inherit;font:inherit"><h3>${esc(c.name)}</h3><span class="muted">${c.count} quiz paper(s)</span></button>`).join('');
  $('#categoryList').onclick = e => {
    const b = e.target.closest('[data-cat]'); if (!b) return;
    $('#catSection').hidden = false; fill('#catQuizzes', q.filter(x => x.categoryId === b.dataset.cat), 'No quizzes in this category yet.'); $('#catSection').scrollIntoView();
  };
  fill('#popular', [...q].filter(x => x.popularity).sort((a, b) => b.popularity - a.popularity).slice(0, 6), 'Popular papers appear after students start attempting them.');
  fill('#recent', [...q].sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 6), 'New quizzes will appear here.');
  fill('#free', q.filter(x => x.mode === 'practice').slice(0, 9), 'No practice tests published yet.');
  fill('#mock', q.filter(x => x.mode === 'exam').slice(0, 9), 'No mock examinations published yet.');
})();
