'use strict';
const $ = s => document.querySelector(s);
const app = $('#app');
const esc = v => String(v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const LEVELS = ['facile', 'moyen', 'difficile'];
const RATINGS = ['À revoir', 'Difficile', 'Bien', 'Facile'];
const MODES = { classique: 'Classique (cartes dues)', rapide: 'Révision rapide (difficiles ou oubliées)', aleatoire: 'Aléatoire', examen: 'Examen', maitrise: 'Maîtrise' };
let db, data, session = null, filter = { text: '', chapter: '', level: '' };

// ---------- Stockage IndexedDB ----------
const request = r => new Promise((ok, ko) => { r.onsuccess = () => ok(r.result); r.onerror = () => ko(r.error); });
async function openDb() {
  const r = indexedDB.open('geocartes', 1);
  r.onupgradeneeded = () => r.result.createObjectStore('kv');
  db = await request(r);
  data = (await request(db.transaction('kv').objectStore('kv').get('data'))) || L.emptyData();
}
function save() {
  return new Promise((ok, ko) => {
    const t = db.transaction('kv', 'readwrite');
    t.objectStore('kv').put(data, 'data');
    t.oncomplete = ok;
    t.onerror = t.onabort = () => { toast('Échec de l’enregistrement : ' + (t.error ? t.error.message : 'stockage indisponible')); ko(t.error); };
  });
}
function toast(m) { const t = $('#toast'); t.textContent = m; t.style.display = 'block'; clearTimeout(toast.t); toast.t = setTimeout(() => t.style.display = 'none', 3500); }

const chapter = id => data.chapters.find(c => c.id === id);
const subject = id => data.subjects.find(s => s.id === id);
const chapterLabel = id => { const c = chapter(id); return subject(c.subjectId).name + ' › ' + c.name; };
const date = t => new Date(t).toLocaleDateString('fr-FR');
const nextText = c => !c.srs.last ? 'nouvelle carte' : c.srs.due <= Date.now() ? 'à revoir maintenant' : c.srs.rating === 0 ? 'dans 10 minutes' : date(c.srs.due);
const options = (list, sel) => list.map(([v, t]) => `<option value="${esc(v)}" ${v === sel ? 'selected' : ''}>${esc(t)}</option>`).join('');
const chapterOptions = sel => options(data.chapters.map(c => [c.id, chapterLabel(c.id)]), sel);
const btn = (act, text, id = '', cls = '') => `<button type="button" class="${cls}" data-act="${act}" data-id="${esc(id)}">${text}</button>`;
const bar = (label, cards) => { const m = cards.filter(L.isMastered).length; return `<p>${esc(label)} <span class="mut">${m}/${cards.length} maîtrisées</span><progress max="${cards.length || 1}" value="${m}"></progress></p>`; };
const cardsOfSubject = id => data.cards.filter(c => chapter(c.chapterId).subjectId === id);

// ---------- Écrans ----------
const views = {
  accueil() {
    const due = data.cards.filter(c => L.isDue(c, Date.now())).length;
    const rate = L.successRate(data.reviews);
    const tile = (n, t) => `<div class="box"><div class="big">${n}</div><div class="mut">${t}</div></div>`;
    return `<h2>Tableau de bord</h2><div class="grid">${tile(data.cards.length, 'flashcards')}${tile(due, 'à réviser aujourd’hui')}${tile(data.cards.filter(L.isMastered).length, 'maîtrisées')}${tile(data.cards.filter(L.isHard).length, 'difficiles')}${tile(rate === null ? '—' : rate + ' %', 'taux de réussite')}${tile(L.streak(data.reviews, Date.now()), 'jours consécutifs')}</div>
    <p class="row">${due ? btn('quick', 'Réviser maintenant', '', 'main') : ''}${btn('new-card', 'Nouvelle carte')}</p>
    ${data.subjects.length ? '' : '<div class="box">Commencez par créer une matière et un chapitre dans « Mes cours ».</div>'}`;
  },
  cours() {
    return `<h2>Mes cours</h2><form class="box" data-form="subject"><label>Nouvelle matière</label><input name="name" required maxlength="80" placeholder="Ex. Pétrographie"><p>${'<button class="main">Ajouter</button>'}</p></form>` +
      data.subjects.map(s => `<div class="box"><h3>${esc(s.name)}</h3><div class="row">${btn('ren-subject', 'Renommer', s.id)}${btn('del-subject', 'Supprimer', s.id, 'bad')}</div>
      ${data.chapters.filter(c => c.subjectId === s.id).map(c => `<div class="box"><b>${esc(c.name)}</b> <span class="mut">${data.cards.filter(x => x.chapterId === c.id).length} carte(s)</span><div class="row">${btn('see', 'Voir les cartes', c.id)}${btn('ren-chapter', 'Renommer', c.id)}${btn('del-chapter', 'Supprimer', c.id, 'bad')}</div></div>`).join('')}
      <form data-form="chapter" data-id="${s.id}"><label>Nouveau chapitre</label><input name="name" required maxlength="100"><p><button>Ajouter le chapitre</button></p></form></div>`).join('');
  },
  cartes() {
    return `<h2>Mes flashcards</h2><p>${btn('new-card', 'Nouvelle carte', '', 'main')}</p>
    <input id="f-text" type="search" placeholder="Rechercher (question, réponse, thème)" value="${esc(filter.text)}">
    <label>Chapitre</label><select id="f-chapter"><option value="">Tous</option>${chapterOptions(filter.chapter)}</select>
    <label>Difficulté</label><select id="f-level"><option value="">Toutes</option>${options(LEVELS.map(l => [l, l]), filter.level)}</select><div id="list">${cardList()}</div>`;
  },
  carte(id) {
    if (!data.chapters.length) return '<div class="box">Créez d’abord une matière et un chapitre. <a href="#cours">Aller à Mes cours</a></div>';
    const c = data.cards.find(x => x.id === id) || { q: '', a: '', theme: '', level: 'moyen', chapterId: filter.chapter };
    return `<h2>${c.id ? 'Modifier la carte' : 'Nouvelle carte'}</h2><form data-form="card" data-id="${c.id || ''}">
    <label>Chapitre (matière › chapitre)</label><select name="chapterId" required>${chapterOptions(c.chapterId)}</select>
    <label>Thème (facultatif)</label><input name="theme" maxlength="100" value="${esc(c.theme)}">
    <label>Question</label><textarea name="q" required>${esc(c.q)}</textarea>
    <label>Réponse</label><textarea name="a" required>${esc(c.a)}</textarea>
    <label>Difficulté</label><select name="level">${options(LEVELS.map(l => [l, l]), c.level)}</select>
    <p class="row"><button class="main">Enregistrer</button><a class="btn" href="#cartes">Annuler</a></p></form>`;
  },
  revisions() {
    if (session) return sessionView();
    return `<h2>Révisions</h2><form class="box" data-form="session"><label>Mode</label><select name="mode">${options(Object.entries(MODES), 'classique')}</select>
    <label>Chapitre</label><select name="chapter"><option value="">Tous les chapitres</option>${chapterOptions('')}</select><p><button class="main">Commencer</button></p></form>
    <h3>Dernières sessions</h3>${data.sessions.slice(-8).reverse().map(s => `<div class="box">${esc(MODES[s.mode] || s.mode)}<div class="mut">${date(s.at)} · ${s.ok}/${s.total} réussies</div></div>`).join('') || '<p class="mut">Aucune session terminée.</p>'}`;
  },
  stats() {
    const days = [6, 5, 4, 3, 2, 1, 0].map(i => L.addDays(Date.now(), -i));
    const counts = days.map(d => data.reviews.filter(r => L.dayKey(r.at) === L.dayKey(d)).length);
    const max = Math.max(1, ...counts);
    return `<h2>Statistiques</h2><div class="box"><h3>Réponses sur 7 jours</h3><div class="chart">${days.map((d, i) => `<div>${counts[i]}<i style="height:${counts[i] / max * 85}px"></i>${new Date(d).toLocaleDateString('fr-FR', { weekday: 'short' })}</div>`).join('')}</div></div>
    ${data.subjects.map(s => `<div class="box">${bar(s.name, cardsOfSubject(s.id))}${data.chapters.filter(c => c.subjectId === s.id).map(c => bar('↳ ' + c.name, data.cards.filter(x => x.chapterId === c.id))).join('')}</div>`).join('')}
    <p class="mut">Maîtrisée : intervalle d’au moins 21 jours. Réussite : réponses « Bien » ou « Facile ».</p>
    <div class="box"><h3>Sauvegarde</h3><p class="mut">Vos données restent sur ce téléphone. Exportez-les régulièrement.</p>${btn('export', 'Exporter (fichier JSON)', '', 'main')}<label>Importer une sauvegarde (fusion)</label><input id="import" type="file" accept=".json,application/json"></div>`;
  }
};
function cardList() {
  const t = filter.text.toLowerCase();
  const l = data.cards.filter(c => (!filter.chapter || c.chapterId === filter.chapter) && (!filter.level || c.level === filter.level) && (c.q + ' ' + c.a + ' ' + c.theme).toLowerCase().includes(t));
  return l.map(c => `<div class="box"><b>${esc(c.q)}</b><div class="mut">${esc(chapterLabel(c.chapterId))}${c.theme ? ' · ' + esc(c.theme) : ''} · ${c.level}<br>Prochaine révision : ${nextText(c)}</div><div class="row">${btn('edit', 'Modifier', c.id)}${btn('dup', 'Dupliquer', c.id)}${btn('del-card', 'Supprimer', c.id, 'bad')}</div></div>`).join('') || '<p class="mut">Aucune carte.</p>';
}

// ---------- Révision ----------
function start(mode, chapterId) {
  let cards = data.cards.filter(c => !chapterId || c.chapterId === chapterId);
  if (mode === 'classique') cards = cards.filter(c => L.isDue(c, Date.now())).sort((a, b) => a.srs.due - b.srs.due);
  if (mode === 'rapide') cards = cards.filter(L.isHard);
  if (mode !== 'classique') cards = L.shuffle(cards);
  if (!cards.length) return toast('Aucune carte à réviser avec ce choix.');
  session = { mode, queue: cards.map(c => c.id), total: cards.length, ok: 0, shown: false, answers: [], seen: new Set(), done: false, busy: false };
  location.hash === '#revisions' ? render() : location.hash = '#revisions';
}
function sessionView() {
  const s = session;
  if (s.done) return `<h2>Bilan</h2><div class="box"><div class="big">${s.ok}/${s.total}</div>réussies du premier coup (${Math.round(100 * s.ok / s.total)} %)</div>
    ${s.mode === 'examen' ? s.answers.map(x => `<div class="box"><b>${esc(x.q)}</b><div class="mut">Votre réponse : ${esc(x.mine || '(vide)')}</div><div class="a">${esc(x.a)}</div><div class="mut">Évaluation : ${RATINGS[x.rating]}</div></div>`).join('') : ''}${btn('quit', 'Terminer', '', 'main')}`;
  const c = data.cards.find(x => x.id === s.queue[0]);
  const rate = `<div class="rate">${RATINGS.map((r, i) => btn('rate', r, String(i), i === 2 ? 'main' : '')).join('')}</div>`;
  const head = `<p class="mut">${MODES[s.mode]} · ${s.queue.length} restante(s)</p>`;
  if (s.mode === 'examen' && s.correcting === undefined) return head + `<div class="box"><div class="q">${esc(c.q)}</div></div><label>Votre réponse</label><textarea id="mine"></textarea><p class="row">${btn('answer', 'Valider', '', 'main')}${btn('quit', 'Abandonner')}</p>`;
  if (s.mode === 'examen') { const x = s.answers[s.correcting]; return `<h2>Correction ${s.correcting + 1}/${s.total}</h2><div class="box"><div class="q">${esc(x.q)}</div><p class="mut">Votre réponse : ${esc(x.mine || '(vide)')}</p><div class="a">${esc(x.a)}</div></div>${rate}`; }
  return head + `<div class="box"><div class="mut">${esc(chapterLabel(c.chapterId))}</div><div class="q">${esc(c.q)}</div>${s.shown ? `<div class="a">${esc(c.a)}</div>` : ''}</div>${s.shown ? rate : btn('show', 'Afficher la réponse', '', 'main')} <p>${btn('quit', 'Quitter')}</p>`;
}
async function rate(r) {
  const s = session;
  if (!s || s.busy) return;
  s.busy = true;
  const exam = s.mode === 'examen';
  const id = exam ? s.answers[s.correcting].id : s.queue[0];
  const c = data.cards.find(x => x.id === id);
  const now = Date.now();
  c.srs = L.schedule(c.srs, r, now);
  data.reviews.push({ at: now, cardId: id, rating: r });
  if (!s.seen.has(id) && r >= 2) s.ok++;
  s.seen.add(id);
  if (exam) { s.answers[s.correcting].rating = r; s.correcting++; s.done = s.correcting === s.total; }
  else {
    s.queue.shift();
    // « À revoir » revient dans la session ; le mode maîtrise exige « Bien » ou « Facile ».
    if (r === 0 || (s.mode === 'maitrise' && r === 1)) s.queue.splice(Math.min(3, s.queue.length), 0, id);
    s.done = !s.queue.length; s.shown = false;
  }
  if (s.done) data.sessions.push({ id: uid(), at: now, mode: s.mode, total: s.total, ok: s.ok });
  try { await save(); } finally { s.busy = false; render(); }
}

// ---------- Actions ----------
async function commit(message) { await save(); if (message) toast(message); render(); }
function removeChapters(ids) {
  const gone = new Set(data.cards.filter(c => ids.includes(c.chapterId)).map(c => c.id));
  data.cards = data.cards.filter(c => !gone.has(c.id));
  data.chapters = data.chapters.filter(c => !ids.includes(c.id));
  filter.chapter = ''; session = null;
}
const actions = {
  'new-card': () => location.hash = '#carte',
  edit: id => location.hash = '#carte/' + id,
  see: id => { filter = { text: '', chapter: id, level: '' }; location.hash = '#cartes'; },
  quick: () => start('classique', ''),
  dup: id => { const c = data.cards.find(x => x.id === id); data.cards.push({ ...c, id: uid(), srs: L.newSrs(Date.now()) }); return commit('Carte dupliquée.'); },
  'del-card': id => { if (!confirm('Supprimer cette carte ?')) return; data.cards = data.cards.filter(c => c.id !== id); session = null; return commit('Carte supprimée.'); },
  'del-chapter': id => { if (!confirm('Supprimer ce chapitre et toutes ses cartes ?')) return; removeChapters([id]); return commit('Chapitre supprimé.'); },
  'del-subject': id => { if (!confirm('Supprimer cette matière, ses chapitres et ses cartes ?')) return; removeChapters(data.chapters.filter(c => c.subjectId === id).map(c => c.id)); data.subjects = data.subjects.filter(s => s.id !== id); return commit('Matière supprimée.'); },
  'ren-subject': id => rename(subject(id)),
  'ren-chapter': id => rename(chapter(id)),
  show: () => { session.shown = true; render(); },
  rate: i => rate(Number(i)),
  answer: () => { const s = session, c = data.cards.find(x => x.id === s.queue.shift()); s.answers.push({ id: c.id, q: c.q, a: c.a, mine: $('#mine').value.trim() }); if (!s.queue.length) s.correcting = 0; render(); },
  quit: () => { session = null; render(); },
  export: () => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
    a.download = 'geocartes-' + L.dayKey(Date.now()) + '.json'; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }
};
function rename(item) {
  const n = (prompt('Nouveau nom', item.name) || '').trim();
  if (!n) return;
  item.name = n; return commit('Nom modifié.');
}
const forms = {
  subject: v => { data.subjects.push({ id: uid(), name: v.name }); return commit('Matière ajoutée.'); },
  chapter: (v, id) => { data.chapters.push({ id: uid(), subjectId: id, name: v.name }); return commit('Chapitre ajouté.'); },
  card: async (v, id) => {
    const old = data.cards.find(c => c.id === id);
    if (old) Object.assign(old, v); else data.cards.push({ id: uid(), ...v, srs: L.newSrs(Date.now()) });
    session = null; await save(); toast('Carte enregistrée.'); location.hash = '#cartes';
  },
  session: v => start(v.mode, v.chapter)
};
document.addEventListener('click', e => { const b = e.target.closest('[data-act]'); if (b) actions[b.dataset.act](b.dataset.id); });
document.addEventListener('submit', e => {
  e.preventDefault();
  const f = e.target, v = Object.fromEntries(new FormData(f));
  for (const k in v) v[k] = v[k].trim();
  if ([...f.querySelectorAll('[required]')].some(i => !i.value.trim())) return toast('Veuillez remplir les champs obligatoires.');
  forms[f.dataset.form](v, f.dataset.id);
});
document.addEventListener('input', e => {
  const k = { 'f-text': 'text', 'f-chapter': 'chapter', 'f-level': 'level' }[e.target.id];
  if (k) { filter[k] = e.target.value; $('#list').innerHTML = cardList(); }
});
document.addEventListener('change', async e => {
  if (e.target.id !== 'import' || !e.target.files[0]) return;
  try {
    const inc = L.validate(JSON.parse(await e.target.files[0].text()));
    data = L.merge(data, inc); await commit('Importation réussie.');
  } catch (err) { toast(err instanceof SyntaxError ? 'Ce fichier n’est pas un JSON valide.' : err.message); }
});

// ---------- Navigation et thème ----------
function render() {
  const [page, id] = (location.hash.slice(1) || 'accueil').split('/');
  app.innerHTML = (views[page] || views.accueil)(id);
  document.querySelectorAll('nav a').forEach(a => a.classList.toggle('on', a.hash === '#' + (page === 'carte' ? 'cartes' : page)));
}
function setTheme(t) { document.documentElement.dataset.theme = t; try { localStorage.setItem('theme', t); } catch (e) {} }
let saved; try { saved = localStorage.getItem('theme'); } catch (e) {}
setTheme(saved || (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'));
$('#theme').onclick = () => setTheme(document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark');
openDb().then(() => {
  addEventListener('hashchange', () => { render(); scrollTo(0, 0); });
  render();
  if (navigator.storage && navigator.storage.persist) navigator.storage.persist();
  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) navigator.serviceWorker.register('sw.js').catch(() => toast('Mode hors connexion indisponible.'));
}).catch(err => app.textContent = 'Impossible d’ouvrir la base de données locale : ' + (err && err.message));
