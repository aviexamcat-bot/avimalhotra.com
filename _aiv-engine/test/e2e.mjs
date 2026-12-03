// End-to-end test of the Cloudflare version with fake DeepSeek, fake search and fake websites.
// Checks: the form API, the whole workflow, step names unique, every step's result can be stored,
// at most 50 network calls per step (Workers Free limit), the report page and its status JSON.
import fs from 'node:fs';
import path from 'node:path';

const HERE = path.dirname(new URL(import.meta.url).pathname);
const SRC = path.join(HERE, '..', 'worker', 'src');
// Node cannot import 'cloudflare:workers', so make a test copy of index.js with a stand-in base class.
const idx = fs.readFileSync(path.join(SRC, 'index.js'), 'utf8')
  .replace("import { WorkflowEntrypoint } from 'cloudflare:workers';", 'class WorkflowEntrypoint { constructor(ctx, env) { this.ctx = ctx; this.env = env; } }');
const tmp = path.join(SRC, '_e2e_index.mjs');
fs.writeFileSync(tmp, idx);
const mod = await import(tmp);
fs.unlinkSync(tmp);

const COMPANY = process.env.COMPANY || 'DuckDuckBaby';
const ok = (c, m) => { if (!c) { console.log('FAIL', m); process.exitCode = 1; } else console.log('ok  ', m); };

// ---- fake KV ----
const kv = new Map();
let kvWrites = 0;
const AIV_KV = { get: async (k) => (kv.has(k) ? kv.get(k) : null), put: async (k, v) => { kvWrites++; kv.set(k, v); } };
let created = null;
const env = { AIV_KV, DEEPSEEK_API_KEY: 'test', OWNER_KEY: 'sekret', SEARCH_PROVIDER: process.env.SEARCH_PROVIDER || 'deepseek', SERPER_API_KEY: 'x', REPORT_WORKFLOW: { create: async (o) => { created = o; return { id: o.id }; } } };

