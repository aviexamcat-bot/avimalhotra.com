/*HELPERS*/
const prof = $('Profile').first().json;
const store = getStore();
const dJobs = $('Make jobs').all().map(i => i.json);
const dRes = $('Gemini: ask buyer questions').all().map(i => i.json);
const bJobs = $('Brand jobs').all().map(i => i.json);
const bRes = $input.all().map(i => i.json);
const meta = bJobs[0].meta || { names: {}, competitors: prof.userCompetitors, brandsRanked: [], storesRanked: [], rival: '' };
const comps = meta.competitors;

const toAnswer = (j, r) => {
  const text = geminiText(r || {});
  const n = norm(text);
  const mentioned = hasAlias(text, prof.aliasKeys);
  const compsNamed = comps.filter(c => norm(c).length >= 3 && n.includes(norm(c)));
  const named = meta.names[j.id] || compsNamed;
  return { id: j.id, qid: j.qid, slot: j.slot, label: j.label, q: j.q, kind: j.kind, run: j.run, platform: j.platform,
    ok: text.length > 0, text: text.slice(0, 4000), mentioned, compsNamed, named, sources: geminiSources(r || {}) };
};
const answers = dJobs.map((j, i) => toAnswer(j, dRes[i])).concat(bJobs.map((j, i) => toAnswer(j, bRes[i])));
const valid = answers.filter(a => a.ok);
const of = kind => valid.filter(a => a.kind === kind);
const disc = of('discovery'), cust = of('custom'), brand = of('brand');
const dk = disc.filter(a => a.mentioned).length;
const ck = cust.filter(a => a.mentioned).length;

const sov = [{ name: prof.name, count: dk, isBrand: true }]
  .concat(comps.map(c => ({ name: c, count: disc.filter(a => a.compsNamed.includes(c)).length, isBrand: false }))
    .sort((a, b) => b.count - a.count));

const perQuestion = [];
const byQ = {};
for (const a of answers) (byQ[a.qid] = byQ[a.qid] || []).push(a);
for (const qid of Object.keys(byQ)) {
  const runs = byQ[qid].filter(a => a.ok);
  const cnt = {};
  runs.forEach(a => a.named.forEach(c => { cnt[c] = (cnt[c] || 0) + 1; }));
  const m = runs.filter(a => a.mentioned).length;
  perQuestion.push({ qid, q: byQ[qid][0].q, label: byQ[qid][0].label, kind: byQ[qid][0].kind, runs: runs.length, mentions: m,
    steady: runs.length > 1 && (m === 0 || m === runs.length),
    named: Object.entries(cnt).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([c]) => c) });
}

// Sites AI read for buyer questions (not for questions that name the company)
const compKeys = comps.map(norm).filter(k => k.length >= 3);
const srcCount = {}, gapCount = {};
for (const a of disc.concat(cust)) {
  for (const d of a.sources) {
    if (prof.domain && (d === prof.domain || d.endsWith('.' + prof.domain))) continue;
    const dn = norm(d.split('.').slice(0, -1).join('.') || d);
    if (compKeys.some(k => dn.includes(k))) continue;
    srcCount[d] = (srcCount[d] || 0) + 1;
    if (!a.mentioned && a.named.length) gapCount[d] = (gapCount[d] || 0) + 1;
  }
}
const top = o => Object.entries(o).sort((a, b) => b[1] - a[1]).map(([domain, count]) => ({ domain, count }));
const topSources = top(srcCount).slice(0, 10), gapSources = top(gapCount).slice(0, 8);

// How often AI cited the company's own website, in any answer.
const citations = prof.domain ? valid.reduce((n, a) => n + a.sources.filter(d => d === prof.domain || d.endsWith('.' + prof.domain)).length, 0) : 0;

