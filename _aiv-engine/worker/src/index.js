// AI visibility check on Cloudflare Workers.
// - POST /api/run         start a report (same checks and limits as the n8n "Validate request" step)
// - GET  /api/report?id=  the report page (format=json for its status)
// - The report itself is made by the ReportWorkflow below: the same steps, in the same order,
//   as the n8n workflow, with each AI or web call run as a retriable Workflow step.
import { WorkflowEntrypoint } from 'cloudflare:workers';
import { NODES, JOB_SECRET, AI_NODES } from './nodes.gen.js';
import { makeStore, saveStore } from './store.js';
import { dsCall, webSearch, fetchPage, resolveLink, pool } from './io.js';

const GROUNDED = Object.fromEntries(AI_NODES);
const chainNames = (name) => {
  const short = name.replace('Gemini: ', '');
  return GROUNDED[name]
    ? { plan: `DS: ${short} · plan`, writeQ: `DS: ${short} · write searches`, list: `DS: ${short} · search list`, web: `DS: ${short} · web search`, req: `DS: ${short} · answer request`, ans: `DS: ${short} · answer`, out: name }
    : { req: `DS: ${short} · request`, ans: `DS: ${short} · call`, out: name };
};

// Run one step's code the way n8n would: $input is the previous step's items, $('Name') any earlier step.
async function runCode(name, input, outputs, store) {
  const $input = { first: () => input[0], all: () => input };
  const $ = (n) => {
    if (!outputs[n]) throw new Error('Node not run: ' + n);
    return { first: () => outputs[n][0], all: () => outputs[n] };
  };
  const res = await NODES[name]($input, $, () => store);
  return Array.isArray(res) ? res : [];
}

// How many network calls one Workflow step makes at most. The Workers Free plan allows 50
// outgoing requests per invocation, so big batches are cut into steps of this size.
const CHUNK = 10;
const STEP = { retries: { limit: 2, delay: '10 seconds', backoff: 'exponential' }, timeout: '10 minutes' };
const chunks = (list, n) => { const out = []; for (let i = 0; i < list.length; i += n) out.push(list.slice(i, i + n)); return out; };

