/*HELPERS*/
const v = $('Job input').first().json;
const prof = $('Profile').first().json;
const site = $('Site check').first().json;
const s = $('Score').first().json;
const a = parseJson(geminiText($input.first().json)) || {};
const C = v.config;
const D = s.discovery;

const recIds = new Set((Array.isArray(a.mentions) ? a.mentions : []).filter(m => m && m.recommended).map(m => m.id));
const recommended = s.answers.filter(x => x.kind === 'discovery' && x.mentioned && recIds.has(x.id)).length;
// The insights call is the main source for how AI describes brands and what it gets wrong.
let ins = {};
try { ins = parseJson(geminiText($('Gemini: insights').first().json)) || {}; } catch (e) { ins = {}; }
const insWrong = (Array.isArray(ins.wrong_facts) ? ins.wrong_facts : []).filter(w => w && w.claim && w.correct)
  .map(w => ({ claim: String(w.claim).slice(0, 300), website_says: String(w.correct).slice(0, 300) }));
const wrong = (insWrong.length ? insWrong : (Array.isArray(a.wrong_claims) ? a.wrong_claims : []).filter(w => w && w.claim)).slice(0, 5);
const TONES = ['positive', 'mixed', 'neutral', 'negative'];
// Sentiment score from AI's own sentences: each quote is labelled, the score is 50 plus half the net share of positive over negative.
// Praise and criticism words are kept only if they really appear in what AI said.
const quoted = Array.isArray(safeNode('Insights request').quoted) ? safeNode('Insights request').quoted : [];
const quotesOf = name => { const q = quoted.find(x => norm(x.name) === norm(name)); return q ? q.said : []; };
const tally = (b, said) => {
  const labels = (Array.isArray(b.labels) ? b.labels : []).slice(0, said.length).map(x => String(x).toLowerCase());
  const pos = labels.filter(x => x === 'positive').length, neg = labels.filter(x => x === 'negative').length;
  const n = labels.length;
  return { pos, neg, neu: n - pos - neg, n, score: n ? Math.round(50 + 50 * (pos - neg) / n) : null };
};
const inText = (arr, said) => { const all = norm(said.join(' ')); return (Array.isArray(arr) ? arr : []).map(x => String(x).trim()).filter(x => x && x.length <= 40 && all.includes(norm(x)))
  .filter((x, i, a) => a.findIndex(y => norm(y) === norm(x)) === i).slice(0, 4); };
const described = (Array.isArray(ins.brands) ? ins.brands : []).filter(b => b && b.name).slice(0, 5).map((b, i) => ({
  ...(said => ({ sentiment: tally(b, said), praise: inText(b.praise, said), criticism: inText(b.criticism, said) }))(quotesOf(b.name).length ? quotesOf(b.name) : ((quoted[i] || {}).said || [])),
  name: String(b.name).slice(0, 60), tone: TONES.includes(b.tone) ? b.tone : 'neutral',
  known_for: (Array.isArray(b.known_for) ? b.known_for : []).map(x => String(x).slice(0, 50)).slice(0, 3),
  strength: String(b.strength || '').slice(0, 140), weakness: String(b.weakness || '').slice(0, 140),
  isBrand: hasAlias(String(b.name), prof.aliasKeys)
}));
const leaderReasons = (Array.isArray(ins.leader_reasons) ? ins.leader_reasons : []).filter(x => x && x.reason).slice(0, 3)
  .map(x => ({ reason: String(x.reason).slice(0, 90), evidence: String(x.evidence || '').slice(0, 200) }));
const insLeader = safeNode('Insights request').leader || '';
const actions = (Array.isArray(a.actions) ? a.actions : []).filter(x => x && x.title).slice(0, 3);
const faq = (Array.isArray(a.faq) ? a.faq : []).filter(x => x && x.q && x.a).slice(0, 5);
const llms = typeof a.llms_txt === 'string' ? a.llms_txt : '';
const cmp = a.comparison_page && Array.isArray(a.comparison_page.sections) ? a.comparison_page : null;
const hook = typeof a.email_hook === 'string' ? a.email_hook : '';