// Reddit and Quora pages AI read for buyer questions: these are places to join the conversation.
const community = [];
const seenUri = new Set();
const rawOf = id => { const i = dJobs.findIndex(j => j.id === id); return i >= 0 ? dRes[i] : null; };
for (const a of disc.concat(cust)) {
  const r = rawOf(a.id);
  const chunks = (((((r || {}).candidates || [])[0]) || {}).groundingMetadata || {}).groundingChunks || [];
  for (const c of chunks) {
    const w = c.web || {};
    const t = String(w.title || '').toLowerCase();
    if (!/reddit\.com|quora\.com/.test(t) || !w.uri || seenUri.has(w.uri)) continue;
    seenUri.add(w.uri);
    community.push({ uri: w.uri, site: t.includes('reddit') ? 'reddit' : 'quora', q: a.q, label: a.label, mentioned: a.mentioned });
  }
}

// ---- Rank when named: where each brand sits in the answer's list of options ----
const rankOf = {};
const firstOf = {};
const tracked = [{ name: prof.name, keys: prof.aliasKeys, me: true }].concat(comps.map(c => ({ name: c, keys: [norm(c)].filter(k => k.length >= 3) })));
for (const a of disc) {
  const t = norm(a.text);
  const opts = new Map();
  const put = (name, keys) => {
    let pos = -1;
    for (const k of keys) { const i = t.indexOf(k); if (i >= 0 && (pos < 0 || i < pos)) pos = i; }
    if (pos >= 0 && !opts.has(name)) opts.set(name, pos);
  };
  for (const n of a.named) put(n, [norm(n)].filter(k => k.length >= 3));
  for (const b of tracked) put(b.name, b.keys);
  const order = [...opts.entries()].sort((x, y) => x[1] - y[1]).map(([n]) => n);
  for (const b of tracked) {
    const i = order.indexOf(b.name);
    if (i < 0) continue;
    (rankOf[b.name] = rankOf[b.name] || []).push(i + 1);
    if (i === 0) firstOf[b.name] = (firstOf[b.name] || 0) + 1;
  }
}
const rankStats = tracked.map(b => {
  const r = rankOf[b.name] || [];
  return { name: b.name, isBrand: !!b.me, named: r.length, avg: r.length ? Math.round(r.reduce((x, y) => x + y, 0) / r.length * 10) / 10 : null, first: firstOf[b.name] || 0 };
});

// ---- Wins by buyer stage ----
const STAGES = [
  { id: 'explore', label: 'Exploring', hint: 'Broad searches: who is out there', slots: ['head', 'where', 'local', 'city', 'peers'] },
  { id: 'compare', label: 'Comparing', hint: 'Weighing price, quality and alternatives', slots: ['budget', 'premium', 'alternative', 'quality', 'switch'] },
  { id: 'decide', label: 'Ready to buy', hint: 'A specific need, situation or deadline', slots: ['persona1', 'persona2', 'occasion', 'bulk', 'needs', 'story'] }
];
const stages = STAGES.map(st => {
  const as = disc.filter(a => st.slots.includes(a.slot));
  const k = as.filter(a => a.mentioned).length;
  const leaderCnt = {};
  as.forEach(a => a.compsNamed.forEach(c => { leaderCnt[c] = (leaderCnt[c] || 0) + 1; }));
  const lead = Object.entries(leaderCnt).sort((x, y) => y[1] - x[1])[0];
  return { id: st.id, label: st.label, hint: st.hint, k, n: as.length, rate: as.length ? Math.round(k / as.length * 100) : 0,
    leader: lead ? lead[0] : '', leaderRate: lead && as.length ? Math.round(lead[1] / as.length * 100) : 0 };
});

// ---- What AI searched on Google before answering ----
const searchCnt = {}, searchSpell = {};
for (const a of disc.concat(cust)) {
  const r = rawOf(a.id);
  const qs = (((((r || {}).candidates || [])[0]) || {}).groundingMetadata || {}).webSearchQueries || [];
  for (const raw of qs) {
    const t = String(raw || '').trim().replace(/\s+/g, ' ');
    if (!t || t.length > 140) continue;
    const k = t.toLowerCase();
    searchCnt[k] = (searchCnt[k] || 0) + 1;
    if (!searchSpell[k]) searchSpell[k] = t;
  }
}
const searches = Object.entries(searchCnt).sort((x, y) => y[1] - x[1]).map(([k, n]) => ({ q: searchSpell[k], count: n }));

