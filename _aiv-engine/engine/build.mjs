// Turns the n8n Code-node files in engine/src into one ES module the Cloudflare Worker can import.
// Cloudflare Workers cannot run code from strings (no eval / new Function), so every step is
// written out as a real function here. The step code itself is unchanged from the n8n build,
// except for the small, listed text replacements below.
import fs from 'node:fs';
import path from 'node:path';
import url from 'node:url';

const HERE = path.dirname(url.fileURLToPath(import.meta.url));
const SRC = path.join(HERE, 'src');
const OUT = process.env.OUT || path.join(HERE, '..', 'worker', 'src', 'nodes.gen.js');
const read = f => fs.readFileSync(path.join(SRC, f), 'utf8');

const helpers = read('helpers.js');
const aiready = read('04b_ai_readiness.js');
const dsCommon = read('ds/ds_common.js');
// Not a secret: there is no public job endpoint any more. The value only has to match between two steps.
const JOB_SECRET = 'internal-job';
const FORM_URL = process.env.FORM_URL || 'https://avimalhotra.com/check/';

// Same wording swaps the n8n DeepSeek build made (build.py, DS_REPL), plus the new page addresses.
const REPL = [
  ["MODEL: 'gemini-3.8-flash'", "MODEL: 'deepseek-flash'"],
  ['until: now + 15 * 60000', 'until: now + 30 * 60000'],
  ['Use Google Search to', 'Use web search to'],
  ["platform: 'Gemini'", "platform: 'DeepSeek'"],
  ['an AI assistant with live Google Search (Google Gemini)', 'an AI assistant with live web search (DeepSeek with live web search)'],
  ['AI ran these Google searches', 'AI ran these web searches'],
  ['to Gemini with Google Search via its API', 'to DeepSeek with live web search via its API'],
  ['Gemini ${s.example.named.length', 'AI ${s.example.named.length'],
  ['the Gemini API key or billing, a rate limit, or the spend cap', 'the DeepSeek API key or balance, a rate limit, or the search API'],
  ["const PAGE = '/webhook/ai-visibility';", `const PAGE = '${FORM_URL}';`],
  // Anyone can type Avi's email into the form, so the email alone no longer skips the limits.
  // The Worker sets __owner only when the request carries the private OWNER_KEY.
  ['const isOwner = email === CONFIG.OWNER_EMAIL;', 'const isOwner = email === CONFIG.OWNER_EMAIL && b.__owner === true;'],
  ['Open the failed execution in n8n to see the error', 'Open the Cloudflare dashboard (Workers, aiv-check, Logs) to see the error'],
];

function code(fname, repl = {}) {
  const base = fname.startsWith('ds_') ? path.join('ds', fname) : fname;
  let t = read(base)
    .replace('/*HELPERS*/', helpers)
    .replace('/*AIREADY*/', aiready)
    .replace('/*DSCOMMON*/', dsCommon)
    .split('__JOB_SECRET__').join(JOB_SECRET);
  for (const [a, b] of Object.entries(repl)) t = t.split(a).join(b);
  for (const [a, b] of REPL) t = t.split(a).join(b);
  return t;
}

// Every step that the workflow runs as code, by its n8n node name.
const CODE_NODES = [
  ['Validate request', '01_validate.js'],
  ['Job input', '00_job_input.js'],
  ['Find company request', '02_find_request.js'],
  ['Profile', '03_profile.js'],
  ['Site check', '04_site_check.js'],
  ['Question set', '05_question_set.js'],
  ['Questions request', '05_questions_request.js'],
  ['Make jobs', '06_make_jobs.js'],
  ['Brands request', '06b_brands_request.js'],
  ['Brand jobs', '06c_brand_jobs.js'],
  ['Score', '07_score.js'],
  ['Community links', '07b_community_links.js'],
  ['Opportunities', '07c_opportunities.js'],
  ['Insights request', '07d_insights_request.js'],
  ['Analysis request', '08_analysis_request.js'],
  ['Build report', '09_build_report.js'],
  ['Render report', process.env.RENDER_V1 ? '10_render_report.js' : '10_render_report_v2.js'],
];

// The AI calls. "Grounded" ones search the web first (plan, search, answer); the rest are one plain call.
export const AI_NODES = [
  ['Gemini: find company', true],
  ['Gemini: research category', true],
  ['Gemini: write questions', false],
  ['Gemini: ask buyer questions', true],
  ['Gemini: extract brands', false],
  ['Gemini: ask brand questions', true],
  ['Gemini: insights', false],
  ['Gemini: analyse and fix kit', false],
];

export function chainNames(name, grounded) {
  const short = name.replace('Gemini: ', '');
  return grounded
    ? { plan: `DS: ${short} · plan`, writeQ: `DS: ${short} · write searches`, list: `DS: ${short} · search list`, web: `DS: ${short} · web search`, req: `DS: ${short} · answer request`, ans: `DS: ${short} · answer`, out: name }
    : { req: `DS: ${short} · request`, ans: `DS: ${short} · call`, out: name };
}

const fns = [];
const add = (name, src) => fns.push(`NODES[${JSON.stringify(name)}] = async function ($input, $, $getWorkflowStaticData) {\n${src}\n};`);
for (const [name, f] of CODE_NODES) add(name, code(f));
for (const [name, grounded] of AI_NODES) {
  const c = chainNames(name, grounded);
  if (grounded) {
    add(c.plan, code('ds_plan.js'));
    add(c.list, code('ds_search_list.js', { __PLAN__: c.plan }));
    add(c.req, code('ds_answer_request.js', { __PLAN__: c.plan, __LIST__: c.list }));
  } else {
    add(c.req, code('ds_request.js'));
  }
  add(c.out, code('ds_adapter.js', { __REQ__: c.req }));
}

const header = `// GENERATED by engine/build.mjs from engine/src. Do not edit by hand: edit engine/src and run \`node engine/build.mjs\`.
/* eslint-disable */
export const JOB_SECRET = ${JSON.stringify(JOB_SECRET)};
export const AI_NODES = ${JSON.stringify(AI_NODES)};
export const NODES = {};
`;
fs.mkdirSync(path.dirname(OUT), { recursive: true });
fs.writeFileSync(OUT, header + fns.join('\n\n') + '\n');
// Check every placeholder was filled.
const out = fs.readFileSync(OUT, 'utf8');
for (const p of ['/*HELPERS*/', '/*AIREADY*/', '/*DSCOMMON*/', '__PLAN__', '__LIST__', '__REQ__', '__JOB_SECRET__', '/webhook/']) {
  if (out.includes(p)) { console.error('Unfilled placeholder left in output:', p); process.exit(1); }
}
console.log('wrote', OUT, fns.length, 'steps,', Math.round(out.length / 1024), 'KB');
