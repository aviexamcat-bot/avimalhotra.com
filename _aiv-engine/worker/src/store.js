// The n8n workflow kept everything in its "static data": rate limits, the busy lock, cached question
// sets, history and every report. Here that lives in Workers KV:
//   key "state"        everything except full reports (reports are kept as small stubs)
//   key "report:<id>"  one full report each
// The step code still sees one plain object, exactly like $getWorkflowStaticData('global').

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// KV allows about one write per second to the same key, so retry briefly if a write is refused.
async function put(env, key, value) {
  for (let i = 0; i < 4; i++) {
    try { await env.AIV_KV.put(key, value); return; } catch (e) { if (i === 3) throw e; await sleep(1200 * (i + 1)); }
  }
}

export async function makeStore(env, opt = {}) {
  const raw = (await env.AIV_KV.get('state')) || '';
  let data = {};
  try { data = raw ? JSON.parse(raw) : {}; } catch (e) { data = {}; }
  data.reports = data.reports && typeof data.reports === 'object' ? data.reports : {};
  if (opt.reportId) {
    const full = await env.AIV_KV.get('report:' + opt.reportId);
    if (full) { try { data.reports[opt.reportId] = JSON.parse(full); } catch (e) {} }
  }
  const snap = {};
  for (const [id, r] of Object.entries(data.reports)) snap[id] = JSON.stringify(r);
  return { data, raw, snap };
}

export async function saveStore(env, store) {
  const d = store.data || {};
  const stubs = {};
  for (const [id, r] of Object.entries(d.reports || {})) {
    if (!r || typeof r !== 'object') continue;
    const s = JSON.stringify(r);
    if (store.snap[id] !== s) await put(env, 'report:' + id, s);
    stubs[id] = { status: r.status, at: r.at, company: r.company };
  }
  const out = JSON.stringify(Object.assign({}, d, { reports: stubs }));
  if (out !== store.raw) { await put(env, 'state', out); store.raw = out; }
}