// ---- fake network ----
let seed = 7; const rng = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
let calls = 0, dsCalls = 0, searchCalls = 0;
const BRANDS = ['FirstCry', 'The Mom Store', 'Hopscotch', 'AllThingsBaby', 'Amazon', 'Flipkart'];
const reply = (content) => new Response(JSON.stringify({ choices: [{ message: { content }, finish_reason: 'stop' }], usage: { prompt_tokens: 900, completion_tokens: 300 }, model: 'deepseek-flash' }), { status: 200, headers: { 'Content-Type': 'application/json' } });
globalThis.fetch = async (url, init = {}) => {
  calls++;
  url = String(url);
  if (url.includes('/chat/completions')) {
    dsCalls++;
    const body = JSON.parse(init.body);
    const sys = (body.messages.find((m) => m.role === 'system') || {}).content || '';
    const user = (body.messages.find((m) => m.role === 'user') || {}).content || '';
    if (/plan the web searches/.test(sys)) return reply(JSON.stringify({ queries: ['best baby products site india', 'firstcry alternatives reddit'] }));
    if (/WEB SEARCH RESULTS/.test(sys)) {
      if (/^Use web search to identify the company/.test(user)) return reply(JSON.stringify({ official_name: COMPANY, website: 'https://duckduckbaby.in', one_line: 'Sells premium baby products from international brands to parents in India', category: 'baby and maternity products', category_key: 'baby products', buyer_type: 'consumers', business_type: 'retailer', customer: 'new parents', country: 'India', city: 'Noida', scope: 'national', region: '' }));
      if (/^Use web search to research how real buyers/.test(user)) return reply(JSON.stringify({ personas: [{ who: 'first-time mom', need: 'newborn essentials', budget: '₹5,000', trigger: 'baby shower' }, { who: 'working dad', need: 'stroller', budget: '₹20,000' }], price_bands: { entry: '₹500', mid: '₹5,000', premium: '₹30,000' }, occasions: ['baby shower'], pains: ['poor fabric quality'], decision_factors: ['price', 'delivery speed'], peer_groups: ['new moms in Noida'], category_leaders: ['FirstCry', 'Hopscotch'], real_questions: ['best site for baby clothes india'] }));
      const named = /duckduckbaby/i.test(user) ? [COMPANY, 'FirstCry'] : ((rng() < 0.15) ? [COMPANY, 'FirstCry', 'Hopscotch'] : ['FirstCry', 'The Mom Store', 'Amazon', 'Flipkart']);
      return reply(`Here are good options. 1. **${named[0]}** is well known for range and fast delivery [1]. 2. **${named[1]}** offers good prices [2]. ${named[2] ? '3. ' + named[2] + ' is also worth a look [3].' : ''} ${named.includes(COMPANY) ? COMPANY + ' is praised for premium international brands and 1-day delivery.' : ''}`);
    }
    if (/^You write the exact messages real buyers/.test(user)) {
      const slots = ['head', 'where', 'budget', 'premium', 'persona1', 'persona2', 'occasion', 'bulk', 'switch', 'needs', 'peers', 'local', 'alternative', 'quality', 'story', 'city'];
      return reply(JSON.stringify({ questions: slots.map((s, i) => ({ slot: s, q: s === 'city' ? 'best baby shopping site that delivers to {CITY}?' : `realistic buyer question ${i + 1} about baby products in India?` })) }));
    }
    if (/^Below are AI answers to questions/.test(user)) {
      const part = JSON.parse(user.slice(user.indexOf('ANSWERS:') + 8).trim());
      return reply(JSON.stringify({ answers: part.map((a) => ({ id: a.id, names: BRANDS.concat(COMPANY).filter((b) => new RegExp(b.replace(/ /g, '\\s*'), 'i').test(JSON.stringify(a))).map((b) => ({ name: b, kind: 'store', scope: /amazon|flipkart/i.test(b) ? 'general' : 'specialist' })) })) }));
    }
    if (/^Below is what an AI assistant said/.test(user)) return reply(JSON.stringify({ brands: [{ name: COMPANY, tone: 'positive', labels: ['positive', 'positive', 'neutral'], praise: ['premium international brands', '1-day delivery'], criticism: [], known_for: ['premium baby gear'], strength: 'Premium brands', weakness: '' }, { name: 'FirstCry', tone: 'positive', labels: ['positive'], praise: ['range'], criticism: [], known_for: ['widest range'], strength: 'Range', weakness: '' }], leader_reasons: [{ reason: 'widest range of baby products', evidence: 'well known for range' }, { reason: 'fast delivery', evidence: 'fast delivery' }], wrong_facts: [], summary: 'AI names FirstCry far more often.' }));
    if (/^You are preparing an AI-visibility report/.test(user)) return reply(JSON.stringify({ mentions: [], wrong_claims: [], actions: [{ title: 'Publish a comparison page', why: 'FirstCry gets most mentions.', how: 'Write a plain page.' }, { title: 'Answer buyer questions', why: '14 questions lost.', how: 'One page per question.' }, { title: 'Add proof', why: 'Few reviews cited.', how: 'Add reviews page.' }], faq: [{ q: 'Where to buy premium baby gear?', a: 'At DuckDuckBaby.' }], llms_txt: '# DuckDuckBaby\n> Premium baby products', comparison_page: { title: 'DuckDuckBaby vs FirstCry', sections: ['Range', 'Delivery'] }, recognised: true, email_hook: 'You appear in few answers.' }));
    return reply('{}');
  }
  if (url.includes('/v1/tools/search') || url.includes('serper.dev')) {
    searchCalls++;
    const r = [['https://www.reddit.com/r/TwoXIndia/comments/abc/where_do_you_buy_baby_clothes/', 'Where do you buy baby clothes'], ['https://www.firstcry.com/', 'FirstCry'], ['https://www.amazon.in/baby', 'Amazon baby'], ['https://www.stylecraze.com/best-baby-sites', 'Best baby sites in India'], ['https://duckduckbaby.in/', 'DuckDuckBaby']];
    if (url.includes('serper')) return new Response(JSON.stringify({ organic: r.map(([link, title]) => ({ link, title, snippet: 'snippet about ' + title })) }), { status: 200 });
    return new Response(JSON.stringify({ results: r.map(([u, t], i) => ({ url: u, title: t, snippet: 's', summary: 'summary about ' + t, date: '2026-10-0' + (i + 1) + 'T00:00:00Z', rerank_score: 2 })) }), { status: 200 });
  }
  if (/robots\.txt$/.test(url)) return new Response('User-agent: *\nAllow: /\n', { status: 200 });
  if (/llms\.txt$/.test(url)) return new Response('not found', { status: 404 });
  if (init.redirect === 'manual') return new Response('', { status: 200 });
  return new Response('<html><head><title>DuckDuckBaby - premium baby products</title><meta name="description" content="22,000+ premium baby products"><script type="application/ld+json">{}</script></head><body><h1>DuckDuckBaby</h1>' + '<p>Premium baby products from 100+ international brands with free 1-day delivery, COD and No Cost EMI. </p>'.repeat(20) + '</body></html>', { status: 200, headers: { 'Content-Type': 'text/html' } });
};

