// Logique pure (sans interface) : testable avec Node.
(function (root) {
  const DAY = 86400000;
  const startOfDay = t => { const d = new Date(t); d.setHours(0, 0, 0, 0); return d.getTime(); };
  const dayKey = t => { const d = new Date(t); return [d.getFullYear(), String(d.getMonth() + 1).padStart(2, '0'), String(d.getDate()).padStart(2, '0')].join('-'); };
  const addDays = (t, n) => { const d = new Date(startOfDay(t)); d.setDate(d.getDate() + n); return d.getTime(); };
  const newSrs = now => ({ ease: 2.5, interval: 0, reps: 0, lapses: 0, due: now, last: null, rating: null });

  // rating : 0 À revoir, 1 Difficile, 2 Bien, 3 Facile (variante simplifiée de SM-2)
  function schedule(srs, rating, now) {
    const s = { ...srs, last: now, rating };
    if (rating === 0) {
      s.reps = 0; s.interval = 0; s.lapses++; s.ease = Math.max(1.3, s.ease - 0.2);
      s.due = now + 10 * 60000;
      return s;
    }
    const prev = s.interval;
    if (rating === 1) { s.ease = Math.max(1.3, s.ease - 0.15); s.interval = Math.max(1, Math.round(prev * 1.2)); }
    if (rating === 2) { s.interval = s.reps === 0 ? 1 : s.reps === 1 ? Math.max(3, prev + 1) : Math.max(prev + 1, Math.round(prev * s.ease)); }
    if (rating === 3) { s.interval = s.reps === 0 ? 4 : Math.max(prev + 2, Math.round(prev * s.ease * 1.3)); s.ease += 0.15; }
    s.interval = Math.min(s.interval, 365);
    s.reps++;
    s.due = addDays(now, s.interval);
    return s;
  }
  const isDue = (c, now) => c.srs.due <= now;
  const isMastered = c => c.srs.interval >= 21;
  const isHard = c => c.srs.rating === 0 || c.srs.rating === 1;

  function streak(reviews, now) {
    const days = new Set(reviews.map(r => dayKey(r.at)));
    let t = days.has(dayKey(now)) ? now : addDays(now, -1), n = 0;
    while (days.has(dayKey(t))) { n++; t = addDays(t, -1); }
    return n;
  }
  const successRate = reviews => reviews.length ? Math.round(100 * reviews.filter(r => r.rating >= 2).length / reviews.length) : null;

  function shuffle(a) {
    const b = a.slice();
    for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; }
    return b;
  }

  const emptyData = () => ({ version: 1, subjects: [], chapters: [], cards: [], reviews: [], sessions: [] });

  // Refuse tout fichier de sauvegarde incomplet ou incohérent.
  function validate(d) {
    const fail = m => { throw new Error('Fichier invalide : ' + m); };
    if (!d || d.version !== 1) fail('format ou version inconnus');
    for (const k of ['subjects', 'chapters', 'cards', 'reviews', 'sessions']) if (!Array.isArray(d[k]) || d[k].some(x => !x || typeof x !== 'object')) fail(k);
    const str = v => typeof v === 'string' && v.trim() !== '';
    const num = Number.isFinite;
    const id = v => typeof v === 'string' && /^[\w-]+$/.test(v);
    const subs = new Set(d.subjects.map(s => (id(s.id) && str(s.name)) ? s.id : fail('matière')));
    const chs = new Set(d.chapters.map(c => (id(c.id) && str(c.name) && subs.has(c.subjectId)) ? c.id : fail('chapitre')));
    for (const c of d.cards) {
      const s = c.srs;
      if (!id(c.id) || !str(c.q) || !str(c.a) || !chs.has(c.chapterId) || typeof c.theme !== 'string' || !['facile', 'moyen', 'difficile'].includes(c.level)) fail('carte');
      if (!s || ![s.ease, s.interval, s.reps, s.lapses, s.due].every(num) || ![null, 0, 1, 2, 3].includes(s.rating)) fail('planification');
    }
    if (d.reviews.some(r => !num(r.at) || ![0, 1, 2, 3].includes(r.rating))) fail('historique');
    if (d.sessions.some(s => !num(s.at) || !num(s.total) || !num(s.ok) || typeof s.mode !== 'string')) fail('sessions');
    return d;
  }

  // Fusion : les éléments déjà présents (même identifiant) sont conservés.
  function merge(cur, inc) {
    const out = { version: 1 };
    for (const k of ['subjects', 'chapters', 'cards', 'reviews', 'sessions']) {
      const m = new Map();
      for (const x of [...inc[k], ...cur[k]]) m.set(x.id || x.at + ':' + x.cardId, x);
      out[k] = [...m.values()];
    }
    return out;
  }

  const api = { DAY, dayKey, addDays, newSrs, schedule, isDue, isMastered, isHard, streak, successRate, shuffle, emptyData, validate, merge };
  if (typeof module !== 'undefined') module.exports = api; else root.L = api;
})(this);
