// Peer competitors: big marketplaces are kept out of the rival list; founder-named competitors come first.
const fs = require('fs');
const wf = JSON.parse(fs.readFileSync(process.env.WF_FILE || '/tmp/ds.json', 'utf8'));
const codeOf = name => wf.nodes.find(n => n.name === name).parameters.jsCode;
const AsyncFunction = Object.getPrototypeOf(async function () {}).constructor;
const ok = (c, m) => { if (!c) { console.log('FAIL', m); process.exitCode = 1; } else console.log('ok  ', m); };
async function brandJobs(prof, answers) {
  const outputs = {
    'Job input': [{ json: { config: { RUNS_PER_QUESTION: 3, MODEL: 'm' } } }],
    'Profile': [{ json: Object.assign({ name: 'DuckDuckBaby', aliasKeys: ['duckduckbaby'], userCompetitors: [], platform: false, retailer: true, category: 'baby products', country: 'India', b2b: false }, prof) }],
  };
  const $ = n => ({ first: () => outputs[n][0], all: () => outputs[n] });
  const item = { json: { candidates: [{ content: { parts: [{ text: JSON.stringify({ answers }) }] } }] } };
  const res = await new AsyncFunction('$input', '$', '$getWorkflowStaticData', codeOf('Brand jobs'))({ first: () => item, all: () => [item] }, $, () => ({}));
  return res[0].json.meta;
}
const N = (name, kind, scope) => ({ name, kind, scope });
(async () => {
  const ans = [];
  for (let i = 0; i < 10; i++) ans.push({ id: 'd' + i + 'r1', names: [N('Amazon', 'store', 'specialist'), N('Flipkart', 'store', 'general'), ...(i < 6 ? [N('FirstCry', 'store', 'specialist')] : []), ...(i < 3 ? [N('AllThingsBaby', 'store', 'specialist')] : []), ...(i < 4 ? [N('Myntra', 'store', 'general')] : []), N('Pampers', 'brand', 'specialist')] });
  ans.push({ id: 'd99r1', names: [N('Hopscotch', 'store', 'specialist')] });
  let m = await brandJobs({}, ans);
  ok(m.rival === 'FirstCry', 'rival is the top specialist, not Amazon: ' + m.rival);
  ok(!m.competitors.includes('Amazon') && !m.competitors.includes('Flipkart') && !m.competitors.includes('Myntra'), 'marketplaces left out: ' + m.competitors.join(', '));
  ok(m.generalists.names.map(x => x.name).join() === 'Amazon,Flipkart,Myntra' && m.generalists.answers === 10 && m.generalists.of === 11, 'marketplace line: ' + JSON.stringify(m.generalists));
  ok(m.peersOnly === true, 'peersOnly flag');
  m = await brandJobs({ userCompetitors: ['Mothercare'] }, ans);
  ok(m.competitors[0] === 'Mothercare' && m.rival === 'Mothercare' && m.competitors[1] === 'FirstCry', 'founder-named competitor comes first: ' + m.competitors.join(', '));
  m = await brandJobs({}, ans.slice(6, 10).map(a => ({ id: a.id, names: a.names.filter(n => ['Amazon', 'Flipkart'].includes(n.name)) })));
  ok(m.rival === 'Amazon' && m.peersOnly === false, 'no specialists at all: falls back to everyone, rival ' + m.rival);
  m = await brandJobs({ name: 'Flipkart', aliasKeys: ['flipkart'] }, ans);
  ok(m.competitors.includes('Amazon') && !m.competitors.includes('Pampers'), 'a marketplace checking itself still competes with marketplaces: ' + m.competitors.join(', '));
  m = await brandJobs({ retailer: false, platform: true }, ans);
  ok(m.rival === 'FirstCry' && !m.competitors.includes('Pampers'), 'platform: compares with stores, not product brands: ' + m.competitors.join(', '));
  ok(m.generalists.kind === 'store' && !m.generalists.names.some(x => x.name === 'Pampers'), 'platform: marketplace line lists stores only');
  m = await brandJobs({ retailer: false }, [{ id: 'd1r1', names: [N('Philips', 'brand', 'general'), N('Mee Mee', 'brand', 'specialist'), N('Amazon', 'store', 'general')] }, { id: 'd2r1', names: [N('Philips', 'brand', 'general')] }]);
  ok(m.rival === 'Mee Mee' && !m.competitors.includes('Philips') && m.generalists.kind === 'brand' && m.generalists.names[0].name === 'Philips', 'brand mode: multi-category brand left out and labelled as a brand: ' + m.competitors.join(', '));
})();