const date = new Date().toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Asia/Kolkata' });
const ink = '#1f2328', muted = '#5f6368', line = '#e3e3e0', soft = '#f6f6f3', accent = '#0f6e56', bad = '#a32d2d', warn = '#854f0b';
const H = t => `<h2 style="font-size:17px;font-weight:600;color:${ink};margin:32px 0 10px">${esc(t)}</h2>`;
const P = (t, st = '') => `<p style="font-size:14px;line-height:1.6;color:${ink};margin:0 0 10px;${st}">${t}</p>`;
const td = (t, st = '') => `<td style="padding:8px 8px 8px 0;border-top:1px solid ${line};font-size:13px;color:${ink};vertical-align:top;${st}">${t}</td>`;
const plain = t => String(t || '').replace(/^\s*(-{3,}|\d+\.|[-*•])\s+/gm, '').replace(/[*#_`>|]/g, '').replace(/-{3,}/g, ' ').replace(/\s+/g, ' ').trim();
const gist = t => { const p = plain(t); if (p.length <= 260) return p; const cut = p.slice(0, 260); const dot = cut.lastIndexOf('. '); return (dot > 120 ? cut.slice(0, dot + 1) : cut + '…'); };

const maxSov = Math.max(1, ...s.sov.map(x => x.count));
const sovRows = s.sov.map(x => `
  <tr>
    <td style="padding:5px 10px 5px 0;font-size:13px;color:${ink};white-space:nowrap;${x.isBrand ? 'font-weight:600' : ''}">${esc(x.name)}</td>
    <td style="padding:5px 0;width:100%"><div style="background:${x.isBrand ? accent : '#b4b2a9'};height:12px;border-radius:3px;width:${Math.max(2, Math.round((x.count / maxSov) * 100))}%"></div></td>
    <td style="padding:5px 0 5px 10px;font-size:13px;color:${muted};white-space:nowrap">${x.count} / ${D.n}</td>
  </tr>`).join('');
const stores = s.storesRanked.slice(0, 5).map(x => `${esc(x.name)} (${x.count})`).join(', ');

const qRow = p => `<tr>
  ${td(esc(p.label), `color:${muted};white-space:nowrap;font-size:12px`)}
  ${td(esc(p.q))}
  ${td(`${p.mentions} / ${p.runs}`, `white-space:nowrap;font-weight:600;color:${p.mentions ? accent : bad}`)}
  ${td(p.named.length ? (p.mentions ? 'Also: ' : '') + esc(p.named.join(', ')) : '', `font-size:12px;color:${muted}`)}
</tr>`;
const discRows = s.perQuestion.filter(p => p.kind === 'discovery').map(qRow).join('');
const custRows = s.perQuestion.filter(p => p.kind === 'custom').map(qRow).join('');
const brandRows = s.perQuestion.filter(p => p.kind === 'brand').map(p => {
  const first = s.answers.find(x => x.qid === p.qid && x.ok);
  return `<tr>${td(`<b>${esc(p.q)}</b><br><span style="color:${muted}">${esc(first ? gist(first.text) : 'No answer came back.')}</span>`)}</tr>`;
}).join('');

const badge = st => {
  const map = { pass: ['Pass', accent, '#e1f5ee'], fail: ['Fix', bad, '#fcebeb'], unknown: ['Check', warn, '#faeeda'] };
  const [t, c, bg] = map[st] || map.unknown;
  return `<span style="display:inline-block;font-size:11px;font-weight:600;color:${c};background:${bg};border-radius:4px;padding:2px 7px">${t}</span>`;
};
const checkRows = site.checks.map(c => `
  <tr>
    <td style="padding:8px 10px 8px 0;border-top:1px solid ${line};white-space:nowrap;vertical-align:top">${badge(c.status)}</td>
    <td style="padding:8px 0;border-top:1px solid ${line};font-size:13px;color:${ink}"><b>${esc(c.label)}</b><br><span style="color:${muted}">${esc(c.detail)}</span></td>
  </tr>`).join('');

const srcList = (s.gapSources.length ? s.gapSources : s.topSources).slice(0, 8)
  .map(x => `<li style="font-size:13px;color:${ink};margin:0 0 4px">${esc(x.domain)} <span style="color:${muted}">(cited ${x.count} ${x.count === 1 ? 'time' : 'times'})</span></li>`).join('');

const catLine = `${esc(prof.category || 'Category not identified')} · ${esc(prof.country)}`;
let headline;
if (!D.n) headline = `We could not collect AI answers for ${esc(prof.name)} this time.`;
else if (D.k === 0) headline = `Buyers asked AI ${D.questions} standard questions about ${esc(prof.category || 'this category')}, 3 times each. ${esc(prof.name)} was not named in any of the ${D.n} answers.`;
else headline = `Buyers asked AI ${D.questions} standard questions about ${esc(prof.category || 'this category')}, 3 times each. ${esc(prof.name)} was named in ${D.k} of ${D.n} answers and recommended in ${recommended}.`;
const prevLine = s.previous ? P(`Last check on ${esc(s.previous.at)}: ${Math.round(s.previous.k / s.previous.n * 100)}% (${s.previous.k} of ${s.previous.n}).`, `font-size:13px;color:${muted};margin:8px 0 0`) : '';

const exampleLine = s.example
  ? P(`For example, when a buyer asks <b>"${esc(s.example.q)}"</b>, Gemini ${s.example.named.length ? 'names <b>' + esc(s.example.named.join(', ')) + '</b>' : 'gives an answer'} and does not mention ${esc(prof.name)}.`)
  : '';

const html = `<!doctype html><html><body style="margin:0;background:${soft}">
<div style="max-width:680px;margin:0 auto;background:#ffffff;padding:32px 28px;font-family:-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif">
  <div style="font-size:12px;color:${muted};letter-spacing:.3px">AI VISIBILITY REPORT · ${esc(date)}</div>
  <h1 style="font-size:24px;line-height:1.3;color:${ink};margin:6px 0 2px;font-weight:700">${esc(prof.name)}</h1>
  <div style="font-size:13px;color:${muted};margin:0 0 16px">${catLine}</div>
  <div style="background:${soft};border:1px solid ${line};border-radius:10px;padding:18px 20px">
    <div style="font-size:40px;font-weight:700;color:${D.k ? accent : bad};line-height:1">${D.rate}%</div>
    <div style="font-size:13px;color:${muted};margin:4px 0 10px">of AI answers to buyer questions named the company · likely range ${D.range[0]} to ${D.range[1]}%</div>
    ${P(headline, 'margin:0')}
    ${prevLine}
  </div>
  ${exampleLine ? '<div style="margin-top:14px">' + exampleLine + '</div>' : ''}

  ${H('Who AI recommends instead')}
  <table style="width:100%;border-collapse:collapse">${sovRows}</table>
  ${stores ? P(`Stores AI sends buyers to: ${stores}`, `font-size:13px;color:${muted};margin-top:10px`) : ''}

  ${H('The buyer questions')}
  ${P(`The same ${D.questions} questions are used for every company in this category. They come from how buyers ask on Reddit, Quora and forums, not from your website, and none of them contains your name.`, `color:${muted}`)}
  <table style="width:100%;border-collapse:collapse">${discRows}</table>

  ${custRows ? H('Your own questions') + `<table style="width:100%;border-collapse:collapse">${custRows}</table>` : ''}

  ${H('When buyers ask about you by name')}
  <table style="width:100%;border-collapse:collapse">${brandRows}</table>
  ${wrong.length ? `<div style="font-size:14px;font-weight:600;color:${bad};margin:16px 0 8px">What AI gets wrong about you</div>` + wrong.map(w => P(`<b>AI said:</b> ${esc(w.claim)}<br><span style="color:${muted}"><b>Your website says:</b> ${esc(w.website_says)}</span>`)).join('') : ''}

  ${H('Sites AI reads when it recommends others')}
  ${P('These are the websites AI used to build its answers. Getting listed, reviewed or written about here is the fastest way to start appearing.', `color:${muted}`)}
  <ul style="margin:0 0 0 18px;padding:0">${srcList || `<li style="font-size:13px;color:${muted}">No sources were returned.</li>`}</ul>

  ${H('Website check')}
  <table style="width:100%;border-collapse:collapse">${checkRows}</table>

  ${actions.length ? H('Your 3 next moves') + actions.map((x, i) => `
    <div style="border:1px solid ${line};border-radius:10px;padding:14px 16px;margin:0 0 10px">
      <div style="font-size:14px;font-weight:600;color:${ink}">${i + 1}. ${esc(x.title)}</div>
      ${P(esc(x.why), `color:${muted};margin:6px 0 4px`)}
      ${P(esc(x.how), 'margin:0')}
    </div>`).join('') : ''}

  ${H('Fix kit: ready to use')}
  ${faq.length ? `<div style="font-size:14px;font-weight:600;color:${ink};margin:6px 0 8px">FAQ answers for your website</div>` + faq.map(f => P(`<b>${esc(f.q)}</b><br>${esc(f.a)}`)).join('') : ''}
  ${llms ? `<div style="font-size:14px;font-weight:600;color:${ink};margin:18px 0 8px">Draft llms.txt (upload to ${esc(prof.origin && prof.found ? prof.origin : 'your site')}/llms.txt)</div>
  <pre style="white-space:pre-wrap;font-size:12px;line-height:1.5;background:${soft};border:1px solid ${line};border-radius:8px;padding:12px;color:${ink};margin:0">${esc(llms)}</pre>` : ''}
  ${cmp ? `<div style="font-size:14px;font-weight:600;color:${ink};margin:18px 0 8px">Comparison page outline: ${esc(cmp.title || '')}</div><ol style="margin:0 0 0 18px;padding:0">${cmp.sections.map(x => `<li style="font-size:13px;color:${ink};margin:0 0 4px">${esc(x)}</li>`).join('')}</ol>` : ''}

  <div style="border-top:1px solid ${line};margin-top:32px;padding-top:14px">
    ${P(`How this was measured: ${D.questions} standard buyer questions for ${esc(prof.category || 'this category')} in ${esc(prof.country)}, each asked ${C.RUNS_PER_QUESTION} times to Gemini with Google Search via its API on ${esc(date)}. The score counts only these questions. The ${BRAND_SLOTS.length} questions that name you are shown separately because they always mention you. ${D.steadyCount} of ${D.questions} questions gave the same result in every run. The likely range is a 95% confidence interval. ${s.failedCalls ? s.failedCalls + (s.failedCalls === 1 ? ' call' : ' calls') + ' failed and ' + (s.failedCalls === 1 ? 'is' : 'are') + ' excluded. ' : ''}AI answers change between runs and over time, so the percentage matters, not any single answer.`, `font-size:12px;color:${muted}`)}
    ${P(`Made by ${esc(C.OWNER_NAME)} · <a href="https://${esc(C.OWNER_SITE)}" style="color:${accent}">${esc(C.OWNER_SITE)}</a> · Reply to this email to talk about fixing it.`, `font-size:12px;color:${muted}`)}
  </div>
</div></body></html>`;

// ---- Save the report so the website can show it ----
const store = getStore();
const oppNode = safeNode('Opportunities');
const opp = oppNode.opportunities || [];
const pagesToGet = oppNode.pages || [];
const checksPass = site.checks.filter(c => c.status === 'pass').length;
const ready = site.audit ? site.audit.score : (site.checks.length ? Math.round(checksPass / site.checks.length * 100) : 0);
const brandAns = s.answers.filter(x => x.kind === 'brand' && x.ok);
const recog = !brandAns.length ? 0 : a.recognised === false ? 0 : a.recognised === true ? 100 : 50;
const scoreTotal = Math.round(0.6 * D.rate + 0.2 * ready + 0.2 * recog);
const sovSum = s.sov.reduce((n, x) => n + x.count, 0);
const srcSum = s.topSources.reduce((n, x) => n + x.count, 0);
const won = s.perQuestion.filter(p => p.kind === 'discovery' && p.mentions > 0).length;
const rep = {
  v: 1, id: v.id, name: prof.name, website: prof.website, category: prof.category, market: prof.market || prof.country,
  date, model: C.MODEL, runs: C.RUNS_PER_QUESTION,
  score: { total: scoreTotal, visibility: D.rate, ready, recog, recognised: a.recognised },
  D, recommended, won, wonOf: D.questions, citations: s.citations,
  shareOfVoice: sovSum ? Math.round((s.sov.find(x => x.isBrand) || { count: 0 }).count / sovSum * 100) : 0,
  history: (s.history || []).map(h => ({ at: h.at, pct: h.n ? Math.round(h.k / h.n * 100) : 0 })),
  marketplaces: s.generalists && s.generalists.names && s.generalists.names.length ? s.generalists : null,
  sov: s.sov.map(x => ({ name: x.name, count: x.count, isBrand: x.isBrand, pct: sovSum ? Math.round(x.count / sovSum * 100) : 0 })),
  stores: s.storesRanked.slice(0, 5).map(x => ({ name: x.name, count: x.count })),
  sources: s.topSources.slice(0, 6).map(x => ({ domain: x.domain, count: x.count, pct: srcSum ? Math.round(x.count / srcSum * 100) : 0 })),
  example: s.example ? { q: s.example.q, named: s.example.named } : null,
  questions: s.perQuestion.filter(p => p.kind !== 'brand').map(p => ({ kind: p.kind, label: p.label, q: p.q, mentions: p.mentions, runs: p.runs, named: p.named })),
  byName: s.perQuestion.filter(p => p.kind === 'brand').map(p => { const f = s.answers.find(x => x.qid === p.qid && x.ok); return { q: p.q, gist: f ? gist(f.text) : '' }; }),
  opportunities: opp, pages: pagesToGet,
  ranks: s.rankStats || [], stages: s.stages || [], searches: s.searches || [], searchTotal: s.searchTotal || 0, sourceTypes: s.sourceTypes || [],
  trusted: s.trusted || [], knowledge: s.knowledge || null, audit: site.audit || null, blockedBots: site.blockedBots || [],
  described, leader: insLeader, leaderReasons, insightSummary: String(ins.summary || '').slice(0, 300),
  lost: s.perQuestion.filter(p => p.kind === 'discovery' && p.mentions === 0).slice(0, 3).map(p => ({ q: p.q, named: p.named })),
  wrong, actions, faq, llms, cmp, checks: site.checks, failedCalls: s.failedCalls, unsourced: s.unsourced || 0, steady: D.steadyCount
};
const saveReport = (status, data) => {
  if (!store) return;
  store.reports = store.reports || {};
  store.reports[v.id] = Object.assign({ status, at: Date.now(), company: prof.name }, data || {});
  if (status === 'done') { store.latest = store.latest || {}; store.latest[v.key || norm(v.company)] = v.id; }
  const keep = Object.entries(store.reports).sort((x, y) => (y[1].at || 0) - (x[1].at || 0)).slice(0, 30);
  store.reports = Object.fromEntries(keep);
  store.busy = null;
};

const expected = s.answers.length;
if (s.total < Math.ceil(expected / 2)) {
  const failHtml = `<div style="font-family:Arial,sans-serif;font-size:14px;line-height:1.6">
    <p><b>The AI visibility run for ${esc(prof.name)} did not complete.</b> Only ${s.total} of ${expected} AI calls returned an answer, so no report was sent to ${esc(v.email)}.</p>
    <p>Most likely causes: the DeepSeek API key or balance, a rate limit, or a Cloudflare plan limit. Open Cloudflare, Workflows, aiv-report, find this run and read the failed step, fix it, then run it again.</p></div>`;
  saveReport('failed', { message: `Only ${s.total} of ${expected} AI calls returned an answer.` });
  return [{ json: { to: C.OWNER_EMAIL, bcc: '', from: C.OWNER_EMAIL, subject: `Run failed: ${prof.name} (requested by ${v.email})`, html: failHtml, hook: '', rate: 0, mentions: 0, total: s.total, recommended: 0 } }];
}

saveReport('done', { data: rep });
const subject = `${prof.name}: named in ${D.k} of ${D.n} AI answers to buyer questions`;
const to = C.SEND_TO_REQUESTER ? v.email : C.OWNER_EMAIL;
const bcc = to === C.OWNER_EMAIL ? '' : C.OWNER_EMAIL;
return [{ json: { to, bcc, from: C.OWNER_EMAIL, subject, html, hook, rate: D.rate, mentions: D.k, total: D.n, recommended } }];