// ---- Where AI learns about this category: every cited site by type ----
const NEWS = /(timesofindia|economictimes|hindustantimes|livemint|moneycontrol|ndtv|indianexpress|thehindu|business-standard|financialexpress|news18|indiatoday|thequint|firstpost|scroll\.in|theprint|inc42|yourstory|entrackr|techcrunch|forbes|bloomberg|reuters|cnbc|bbc\.|nytimes|theguardian|wsj\.com|businessinsider|fortune\.com|theverge|wired\.com|zeenews|deccanherald|outlookindia|financialtimes|ft\.com|news)/;
const REVIEW = /(trustpilot|mouthshut|g2\.com|capterra|glassdoor|ambitionbox|justdial|sitejabber|consumercomplaints|complaintboard|yelp|tripadvisor|productreview|reviews?\.)/;
const MARKET = /(amazon\.|flipkart|myntra|nykaa|ajio|meesho|indiamart|etsy|ebay|crunchbase|tracxn|zaubacorp|tofler|linkedin|clutch\.co|producthunt|apps\.apple|play\.google)/;
const typeOf = d => {
  if (prof.domain && (d === prof.domain || d.endsWith('.' + prof.domain))) return 'Your website';
  const dn = norm(d.split('.').slice(0, -1).join('.') || d);
  if (compKeys.some(k => dn.includes(k))) return 'Competitor websites';
  if (/reddit\.com|quora\.com|stackexchange|forum|community|discord|teambhp|xda-/.test(d)) return 'Forums and Q&A';
  if (/youtube\.com|youtu\.be|vimeo|instagram\.com|tiktok|facebook\.com|x\.com|twitter\.com/.test(d)) return 'Video and social';
  if (/wikipedia\.org|wikimedia/.test(d)) return 'Wikipedia';
  if (/\.gov|\.gov\.in|\.nic\.in|\.edu|\.ac\.in/.test(d)) return 'Government and education';
  if (REVIEW.test(d)) return 'Review sites';
  if (MARKET.test(d)) return 'Marketplaces and directories';
  if (NEWS.test(d)) return 'News and media';
  return 'Blogs and other sites';
};
const typeCnt = {}, typeDom = {};
let typeTotal = 0;
for (const a of disc.concat(cust)) for (const d of a.sources) {
  const ty = typeOf(d);
  typeCnt[ty] = (typeCnt[ty] || 0) + 1; typeTotal++;
  (typeDom[ty] = typeDom[ty] || {})[d] = (typeDom[ty][d] || 0) + 1;
}
const sourceTypes = Object.entries(typeCnt).sort((x, y) => y[1] - x[1]).map(([type, count]) => ({
  type, count, pct: typeTotal ? Math.round(count / typeTotal * 100) : 0,
  examples: Object.entries(typeDom[type]).sort((x, y) => y[1] - x[1]).slice(0, 3).map(([d]) => d)
}));

// ---- Pages AI read when it recommended a rival and not the company: pages to get onto ----
const pageCand = [];
const seenPage = new Set();
for (const a of disc.concat(cust)) {
  if (a.mentioned || !a.named.length) continue;
  const r = rawOf(a.id);
  const chunks = (((((r || {}).candidates || [])[0]) || {}).groundingMetadata || {}).groundingChunks || [];
  for (const c of chunks) {
    const w = c.web || {};
    const d = String(w.title || '').trim().toLowerCase();
    if (!w.uri || seenPage.has(w.uri) || !d || /reddit\.com|quora\.com/.test(d)) continue;
    const ty = typeOf(d);
    if (ty === 'Your website' || ty === 'Competitor websites') continue;
    seenPage.add(w.uri);
    pageCand.push({ uri: w.uri, domain: d, type: ty, q: a.q, label: a.label, rivals: a.compsNamed.slice(0, 3), score: gapCount[d] || 0 });
  }
}
pageCand.sort((x, y) => y.score - x.score);
const pages = pageCand.slice(0, 24);