export class ReportWorkflow extends WorkflowEntrypoint {
  async run(event, step) {
    const env = this.env;
    const job = event.payload.job;
    const outputs = {};

    // A code step: load the shared stored data, run the code, save the data if it changed.
    const code = (name, input) => step.do(name, STEP, async () => {
      const store = await makeStore(env);
      const res = await runCode(name, input, outputs, store.data);
      await saveStore(env, store);
      return res;
    });

    // Many network calls, cut into steps of CHUNK. fn(item) returns the item's output json.
    const batch = async (name, items, fn, conc) => {
      const out = [];
      const parts = chunks(items, CHUNK);
      for (let k = 0; k < parts.length; k++) {
        const res = await step.do(`${name} #${k + 1}`, STEP, () => pool(parts[k], conc, fn));
        out.push(...res.map((json) => ({ json })));
      }
      return out;
    };

    // One Gemini-style AI call, done as DeepSeek (+ web search when grounded). Same nodes as build.py's ds_chain.
    const ai = async (name, input) => {
      const c = chainNames(name);
      if (GROUNDED[name]) {
        outputs[c.plan] = await code(c.plan, input);
        outputs[c.writeQ] = await batch(c.writeQ, outputs[c.plan].map((x) => x.json.dsBody), (b) => dsCall(env, b), 5);
        outputs[c.list] = await code(c.list, outputs[c.writeQ]);
        outputs[c.web] = await batch(c.web, outputs[c.list].map((x) => x.json), (x) => webSearch(env, x.q, x.lang), 3);
        outputs[c.req] = await code(c.req, outputs[c.web]);
      } else {
        outputs[c.req] = await code(c.req, input);
      }
      outputs[c.ans] = await batch(c.ans, outputs[c.req].map((x) => x.json.dsBody), (b) => dsCall(env, b), 5);
      outputs[c.out] = await code(c.out, outputs[c.ans]);
      return outputs[c.out];
    };

    try {
      outputs['Job input'] = await code('Job input', [{ json: { body: { secret: JOB_SECRET, job } } }]);
      if (!outputs['Job input'].length) return { skipped: true };
      outputs['Find company request'] = await code('Find company request', outputs['Job input']);
      await ai('Gemini: find company', outputs['Find company request']);
      outputs['Profile'] = await code('Profile', outputs['Gemini: find company']);
      const prof = outputs['Profile'][0].json;
      const site = await step.do('Fetch website', STEP, () => Promise.all([
        fetchPage(prof.found ? prof.website : prof.origin),
        fetchPage(prof.origin + '/robots.txt'),
        fetchPage(prof.origin + '/llms.txt'),
      ]));
      outputs['Fetch homepage'] = [{ json: site[0] }];
      outputs['Fetch robots.txt'] = [{ json: site[1] }];
      outputs['Fetch llms.txt'] = [{ json: site[2] }];
      outputs['Site check'] = await code('Site check', outputs['Fetch llms.txt']);
      outputs['Question set'] = await code('Question set', outputs['Site check']);
      let jobsInput = outputs['Question set'];
      if (!outputs['Question set'][0].json.cached) {
        await ai('Gemini: research category', outputs['Question set']);
        outputs['Questions request'] = await code('Questions request', outputs['Gemini: research category']);
        jobsInput = await ai('Gemini: write questions', outputs['Questions request']);
      }
      outputs['Make jobs'] = await code('Make jobs', jobsInput);
      await ai('Gemini: ask buyer questions', outputs['Make jobs']);
      outputs['Brands request'] = await code('Brands request', outputs['Gemini: ask buyer questions']);
      await ai('Gemini: extract brands', outputs['Brands request']);
      outputs['Brand jobs'] = await code('Brand jobs', outputs['Gemini: extract brands']);
      await ai('Gemini: ask brand questions', outputs['Brand jobs']);
      outputs['Score'] = await code('Score', outputs['Gemini: ask brand questions']);
      outputs['Community links'] = await code('Community links', outputs['Score']);
      outputs['Resolve links'] = await batch('Resolve links', outputs['Community links'].map((x) => x.json), (x) => resolveLink(x.url), 5);
      outputs['Opportunities'] = await code('Opportunities', outputs['Resolve links']);
      outputs['Insights request'] = await code('Insights request', outputs['Opportunities']);
      await ai('Gemini: insights', outputs['Insights request']);
      outputs['Analysis request'] = await code('Analysis request', outputs['Gemini: insights']);
      await ai('Gemini: analyse and fix kit', outputs['Analysis request']);
      outputs['Build report'] = await code('Build report', outputs['Gemini: analyse and fix kit']);
      const r = outputs['Build report'][0].json;
      return { id: job.id, subject: r.subject, rate: r.rate };
    } catch (err) {
      // Mark the report failed and free the lock, so the page says so instead of waiting.
      await step.do('Mark failed', async () => {
        const store = await makeStore(env);
        const s = store.data;
        s.reports = s.reports || {};
        s.reports[job.id] = { status: 'failed', at: Date.now(), company: job.company, message: String(err && err.message || err).slice(0, 300) };
        if (s.busy && s.busy.id === job.id) s.busy = null;
        await saveStore(env, store);
      });
      throw err;
    }
  }
}

