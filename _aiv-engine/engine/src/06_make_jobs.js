/*HELPERS*/
const v = $('Job input').first().json;
const prof = $('Profile').first().json;
const qs0 = $('Question set').first().json;
const store = getStore();
const cat = prof.category || 'this kind of product';

let qset = qs0.cached ? qs0.qset : null;
if (!qset) {
  const req = safeNode('Questions request');
  const r = req.research || {};
  const first = (a, k) => (Array.isArray(a) && a[0] ? String(k ? a[0][k] || '' : a[0]) : '');
  const pb = r.price_bands || {};
  const ctx = {
    cat, country: prof.country, b2b: prof.b2b, leader: req.leader || '',
    entry: pb.entry || '', mid: pb.mid || '', who1: first(r.personas, 'who'),
    need1: first(r.personas, 'need'), need2: Array.isArray(r.personas) && r.personas[1] ? String(r.personas[1].need || '') : '',
    occasion: first(r.occasions), trigger: first(r.occasions), pain: first(r.pains),
    factors: (Array.isArray(r.decision_factors) ? r.decision_factors.slice(0, 2).join(' and ') : ''), peer: first(r.peer_groups)
  };
  const parsed = parseJson(geminiText($input.first().json)) || {};
  const got = {};
  for (const x of Array.isArray(parsed.questions) ? parsed.questions : []) {
    if (x && typeof x.slot === 'string' && typeof x.q === 'string') got[x.slot] = x.q.trim();
  }
  const generated = Object.keys(got).length;
  qset = {
    v: QSET_VERSION, at: Date.now(), category: cat, country: prof.country, leader: ctx.leader,
    source: generated >= SLOTS.length - 2 ? 'researched' : 'template',
    questions: SLOTS.map(s => {
      const q = got[s.id];
      const ok = q && q.length >= 8 && q.length <= 400 && !hasAlias(q, prof.aliasKeys);
      return { slot: s.id, q: ok ? q.slice(0, 400) : s.fb(ctx), filled: ok ? 'model' : 'template' };
    })
  };
  if (store && prof.category && qset.source === 'researched') {
    store.qsets = store.qsets || {};
    store.qsets[qs0.qkey] = qset;
  }
}

// A saved set can belong to a competitor's own category run. Never let a question
// contain the name of the company being tested.
const city = prof.city || prof.country;
const fbCtx = { cat, country: prof.country, b2b: prof.b2b, leader: '' };
const discovery = qset.questions.map((x, i) => {
  const slot = SLOTS.find(s => s.id === x.slot) || SLOTS[i];
  let q = hasAlias(x.q, prof.aliasKeys) ? slot.fb(fbCtx) : x.q;
  q = q.replace(/\{CITY\}/g, city);
  return { qid: `d${i + 1}`, slot: slot.id, label: slot.label, q, kind: 'discovery' };
});

const seen = new Set(discovery.map(d => norm(d.q)));
const custom = (Array.isArray(v.customQuestions) ? v.customQuestions : [])
  .filter(q => { const k = norm(q); if (seen.has(k)) return false; seen.add(k); return true; })
  .map((q, i) => ({ qid: `c${i + 1}`, slot: 'custom', label: 'Your question', q, kind: 'custom' }));

const jobs = [];
for (const item of discovery.concat(custom)) {
  for (let run = 1; run <= v.config.RUNS_PER_QUESTION; run++) {
    jobs.push({ json: {
      id: `${item.qid}r${run}`, ...item, run, platform: 'Gemini', model: v.config.MODEL,
      qsetSource: qset.source, qsetCached: Boolean(qs0.cached),
      geminiBody: { contents: [{ role: 'user', parts: [{ text: item.q }] }], tools: [{ google_search: {} }] }
    } });
  }
}
return jobs;