const missed = perQuestion.filter(p => p.kind === 'discovery' && p.runs && p.mentions === 0);
const example = missed.find(p => p.named.length) || missed[0] || null;
const range = wilson(dk, disc.length);
const steadyCount = perQuestion.filter(p => p.kind === 'discovery' && p.steady).length;

// Keep a short history per company so a re-check shows the change.
let previous = null;
const hkey = prof.domain || norm(prof.name);
if (store && disc.length >= 24) {
  store.history = store.history || {};
  const h = store.history[hkey] || [];
  previous = h.length ? h[h.length - 1] : null;
  h.push({ at: new Date().toISOString().slice(0, 10), k: dk, n: disc.length, set: dJobs[0] ? dJobs[0].qsetSource : '' });
  store.history[hkey] = h.slice(-6);
}


// ---- Sites AI trusts most: third-party sites cited most often in buyer answers, and how often they came with you ----
const trusted = Object.entries(srcCount).sort((x, y) => y[1] - x[1]).slice(0, 10).map(([domain, total]) => {
  let withYou = 0;
  for (const a of disc.concat(cust)) if (a.mentioned && a.sources.includes(domain)) withYou++;
  return { domain, type: typeOf(domain), total, withYou, rivalsOnly: gapCount[domain] || 0 };
});

// ---- How well AI knows the company: read from the answers to questions that name it ----
const UNKNOWN = /\b(not (familiar|aware) with|no (reliable |specific |verified |public |detailed )?(information|details|data) (about|on|regarding)|(couldn'?t|could not|unable to|did not|didn'?t) find (any |much |specific |reliable )?(information|details|data|anything) (about|on|regarding)|limited (public )?(information|details) (about|on|regarding)|i don'?t have (specific |any )?(information|details|data) (about|on))/i;
const sentOf = t => String(t || '').split(/(?<=[.!?])\s+|\n+/).map(x => x.replace(/[*#_`>]+/g, '').trim()).filter(x => x.length >= 20);
let kKnown = 0, kSent = 0, kDetails = 0, kOwn = 0;
const kSites = new Set();
for (const a of brand) {
  // The question names the company, so the whole answer is about it (later sentences often say "it").
  const sents = sentOf(a.text);
  const unknown = UNKNOWN.test(a.text.slice(0, 600));
  if (a.mentioned && sents.length >= 2 && !unknown) kKnown++;
  kSent += sents.length;
  for (const x of sents) kDetails += (x.match(/(₹|rs\.?|inr|\$|€|£)\s?\d|\b\d[\d,.]*\s?(%|lakh|crore|k\b|cr\b|years?|stores?|cities|customers|products|homes|sku)|\b(19|20)\d\d\b/gi) || []).length;
  for (const d of a.sources) kSites.add(d);
  if (prof.domain && a.sources.some(d => d === prof.domain || d.endsWith('.' + prof.domain))) kOwn++;
}
const knowledge = { n: brand.length, known: kKnown, avgSentences: brand.length ? Math.round(kSent / brand.length * 10) / 10 : 0,
  details: kDetails, sites: kSites.size, ownSite: kOwn };

return [{ json: {
  discovery: { k: dk, n: disc.length, rate: disc.length ? Math.round(dk / disc.length * 100) : 0, range, questions: perQuestion.filter(p => p.kind === 'discovery').length, steadyCount },
  custom: { k: ck, n: cust.length },
  brandAnswers: brand.length,
  total: valid.length, failedCalls: answers.length - valid.length,
  unsourced: disc.filter(a => !(a.sources || []).length).length,
  competitors: comps, rival: meta.rival, generalists: meta.generalists || null, brandsRanked: meta.brandsRanked, storesRanked: meta.storesRanked, extracted: meta.extracted,
  qsetCached: dJobs[0] ? dJobs[0].qsetCached : false, qsetSource: dJobs[0] ? dJobs[0].qsetSource : '',
  sov, perQuestion, topSources, gapSources, example, previous, citations, community: community.slice(0, 10),
  rankStats, stages, searches: searches.slice(0, 20), searchTotal: searches.length, sourceTypes, pages, trusted, knowledge,
  history: store && store.history ? (store.history[hkey] || []) : [],
  answers
} }];