// ---------------- HTTP ----------------
const ALLOWED = ['https://avimalhotra.com', 'https://www.avimalhotra.com'];
function cors(req, env) {
  const o = req.headers.get('Origin') || '';
  const extra = String(env.EXTRA_ORIGINS || '').split(',').map((s) => s.trim()).filter(Boolean);
  const ok = ALLOWED.includes(o) || extra.includes(o);
  return { 'Access-Control-Allow-Origin': ok ? o : ALLOWED[0], 'Access-Control-Allow-Methods': 'GET, POST, OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type', Vary: 'Origin' };
}
const json = (req, env, status, body) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...cors(req, env) } });

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors(req, env) });

    if (url.pathname === '/api/run' && req.method === 'POST') {
      let body = {};
      try { body = await req.json(); } catch (e) { return json(req, env, 400, { ok: false, message: 'Request rejected.' }); }
      if (!body || typeof body !== 'object') body = {};
      // Only the private key, never the email address, lets Avi skip the limits.
      const ownerKey = String(body.ownerKey || '');
      delete body.ownerKey; delete body.__owner;
      if (env.OWNER_KEY && ownerKey && ownerKey === env.OWNER_KEY) body.__owner = true;
      if (!env.DEEPSEEK_API_KEY) return json(req, env, 503, { ok: false, message: 'The tool is not set up yet (missing AI key).' });

      const store = await makeStore(env);
      const v = (await runCode('Validate request', [{ json: { body } }], {}, store.data))[0].json;
      if (!v.ok) { await saveStore(env, store); return json(req, env, v.status || 400, { ok: false, message: v.message, id: v.id || null }); }
      await saveStore(env, store);
      try {
        await env.REPORT_WORKFLOW.create({ id: v.id, params: { job: v } });
      } catch (e) {
        const s2 = await makeStore(env);
        s2.data.reports = s2.data.reports || {};
        s2.data.reports[v.id] = { status: 'failed', at: Date.now(), company: v.company };
        if (s2.data.busy && s2.data.busy.id === v.id) s2.data.busy = null;
        await saveStore(env, s2);
        return json(req, env, 500, { ok: false, message: 'Could not start the report. Please try again in a minute.' });
      }
      return json(req, env, 202, { ok: true, message: v.message, id: v.id });
    }

    if (url.pathname === '/api/report' && req.method === 'GET') {
      const id = String(url.searchParams.get('id') || '').replace(/[^a-z0-9]/gi, '').slice(0, 40);
      const store = await makeStore(env, { reportId: id });
      const res = (await runCode('Render report', [{ json: { query: { id, format: url.searchParams.get('format') || '' } } }], {}, store.data))[0].json;
      return new Response(res.body, { headers: { 'Content-Type': res.contentType, 'Cache-Control': 'no-store', ...cors(req, env) } });
    }

    // ---- Temporary Apify demo (DuckDuckBaby vs FirstCry). Fixed inputs, hard cost caps, 6 starts a day. Remove after the demo. ----
    if (url.pathname === '/api/demo/start' && req.method === 'GET') {
      if (!env.APIFY_TOKEN) return json(req, env, 503, { ok: false, message: 'No APIFY_TOKEN' });
      const which = url.searchParams.get('which');
      const lib = q => ({ url: `https://www.facebook.com/ads/library/?active_status=active&ad_type=all&country=IN&q=${q}&search_type=keyword_unordered&media_type=all` });
      const DEMO = {
        meta: { actor: 'curious_coder~facebook-ads-library-scraper', cap: 0.05, maxItems: 20, input: { urls: [lib('duckduckbaby'), lib('firstcry')], limitPerSource: 10, count: 20, scrapeAdDetails: false } },
        google: { actor: 'silva95gustavo~google-ads-scraper', cap: 0.05, maxItems: 20, input: { domains: ['duckduckbaby.in', 'firstcry.com'], region: 'IN', resultsLimit: 10, skipDetails: true } },
        trends: { actor: 'apify~google-trends-scraper', cap: 0.03, maxItems: 2, input: { searchTerms: ['DuckDuckBaby, FirstCry'], isMultiple: true, geo: 'IN', maxItems: 2 } },
      }[which];
      if (!DEMO) return json(req, env, 400, { ok: false, message: 'which = meta, google or trends' });
      const day = 'demo:' + new Date().toISOString().slice(0, 10);
      const used = Number(await env.AIV_KV.get(day)) || 0;
      if (used >= 6) return json(req, env, 429, { ok: false, message: 'Demo limit reached for today' });
      await env.AIV_KV.put(day, String(used + 1), { expirationTtl: 172800 });
      const r = await fetch(`https://api.apify.com/v2/acts/${DEMO.actor}/runs?maxTotalChargeUsd=${DEMO.cap}&maxItems=${DEMO.maxItems}&timeout=300`, {
        method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${env.APIFY_TOKEN}` }, body: JSON.stringify(DEMO.input),
      });
      const d = await r.json().catch(() => ({}));
      if (!r.ok || !d.data) return json(req, env, 502, { ok: false, status: r.status, apify: d.error || d });
      const runs = JSON.parse((await env.AIV_KV.get('demo:runs')) || '[]');
      runs.push(d.data.id);
      await env.AIV_KV.put('demo:runs', JSON.stringify(runs.slice(-20)), { expirationTtl: 604800 });
      return json(req, env, 200, { ok: true, which, run: d.data.id, status: d.data.status });
    }
    // Temporary: capped data collection for the full-report trial. Allow-listed actors, per-run cap, $1 a day in total.
    if (url.pathname === '/api/collect/start' && req.method === 'POST') {
      if (!env.APIFY_TOKEN) return json(req, env, 503, { ok: false, message: 'No APIFY_TOKEN' });
      const ALLOW = ['curious_coder~facebook-ads-library-scraper', 'silva95gustavo~google-ads-scraper', 'apify~google-trends-scraper', 'apify~google-search-scraper', 'apify~instagram-profile-scraper'];
      let b = {}; try { b = await req.json(); } catch (e) { return json(req, env, 400, { ok: false }); }
      if (!env.OWNER_KEY || b.ownerKey !== env.OWNER_KEY) return json(req, env, 403, { ok: false, message: 'Owner key required' });
      if (!ALLOW.includes(b.actor)) return json(req, env, 400, { ok: false, message: 'actor not allowed' });
      const cap = Math.min(Number(b.cap) || 0.05, 0.6);
      const maxItems = Math.min(Number(b.maxItems) || 50, 500);
      const day = 'collect2:' + new Date().toISOString().slice(0, 10); // 3 Dec trial: caps are ceilings. Actual Apify spend so far is $0.30, so one more $0.50-cap run keeps the worst case at $0.80.
      const spent = Number(await env.AIV_KV.get(day)) || 0;
      if (spent + cap > 1.07) return json(req, env, 429, { ok: false, message: 'Daily collection budget reached', spent });
      await env.AIV_KV.put(day, String(+(spent + cap).toFixed(4)), { expirationTtl: 172800 });
      const r = await fetch(`https://api.apify.com/v2/acts/${b.actor}/runs?maxTotalChargeUsd=${cap}&maxItems=${maxItems}&timeout=1200`, {
        method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${env.APIFY_TOKEN}` }, body: JSON.stringify(b.input || {}),
      });
      const d = await r.json().catch(() => ({}));
      if (!r.ok || !d.data) {
        // The run never started, so give its cap back to today's budget.
        const now = Number(await env.AIV_KV.get(day)) || 0;
        await env.AIV_KV.put(day, String(Math.max(0, +(now - cap).toFixed(4))), { expirationTtl: 172800 });
        return json(req, env, 502, { ok: false, status: r.status, apify: d.error || d });
      }
      const runs = JSON.parse((await env.AIV_KV.get('demo:runs')) || '[]');
      runs.push(d.data.id);
      await env.AIV_KV.put('demo:runs', JSON.stringify(runs.slice(-200)), { expirationTtl: 604800 });
      return json(req, env, 200, { ok: true, run: d.data.id, cap, budgetUsedToday: +(spent + cap).toFixed(4) });
    }
    if (url.pathname === '/api/demo/result' && req.method === 'GET') {
      const id = String(url.searchParams.get('run') || '').replace(/[^a-z0-9]/gi, '');
      const runs = JSON.parse((await env.AIV_KV.get('demo:runs')) || '[]');
      const owner = env.OWNER_KEY && req.headers.get('x-owner-key') === env.OWNER_KEY;
      if (!runs.includes(id) && !owner) return json(req, env, 404, { ok: false, message: 'Unknown demo run' });
      const H = { Authorization: `Bearer ${env.APIFY_TOKEN}` };
      const run = (await (await fetch(`https://api.apify.com/v2/actor-runs/${id}`, { headers: H })).json()).data || {};
      let items = [];
      const lim = Math.min(Number(url.searchParams.get('limit')) || 40, 500), off = Math.max(Number(url.searchParams.get('offset')) || 0, 0);
      if (run.defaultDatasetId) items = await (await fetch(`https://api.apify.com/v2/datasets/${run.defaultDatasetId}/items?clean=1&limit=${lim}&offset=${off}`, { headers: H })).json().catch(() => []);
      const trim = v => typeof v === 'string' ? v.slice(0, 200) : Array.isArray(v) ? v.slice(0, 5).map(trim) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).slice(0, 40).map(([k, x]) => [k, trim(x)])) : v;
      const full = url.searchParams.get('full') === '1';
      return json(req, env, 200, { ok: true, status: run.status, costUsd: run.usageTotalUsd, charged: run.chargedEventCounts, seconds: run.stats && run.stats.runTimeSecs, count: Array.isArray(items) ? items.length : 0, items: Array.isArray(items) ? (full ? items : items.map(trim)) : items });
    }

    if (url.pathname === '/' || url.pathname === '/api/health') {
      return json(req, env, 200, { ok: true, service: 'ai-visibility-check', keys: { deepseek: !!env.DEEPSEEK_API_KEY, serper: !!env.SERPER_API_KEY, apify: !!env.APIFY_TOKEN }, search: env.SEARCH_PROVIDER || 'deepseek' });
    }
    return json(req, env, 404, { ok: false, message: 'Not found' });
  },
};
