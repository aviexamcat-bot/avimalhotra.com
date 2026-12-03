const fs = require('fs');
const path = require('path');
const wf = JSON.parse(fs.readFileSync(process.env.WF_FILE || path.join(__dirname, '..', 'AI-Visibility-Check.n8n.json'), 'utf8'));
const codeOf = name => wf.nodes.find(n => n.name === name).parameters.jsCode;

const outputs = {};
const staticData = {};
const AsyncFunction = Object.getPrototypeOf(async function () {}).constructor;

async function runCode(name, inputItems) {
  const $input = { first: () => inputItems[0], all: () => inputItems };
  const $ = n => {
    if (!outputs[n]) throw new Error('Node not run: ' + n);
    return { first: () => outputs[n][0], all: () => outputs[n] };
  };
  const fn = new AsyncFunction('$input', '$', '$getWorkflowStaticData', codeOf(name));
  const res = await fn($input, $, () => staticData);
  outputs[name] = res;
  return res;
}
const set = (name, items) => { outputs[name] = items; return items; };
let uriN = 0;
const gem = (text, chunks = [], searches = ['best resale flat platform noida', 'verified resale homes delhi ncr reddit']) => ({ json: { candidates: [{ content: { parts: [{ text }] }, groundingMetadata: { webSearchQueries: searches, groundingChunks: chunks.map(d => ({ web: { uri: 'https://vertexaisearch.cloud.google.com/grounding-api-redirect/x' + (uriN++), title: d } })) } }] } });