// ---- fake Workflow step ----
const names = new Set();
let maxCallsInStep = 0, steps = 0;
const step = {
  do: async (name, cfg, fn) => {
    if (typeof cfg === 'function') fn = cfg;
    if (names.has(name)) throw new Error('duplicate step name: ' + name);
    names.add(name); steps++;
    const before = calls;
    const res = await fn();
    maxCallsInStep = Math.max(maxCallsInStep, calls - before);
    const s = JSON.stringify(res);
    if (s && s.length > 1000000) throw new Error('step result over 1 MB: ' + name + ' ' + s.length);
    return s === undefined ? undefined : JSON.parse(s);
  },
};

const post = (body) => mod.default.fetch(new Request('https://aiv-check.example.workers.dev/api/run', { method: 'POST', headers: { 'Content-Type': 'application/json', Origin: 'https://avimalhotra.com' }, body: JSON.stringify(body) }), env);
const get = (q) => mod.default.fetch(new Request('https://aiv-check.example.workers.dev/api/report?' + q, { headers: { Origin: 'https://avimalhotra.com' } }), env);

// 1. Form validation
let r = await post({ company: 'X', email: 'bad' });
ok(r.status === 400, 'bad input is rejected: ' + (await r.json()).message);
r = await post({ company: COMPANY, email: 'avimalhotra28@gmail.com', website: 'duckduckbaby.in', competitors: 'FirstCry', questions: 'Where should I buy a premium stroller in India?' });
const started = await r.json();
ok(r.status === 202 && started.ok && started.id, 'report started: ' + JSON.stringify(started));
ok(r.headers.get('Access-Control-Allow-Origin') === 'https://avimalhotra.com', 'CORS allows avimalhotra.com');
ok(created && created.id === started.id && created.params.job.company === COMPANY, 'workflow created with the job');
ok(created.params.job.isOwner === false, "typing Avi's email alone does not skip the limits");
r = await post({ company: 'Another Co', email: 'a@b.co' });
ok(r.status === 429, 'second report while one runs is refused: ' + (await r.json()).message);
r = await get('id=' + started.id + '&format=json');
ok((await r.json()).status === 'running', 'status is running');

// 2. The whole workflow
const t0 = Date.now();
const wf = new mod.ReportWorkflow({}, env);
const out = await wf.run({ payload: { job: created.params.job } }, step);
console.log('workflow result:', JSON.stringify(out), '|', steps, 'steps,', dsCalls, 'DeepSeek calls,', searchCalls, 'searches,', kvWrites, 'KV writes,', Date.now() - t0, 'ms');
ok(maxCallsInStep <= 50, 'max network calls in one step: ' + maxCallsInStep + ' (free plan limit 50)');

// 3. The report
r = await get('id=' + started.id + '&format=json');
ok((await r.json()).status === 'done', 'status is done');
r = await get('id=' + started.id);
const html = await r.text();
ok(r.headers.get('Content-Type').startsWith('text/html') && html.includes('AI visibility score') && html.includes('Who AI recommends'), 'report page renders (' + html.length + ' bytes)');
ok(html.includes('https://avimalhotra.com/check/'), '"Check another company" points to the new form');
ok(!/undefined|NaN/.test(html.replace(/<script[\s\S]*?<\/script>/g, '')), 'no "undefined" or "NaN" in the page');
fs.writeFileSync(path.join(HERE, 'out-dashboard.html'), html);
const state = JSON.parse(kv.get('state'));
ok(!state.busy, 'busy lock cleared');
ok(state.reports[started.id] && !state.reports[started.id].data, 'state keeps only a small stub; the full report is under its own key');
ok(state.qsets && Object.keys(state.qsets).length === 1, 'question set cached for the category');
r = await post({ company: COMPANY, email: 'someone@else.com' });
const again = await r.json();
ok(again.id === started.id, 'same company again within 30 days opens the saved report');
r = await get('id=nope');
ok((await r.text()).includes('Report not found'), 'unknown id shows "Report not found"');
r = await post({ company: 'Owner Run', email: 'avimalhotra28@gmail.com', ownerKey: 'sekret' });
ok((await r.json()).ok && created.params.job.isOwner === true, 'the private OWNER_KEY skips the limits');
