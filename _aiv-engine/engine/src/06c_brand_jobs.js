/*HELPERS*/
const v = $('Job input').first().json;
const prof = $('Profile').first().json;
// Extraction runs in several parts; merge their answers.
const parsed = { answers: [] };
for (const it of $input.all()) { const p = parseJson(geminiText(it.json)) || {}; if (Array.isArray(p.answers)) parsed.answers.push(...p.answers); }
const STRIP = /(india|official|store|shop|online|company|pvt|ltd|limited|inc|co)$/;
const keyOf = s => { let k = norm(s); for (let i = 0; i < 2; i++) { const t = k.replace(STRIP, ''); if (t.length >= 3) k = t; } return k; };

const perAnswer = {};
const counts = {}, spell = {}, kinds = {}, scopes = {};
for (const a of Array.isArray(parsed.answers) ? parsed.answers : []) {
  if (!a || typeof a.id !== 'string' || !/^[dc]/.test(a.id)) continue;
  const names = (Array.isArray(a.names) ? a.names : []).filter(n => n && typeof n.name === 'string' && n.name.trim());
  const keys = new Set();
  const out = [];
  for (const n of names) {
    if (n.kind === 'other') continue;
    const nm = n.name.trim().slice(0, 60);
    if (hasAlias(nm, prof.aliasKeys)) continue;
    let k = keyOf(nm);
    if (k.length < 3) continue;
    // merge "Glencairn" and "Glencairn Crystal"
    const existing = Object.keys(spell).find(e => e.length >= 5 && (k.startsWith(e) || e.startsWith(k)));
    if (existing) k = existing;
    if (!spell[k] || nm.length < spell[k].length) spell[k] = nm;
    kinds[k] = kinds[k] || {};
    kinds[k][n.kind === 'store' ? 'store' : 'brand'] = (kinds[k][n.kind === 'store' ? 'store' : 'brand'] || 0) + 1;
    const sc = n.scope === 'general' ? 'general' : 'specialist';
    scopes[k] = scopes[k] || {}; scopes[k][sc] = (scopes[k][sc] || 0) + 1;
    if (!keys.has(k)) { keys.add(k); out.push(k); }
  }
  perAnswer[a.id] = out;
  if (a.id.startsWith('d')) for (const k of keys) counts[k] = (counts[k] || 0) + 1;
}
const kindOf = k => ((kinds[k] || {}).store || 0) > ((kinds[k] || {}).brand || 0) ? 'store' : 'brand';
const ranked = Object.entries(counts).sort((a, b) => b[1] - a[1]).map(([k, n]) => ({ key: k, name: spell[k], count: n, kind: kindOf(k) }));
// Big everything-stores are not a founder's real competition: nobody out-competes Amazon on range.
// A name counts as general if it is on this list, or if most answers' labels call it general.
const GENERAL = ['amazon', 'flipkart', 'snapdeal', 'meesho', 'jiomart', 'tatacliq', 'shopclues', 'paytmmall', 'indiamart', 'ebay', 'walmart', 'target', 'costco', 'alibaba', 'aliexpress', 'temu', 'etsy', 'rakuten', 'mercadolibre', 'shopee', 'lazada', 'noon', 'otto', 'allegro'];
const onList = k => GENERAL.some(g => k === g || k.startsWith(g));
const selfGeneral = onList(keyOf(prof.name || ''));
const isGeneral = k => !selfGeneral && (onList(k) || ((scopes[k] || {}).general || 0) > ((scopes[k] || {}).specialist || 0));
ranked.forEach(r => { r.scope = isGeneral(r.key) ? 'general' : 'specialist'; });
const brandsRanked = ranked.filter(r => r.kind === 'brand');
const storesRanked = ranked.filter(r => r.kind === 'store');
// Peers have the same business model: a store or platform competes with other stores and platforms
// (not with the brands it stocks), a brand with other brands.
const storeLike = prof.platform || prof.retailer;
let fullPool = storeLike ? storesRanked : brandsRanked;
if (!fullPool.length) fullPool = ranked;
const generalKeys = new Set(fullPool.filter(r => r.scope === 'general').map(r => r.key));
const discIds = Object.keys(perAnswer).filter(id => id.startsWith('d'));
const generalists = {
  kind: storeLike ? 'store' : 'brand',
  names: fullPool.filter(r => r.scope === 'general').slice(0, 4).map(r => ({ name: r.name, count: r.count })),
  answers: discIds.filter(id => perAnswer[id].some(k => generalKeys.has(k))).length,
  of: discIds.length
};
const peerPool = fullPool.filter(r => r.scope !== 'general');
// If AI names no specialists at all, fall back to everyone so the report still has a comparison.
const pool = peerPool.length ? peerPool : fullPool;
const competitors = [];
for (const c of prof.userCompetitors) competitors.push(c);
for (const r of pool) { if (competitors.length >= 5) break; if (!competitors.some(c => keyOf(c) === r.key)) competitors.push(r.name); }
const rival = competitors[0] || '';

const ctx = { name: prof.name, rival, cat: prof.category || 'this', country: prof.country, b2b: prof.b2b };
const meta = {
  extracted: Object.keys(perAnswer).length > 0,
  names: Object.fromEntries(Object.entries(perAnswer).map(([id, ks]) => [id, ks.map(k => spell[k])])),
  brandsRanked: brandsRanked.slice(0, 12), storesRanked: storesRanked.slice(0, 8),
  competitors, rival, generalists, peersOnly: peerPool.length > 0
};
const jobs = [];
BRAND_SLOTS.forEach((s, i) => {
  const q = s.make(ctx);
  for (let run = 1; run <= v.config.RUNS_PER_QUESTION; run++) {
    jobs.push({ json: {
      id: `b${i + 1}r${run}`, qid: `b${i + 1}`, slot: s.id, label: s.label, q, kind: 'brand', run, platform: 'Gemini', model: v.config.MODEL,
      geminiBody: { contents: [{ role: 'user', parts: [{ text: q }] }], tools: [{ google_search: {} }] },
      ...(jobs.length === 0 ? { meta } : {})
    } });
  }
});
return jobs;