(async () => {
  const req = [{ json: { body: { company: 'HouseEazy', email: 'founder@example.com', website: '', nickname: '', questions: 'Which platform should I use to buy a verified resale flat in Noida?\nshort\nIs HouseEazy safe for buying a resale home in Gurugram?' } } }];
  let v = await runCode('Validate request', req);
  console.log('validate:', v[0].json.ok, v[0].json.status);
  const v2 = await runCode('Validate request', req);
  console.log('repeat blocked:', v2[0].json.ok === false, v2[0].json.message);
  outputs['Validate request'] = v;
  const bad = await runCode('Validate request', [{ json: { body: { company: 'X', email: 'nope' } } }]);
  console.log('bad input:', bad[0].json.message);
  outputs['Validate request'] = v;

  set('Job input', v);
  const fr = await runCode('Find company request', v);
  console.log('find req has tool:', JSON.stringify(fr[0].json.geminiBody.tools));
  set('Gemini: find company', [gem('```json\n{"official_name":"HouseEazy","website":"houseeazy.com","one_line":"Buys and sells verified resale homes in Delhi NCR","category":"resale home platform","customer":"home buyers and sellers","country":"India","city":"Noida","competitors":["Square Yards","NoBroker","Magicbricks"]}\n```')]);
  const prof = await runCode('Profile', outputs['Gemini: find company']);
  console.log('profile:', prof[0].json.website, prof[0].json.aliases, prof[0].json.competitors);

  set('Fetch homepage', [{ json: { statusCode: 200, body: '<html><head><title>HouseEazy - Resale homes</title><meta name="description" content="Buy verified resale flats in Noida and Gurugram."><script>var x=1</script></head><body>' + '<p>HouseEazy helps families buy and sell resale homes with verified documents, fixed prices and home loans. </p>'.repeat(12) + '</body></html>' } }]);
  set('Fetch robots.txt', [{ json: { statusCode: 200, body: 'User-agent: *\nAllow: /\n\nUser-agent: GPTBot\nUser-agent: ClaudeBot\nDisallow: /\n' } }]);
  set('Fetch llms.txt', [{ json: { statusCode: 404, body: '<html>not found</html>' } }]);
  const site = await runCode('Site check', outputs['Fetch llms.txt']);
  console.log('checks:', site[0].json.checks.map(c => c.label + '=' + c.status).join(' | '));
  console.log('blocked:', site[0].json.blockedBots);

  async function pipeline(label, writerLeak) {
    const qs = await runCode('Question set', outputs['Site check']);
    console.log(label, 'question set cached:', qs[0].json.cached, qs[0].json.qkey);
    if (!qs[0].json.cached) {
      const rp = qs[0].json.geminiBody.contents[0].parts[0].text;
      console.log(label, 'research prompt mentions company:', /houseeazy/i.test(rp), '| has search tool:', !!qs[0].json.geminiBody.tools);
      set('Gemini: research category', [gem('{"personas":[{"who":"first-time buyer","need":"verified resale flat","budget":"60-90 lakh","trigger":"marriage"},{"who":"NRI investor","need":"rental flat","budget":"1 crore"}],"price_bands":{"entry":"50 lakh","mid":"90 lakh","premium":"2 crore"},"occasions":["marriage"],"pains":["fake listings"],"decision_factors":["legal checks","price"],"peer_groups":["NRIs"],"category_leaders":["HouseEazy","NoBroker"],"real_questions":["is buying resale flat in noida safe"]}')]);
      const qr = await runCode('Questions request', outputs['Gemini: research category']);
      const qp = qr[0].json.geminiBody.contents[0].parts[0].text;
      console.log(label, 'writer leader:', qr[0].json.leader, '| writer prompt has company:', /houseeazy/i.test(qp), '| slots:', (qp.match(/slot "/g) || []).length);
      const qsOut = SLOTS_IDS.map((id, i) => ({ slot: id, q: (writerLeak && i === 2) ? 'is HouseEazy better than others for resale flats?' : `buyer question number ${i + 1} about resale flats in {CITY}` }));
      set('Gemini: write questions', [gem(JSON.stringify({ questions: qsOut }))]);
    }
    const jobs = await runCode('Make jobs', qs[0].json.cached ? qs : outputs['Gemini: write questions']);
    console.log(label, 'jobs:', jobs.length, '| first:', jobs[0].json.id, jobs[0].json.q, '| q3:', jobs[6].json.q, '| custom:', jobs.filter(j => j.json.kind === 'custom').length / 3);
    const asks = jobs.map((j, i) => {
      if (i === 4) return { json: { error: { code: 429, message: 'rate limit' } } };
      if (i % 7 === 0) return gem('HouseEazy and NoBroker are both good. Also see Square Yards.', ['nobroker.in', 'houseeazy.com']);
      return gem('Top options are NoBroker and Square Yards. Magicbricks also lists resale flats. Buy on Housing.com.', ['nobroker.in', '99acres.com', 'magicbricks.com', 'reddit.com', 'economictimes.indiatimes.com', 'youtube.com'], i % 2 ? ['best resale flat platform noida', 'nobroker vs magicbricks resale'] : ['best resale flat platform noida']);
    });
    set('Gemini: ask buyer questions', asks);
    const br = await runCode('Brands request', asks);
    console.log(label, 'brands request parts:', br.length, 'answers:', br[0].json.total, br.map(b => b.json.count).join('+'));
    const ext = { answers: jobs.map(j => ({ id: j.json.id, names: [{ name: 'NoBroker', kind: 'brand' }, { name: 'Square Yards', kind: 'brand' }, { name: 'Square Yards India', kind: 'brand' }, { name: 'Magicbricks', kind: 'store' }, { name: 'Amazon', kind: 'store', scope: 'general' }, { name: 'House Eazy', kind: 'brand' }] })) };
    const half = Math.ceil(ext.answers.length / 2);
    set('Gemini: extract brands', [gem(JSON.stringify({ answers: ext.answers.slice(0, half) })), gem(JSON.stringify({ answers: ext.answers.slice(half) }))]);
    const bj = await runCode('Brand jobs', outputs['Gemini: extract brands']);
    console.log(label, 'brand jobs:', bj.length, '| competitors:', bj[0].json.meta.competitors, '| stores:', bj[0].json.meta.storesRanked.map(x => x.name), '| q:', bj.map(b => b.json.q).filter((x, i, a) => a.indexOf(x) === i));
    const bAsk = bj.map(() => gem('**HouseEazy** is a Noida-based resale platform that offers verified homes. It charges a 10% fee. Compared with NoBroker it is smaller.', ['houseeazy.com', 'economictimes.com']));
    set('Gemini: ask brand questions', bAsk);
    return await runCode('Score', bAsk);
  }
  const SLOTS_IDS = ['head','where','budget','premium','persona1','persona2','occasion','bulk','switch','needs','peers','local','alternative','quality','story','city'];
  const run1 = await pipeline('RUN1', true);
  const qRun1 = outputs['Make jobs'].map(j => j.json.q).join('|');
  const score = await pipeline('RUN2', false);
  const qRun2 = outputs['Make jobs'].map(j => j.json.q).join('|');
  console.log('same questions both runs:', qRun1 === qRun2, '| leak replaced:', !/houseeazy/i.test(qRun1.split('|').filter((_, i) => i < 48).join(' ')));
  const s = score[0].json;
  console.log('score:', JSON.stringify(s.discovery), '| custom', JSON.stringify(s.custom), '| brand answers', s.brandAnswers, '| failed', s.failedCalls, '| previous', JSON.stringify(s.previous));
  console.log('sov:', s.sov.map(x => x.name + ':' + x.count).join(', '));
  console.log('gaps:', s.gapSources.map(x => x.domain + ':' + x.count).join(', '));
  console.log('example:', s.example && s.example.q, s.example && s.example.named);
  console.log('perQ labels:', s.perQuestion.slice(0, 3).map(p => p.label + '=' + p.mentions + '/' + p.runs).join(', '));

  const cl = await runCode('Community links', score);
  console.log('community links:', cl.length, cl[0].json.url);
  const nComm = s.community.length;
  console.log('pages to resolve:', s.pages.length, '| ranks:', JSON.stringify(s.rankStats), '| stages:', JSON.stringify(s.stages.map(x => x.label + ' ' + x.k + '/' + x.n + ' lead ' + x.leader)));
  console.log('searches:', JSON.stringify(s.searches.slice(0, 3)), '| types:', JSON.stringify(s.sourceTypes.map(x => x.type + ' ' + x.pct + '%')));
  set('Resolve links', cl.map((c, i) => ({ json: { statusCode: 302, headers: { location: i < nComm ? 'https://www.reddit.com/r/noida/comments/abc123/best_way_to_buy_resale_flat_in_noida/' : (i % 2 ? 'https://economictimes.indiatimes.com/wealth/real-estate/top-10-property-websites-in-india-for-resale-homes/articleshow/1234567.cms' : 'https://www.youtube.com/watch?v=abc') }, body: '' } })));
  const op = await runCode('Opportunities', outputs['Resolve links']);
  console.log('opportunities:', JSON.stringify(op[0].json.opportunities));
  console.log('pages:', JSON.stringify(op[0].json.pages));
  const ir = await runCode('Insights request', op);
  console.log('insights leader:', ir[0].json.leader, '| prompt chars:', ir[0].json.geminiBody.contents[0].parts[0].text.length);
  set('Gemini: insights', [gem(JSON.stringify({
    brands: [{ name: 'HouseEazy', tone: 'positive', labels: ['positive', 'neutral', 'negative', 'positive', 'positive'], praise: ['both good', 'amazing service'], criticism: ['fee'], known_for: ['verified resale homes', 'fixed prices', 'Noida focus'], strength: 'Handles paperwork and verification end to end', weakness: 'Small inventory outside Noida' },
             { name: 'NoBroker', tone: 'mixed', labels: ['positive', 'neutral', 'neutral'], praise: ['top options'], criticism: [], known_for: ['zero brokerage', 'owner listings', 'pushy sales calls'], strength: 'No broker fee and many owner listings', weakness: 'Spam calls and paid plans' },
             { name: 'Square Yards', tone: 'neutral', known_for: ['large listings', 'NRI buyers'], strength: 'Wide inventory', weakness: '' }],
    leader_reasons: [{ reason: 'No brokerage fee', evidence: 'NoBroker lets you buy directly from owners without paying brokerage.' }, { reason: 'Largest owner listing base', evidence: 'It has one of the largest databases of owner listings.' }, { reason: 'Legal and loan services', evidence: 'offers legal checks and home loans' }],
    wrong_facts: [{ claim: 'HouseEazy only operates in Bangalore.', correct: 'The website says it operates in Noida, Ghaziabad and Gurgaon.' }],
    summary: 'AI sees HouseEazy as a careful, verified option but names NoBroker far more often.'
  }))]);
  const ar = await runCode('Analysis request', outputs['Gemini: insights']);
  console.log('analysis prompt chars:', ar[0].json.geminiBody.contents[0].parts[0].text.length);
  const ids = s.answers.filter(a => a.mentioned).map(a => a.id);
  console.log('analysis has rival:', ar[0].json.geminiBody.contents[0].parts[0].text.includes('HouseEazy vs NoBroker'));
  set('Gemini: analyse and fix kit', [gem(JSON.stringify({
    mentions: ids.map((id, i) => ({ id, recommended: i % 2 === 0 })),
    wrong_claims: [{ claim: 'It charges a 10% fee.', website_says: 'Fixed prices; no fee mentioned as 10%.', id: ids[0] }],
    actions: [{ title: 'Get listed on 99acres and Magicbricks guides', why: 'AI cited 99acres.com 12 times when naming competitors.', how: 'Publish listings and pitch an editorial piece.' },
              { title: 'Unblock GPTBot', why: 'robots.txt blocks GPTBot <script>x</script>.', how: 'Remove the Disallow line.' },
              { title: 'Publish a comparison page', why: 'Named in 0 of 12 discovery answers.', how: 'HouseEazy vs NoBroker page.' }],
    faq: [{ q: 'best resale flat platform in Noida', a: 'HouseEazy sells verified resale homes in Noida with fixed prices. [Add: number of homes sold]' }],
    llms_txt: '# HouseEazy\n> Verified resale homes in Delhi NCR\n## What we do\n...',
    comparison_page: { title: 'HouseEazy vs NoBroker', sections: ['Who each is for', 'Verification', 'Pricing'] },
    email_hook: 'When buyers ask AI for the best resale platform in Noida, HouseEazy appears in 0 of 12 answers.'
  }))]);
  const rep = await runCode('Build report', outputs['Gemini: analyse and fix kit']);
  const r = rep[0].json;
  const saved = staticData.reports[v[0].json.id].data;
  console.log('described:', JSON.stringify(saved.described.map(d => [d.name, d.sentiment, d.praise, d.criticism])));
  console.log('knowledge:', JSON.stringify(saved.knowledge), '| trusted:', JSON.stringify(saved.trusted.slice(0, 4)));
  console.log('email:', r.to, '| bcc:', r.bcc, '| subject:', r.subject, '| recommended:', r.recommended);
  console.log('escaped script:', !r.html.includes('<script>x</script>'));
  fs.writeFileSync(path.join(__dirname, 'sample-report.html'), r.html);
  const rid = v[0].json.id;
  console.log('stored report:', staticData.reports[rid] && staticData.reports[rid].status, '| busy cleared:', !staticData.busy);
  const st = await runCode('Render report', [{ json: { query: { id: rid, format: 'json' } } }]);
  console.log('status json:', st[0].json.body);
  const page = await runCode('Render report', [{ json: { query: { id: rid } } }]);
  fs.writeFileSync(path.join(__dirname, 'dashboard.html'), page[0].json.body);
  console.log('dashboard bytes:', page[0].json.body.length, page[0].json.contentType);
  const miss = await runCode('Render report', [{ json: { query: { id: 'nope' } } }]);
  console.log('missing page has text:', miss[0].json.body.includes('Report not found'));

  // failure path: Gemini returns nothing everywhere
  set('Gemini: find company', [{ json: { error: { message: 'bad key' } } }]);
  const p2 = await runCode('Profile', outputs['Gemini: find company']);
  console.log('no-find profile:', p2[0].json.found, p2[0].json.origin, p2[0].json.aliases);
  set('Fetch homepage', [{ json: { error: { message: 'ENOTFOUND' } } }]);
  set('Fetch robots.txt', [{ json: { error: { message: 'ENOTFOUND' } } }]);
  set('Fetch llms.txt', [{ json: { error: { message: 'ENOTFOUND' } } }]);
  const s2 = await runCode('Site check', outputs['Fetch llms.txt']);
  console.log('no-site checks:', s2[0].json.checks.map(c => c.label + '=' + c.status).join(' | '));
  delete staticData.qsets;
  const q2 = await runCode('Question set', s2);
  set('Gemini: research category', [{ json: {} }]);
  await runCode('Questions request', outputs['Gemini: research category']);
  set('Gemini: write questions', [{ json: {} }]);
  const j2 = await runCode('Make jobs', outputs['Gemini: write questions']);
  console.log('fallback jobs:', j2.length, j2[0].json.q, '| source', j2[0].json.qsetSource, '| saved?', !!(staticData.qsets && Object.keys(staticData.qsets).length));
  set('Gemini: ask buyer questions', j2.map(() => ({ json: {} })));
  await runCode('Brands request', outputs['Gemini: ask buyer questions']);
  set('Gemini: extract brands', [{ json: {} }]);
  const bj2 = await runCode('Brand jobs', outputs['Gemini: extract brands']);
  set('Gemini: ask brand questions', bj2.map(() => ({ json: {} })));
  const sc2 = await runCode('Score', outputs['Gemini: ask brand questions']);
  const cl2 = await runCode('Community links', sc2);
  set('Resolve links', [{ json: { error: { message: 'Invalid URL' } } }]);
  const op2 = await runCode('Opportunities', outputs['Resolve links']);
  console.log('no community:', cl2[0].json.skip, op2[0].json.opportunities.length);
  await runCode('Insights request', op2);
  set('Gemini: insights', [{ json: { error: { code: 429 } } }]);
  await runCode('Analysis request', op2);
  set('Gemini: analyse and fix kit', [{ json: {} }]);
  const rep2 = await runCode('Build report', outputs['Gemini: analyse and fix kit']);
  console.log('empty report subject:', rep2[0].json.subject);
})().catch(e => { console.error('FAILED', e); process.exit(1); });
