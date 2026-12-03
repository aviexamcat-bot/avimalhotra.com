/*HELPERS*/
// Serves a saved report as a dashboard page, or its status as JSON for the form page.
const req = $input.first().json || {};
const q = req.query || {};
const id = String(q.id || '').replace(/[^a-z0-9]/gi, '').slice(0, 40);
const store = getStore() || {};
const entry = id && store.reports ? store.reports[id] : null;
const PAGE = '/webhook/ai-visibility';
const status = !entry ? 'missing' : entry.status;
const ageMin = entry ? Math.round((Date.now() - (entry.at || 0)) / 60000) : 0;

if (q.format === 'json') {
  return [{ json: { contentType: 'application/json', body: JSON.stringify({ status: status === 'running' && ageMin > 20 ? 'stuck' : status }) } }];
}

const fonts = '<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin><link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&display=swap" rel="stylesheet">';
const base = `
:root{--bg:#f3f2fa;--card:#fff;--line:#ecebf4;--ink:#16151f;--muted:#5f5d70;--faint:#6f6d80;--accent:#5b4cf5;--accent-soft:#eeecfe;--lav:#d9d5fb;--good:#157a4b;--good-soft:#e3f4ea;--bad:#b4342b;--bad-soft:#fcebe9;--warn:#8a5a0f;--warn-soft:#fbf1de}
*{box-sizing:border-box}html,body{margin:0}
body{font-family:Inter,-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif;background:linear-gradient(180deg,#f6f5fc 0%,#efeef9 100%);color:var(--ink);-webkit-font-smoothing:antialiased;font-size:14px;line-height:1.5}
a{color:var(--accent);text-decoration:none}a:hover{text-decoration:underline}
.wrap{max-width:1240px;margin:0 auto;padding:28px 20px 60px}
.card{background:var(--card);border:1px solid var(--line);border-radius:18px;box-shadow:0 1px 2px rgba(22,21,31,.03),0 8px 24px rgba(91,76,245,.04);padding:22px}
h2{font-size:16px;font-weight:600;margin:0;letter-spacing:-.01em}
.muted{color:var(--muted)}.faint{color:var(--faint)}
.btn{display:inline-flex;align-items:center;gap:8px;border-radius:10px;padding:10px 16px;font-weight:500;font-size:14px;border:1px solid var(--line);background:#fff;color:var(--ink);cursor:pointer;text-decoration:none!important}
.btn.dark{background:#141320;color:#fff;border-color:#141320}.btn.purple{background:var(--accent);border-color:var(--accent);color:#fff}
.btn.sm{padding:5px 11px;font-size:13px;border-radius:8px}
`;
const shell = (title, inner, extraHead = '') => `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)}</title>${fonts}${extraHead}<style>${base}${css}</style></head><body>${inner}</body></html>`;
let css = '';

if (status !== 'done') {
  css = `.center{min-height:100vh;display:flex;align-items:center;justify-content:center;padding:20px}.box{max-width:520px;text-align:center}.spin{width:44px;height:44px;border-radius:50%;border:4px solid var(--accent-soft);border-top-color:var(--accent);animation:s 1s linear infinite;margin:0 auto 18px}@keyframes s{to{transform:rotate(360deg)}}h1{font-size:22px;margin:0 0 8px}`;
  let body;
  if (status === 'running' && ageMin <= 20) {
    body = `<div class="spin"></div><h1>Your report for ${esc(entry.company)} is being made</h1><p class="muted">AI is answering the buyer questions now. This page refreshes by itself and opens the report when it is ready, usually in about 4 minutes.</p>`;
    return [{ json: { contentType: 'text/html; charset=utf-8', body: shell('Making your report', `<div class="center"><div class="card box">${body}</div></div>`, '<meta http-equiv="refresh" content="15">') } }];
  }
  if (status === 'running' || status === 'failed') {
    body = `<h1>This report could not be finished</h1><p class="muted">Something went wrong while the AI answers were being collected. Please try again in a few minutes.</p><p><a class="btn purple" href="${PAGE}">Try again</a></p>`;
  } else {
    body = `<h1>Report not found</h1><p class="muted">This link is not valid or the report has expired.</p><p><a class="btn purple" href="${PAGE}">Run a new check</a></p>`;
  }
  return [{ json: { contentType: 'text/html; charset=utf-8', body: shell('AI visibility report', `<div class="center"><div class="card box">${body}</div></div>`) } }];
}

const r = entry.data;
const kitEmpty = !(r.actions && r.actions.length) && !(r.faq && r.faq.length) && !r.llms && !r.cmp;
const D = r.D;
const hist = Array.isArray(r.history) ? r.history : [];
const prev = hist.length >= 2 ? hist[hist.length - 2] : null;
const delta = prev ? D.rate - prev.pct : null;
const chip = (d, unit) => d === null ? `<span class="chip neutral">First check</span>` : d === 0 ? `<span class="chip neutral">No change</span>` : `<span class="chip ${d > 0 ? 'up' : 'down'}">${d > 0 ? '↑ +' : '↓ '}${d}${unit}</span>`;
const arr = x => Array.isArray(x) ? x : [];
const ranks = arr(r.ranks);
const myRank = ranks.find(x => x.isBrand) || null;
const rankOf = name => ranks.find(x => norm(x.name) === norm(name)) || null;
const desc = arr(r.described);
const descOf = name => desc.find(x => norm(x.name) === norm(name) || (x.isBrand && norm(name) === norm(r.name))) || null;
const tonePill = t => t ? `<span class="pill ${t === 'positive' ? 'g' : t === 'negative' ? 'r' : t === 'mixed' ? 'y' : 'n'}">${esc(t.charAt(0).toUpperCase() + t.slice(1))}</span>` : '';
const cat = esc(r.category || 'your category');
const leaderName = r.leader || ((r.sov || []).find(x => !x.isBrand && x.count) || {}).name || '';

css = `
.top{display:flex;align-items:flex-end;justify-content:space-between;gap:16px;margin:0 0 18px;flex-wrap:wrap}
.eyebrow{font-size:12px;font-weight:600;letter-spacing:.06em;text-transform:uppercase;color:var(--accent)}
h1{font-size:28px;line-height:1.15;margin:4px 0 4px;letter-spacing:-.02em}
h3{font-size:14px;font-weight:600;margin:0 0 8px}
.kpis{display:grid;grid-template-columns:repeat(4,1fr);padding:0}
.kpi{padding:22px 24px;border-left:1px solid var(--line)}.kpi:first-child{border-left:0}
.kpi .lab{color:var(--muted);font-size:14px}.kpi .val{display:flex;align-items:baseline;gap:10px;margin-top:8px;flex-wrap:wrap}
.kpi .num{font-size:36px;font-weight:600;letter-spacing:-.03em;line-height:1;white-space:nowrap}.kpi .num small{font-size:16px;color:var(--faint);font-weight:500}
.kpi .sub{font-size:13px;color:var(--faint);margin-top:8px}
.chip{font-size:12px;font-weight:600;border-radius:999px;padding:2px 8px;white-space:nowrap}.chip.up{color:var(--good);background:var(--good-soft)}.chip.down{color:var(--bad);background:var(--bad-soft)}.chip.neutral{color:var(--muted);background:#f2f1f7}
.grid{display:grid;grid-template-columns:1fr 1.12fr 1fr;gap:18px;margin-top:18px;align-items:start}
.col{display:flex;flex-direction:column;gap:18px}
.head{display:flex;justify-content:space-between;align-items:baseline;gap:12px;margin-bottom:6px}
.note{font-size:13px;color:var(--muted);margin:0 0 14px}
table{width:100%;border-collapse:collapse}
.bar{height:8px;background:#f0eff7;border-radius:99px;overflow:hidden;flex:1;min-width:40px}.bar i{display:block;height:100%;background:#c9c4f8;border-radius:99px}.bar.me i{background:var(--accent)}
.dot{width:10px;height:10px;border-radius:50%;display:inline-block;flex:none}
.stage{padding:12px 0;border-top:1px solid var(--line)}.stage:first-of-type{border-top:0;padding-top:4px}
.stage .row{display:flex;flex-direction:column;gap:1px}
.stage .bars{display:grid;grid-template-columns:64px 1fr 40px;gap:8px 10px;align-items:center;margin-top:8px;font-size:13px}
.stage .bars span:first-child{color:var(--muted);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.stage .bars .p{text-align:right;color:var(--muted)}
.agent{padding:26px}
.ask{margin-left:auto;width:fit-content;max-width:90%;background:#f1f0f8;border-radius:14px;padding:10px 16px;font-size:15px}
.ah{display:flex;align-items:center;gap:10px;margin:22px 0 6px;font-weight:600;font-size:15px}
.lead{font-size:15px;color:#3b3a48;margin:0 0 16px;padding-left:34px}
.inner{border:1px solid var(--line);border-radius:14px;padding:16px 18px;display:flex;gap:18px;align-items:center;margin-left:34px}
.ring{position:relative;width:84px;height:84px;flex:none}.ring b{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;font-size:24px;font-weight:600}
.checks{list-style:none;margin:0;padding:0;font-size:14px}.checks li{display:flex;gap:9px;padding:4px 0;color:#3b3a48}
.x{color:var(--bad);font-weight:600}.ok{color:var(--good);font-weight:600}
.todo{margin:20px 0 0 34px}
.todo ol{list-style:none;margin:0;padding:0}.todo li{display:flex;gap:12px;padding:7px 0;align-items:flex-start}
.todo .n{width:22px;height:22px;border-radius:6px;background:#f1f0f8;font-size:12px;display:flex;align-items:center;justify-content:center;flex:none;font-weight:600;color:var(--muted)}
.btns{display:flex;gap:10px;margin:20px 0 0 34px;flex-wrap:wrap}
.reason{display:flex;gap:12px;padding:12px 0;border-top:1px solid var(--line)}.reason:first-of-type{border-top:0;padding-top:4px}
.reason .n{width:24px;height:24px;border-radius:7px;background:var(--accent-soft);color:#4a3ce0;font-weight:600;font-size:13px;display:flex;align-items:center;justify-content:center;flex:none}
.reason q{display:block;color:var(--muted);font-size:13px;margin-top:3px;quotes:'“' '”'}
.wrong{background:var(--bad-soft);border-radius:12px;padding:12px 14px;margin-top:10px;font-size:14px}
.vs td,.vs th{padding:12px 12px 12px 0;border-top:1px solid var(--line);vertical-align:middle;font-size:14px;text-align:left}
.vs th{font-weight:500;color:var(--muted);font-size:13px;border-top:0;padding-top:0}
.vs .who{font-weight:600;white-space:nowrap}.vs tr.me .who{color:#4a3ce0}
.vs .share{display:flex;align-items:center;gap:10px;min-width:160px}.vs .share .p{width:36px;text-align:right;color:var(--muted)}
.vs .num{white-space:nowrap}.vs .kf{color:var(--muted);font-size:13px}
.tag{display:inline-block;background:#f2f1f7;border-radius:6px;padding:2px 8px;font-size:12px;color:var(--muted);margin:2px 4px 2px 0;white-space:nowrap}
.srch{display:grid;grid-template-columns:1fr 120px 28px;gap:10px;align-items:center;padding:8px 0;border-top:1px solid var(--line);font-size:14px}.srch:first-of-type{border-top:0}
.srch .q{overflow-wrap:anywhere}.srch .c{text-align:right;color:var(--muted);font-size:13px}
.page{padding:12px 0;border-top:1px solid var(--line)}.page:first-of-type{border-top:0;padding-top:4px}
.page .t{font-weight:600;line-height:1.35;overflow-wrap:anywhere}.page .m{font-size:13px;color:var(--muted);margin-top:3px}
.page .row{display:flex;justify-content:space-between;align-items:flex-start;gap:12px}
.stack{display:flex;height:14px;border-radius:99px;overflow:hidden;margin:4px 0 14px;background:#f0eff7}.stack i{display:block;height:100%}
.ty{display:grid;grid-template-columns:12px 1fr 44px;gap:10px;align-items:start;padding:8px 0;border-top:1px solid var(--line);font-size:14px}.ty:first-of-type{border-top:0}
.ty .dot{margin-top:5px}.ty .ex{display:block;color:var(--muted);font-size:13px;overflow-wrap:anywhere}.ty .p{text-align:right;color:var(--muted)}
.opp{padding:12px 0;border-top:1px solid var(--line)}.opp:first-of-type{border-top:0;padding-top:4px}
.opp .meta{display:flex;align-items:center;gap:8px;color:var(--muted);font-size:13px;flex-wrap:wrap}
.opp .t{font-weight:600;font-size:15px;margin:6px 0 4px;line-height:1.35}
.opp .why{font-size:13px;color:var(--muted);margin-bottom:8px}
.section{margin-top:18px}
.qt td{padding:11px 10px 11px 0;border-top:1px solid var(--line);vertical-align:top;font-size:14px}
.qt .l{color:var(--faint);font-size:13px;white-space:nowrap;width:120px}.qt .s{white-space:nowrap;font-weight:600;width:56px}
.qt .w{color:var(--muted);font-size:13px;width:30%}
.pill{display:inline-block;border-radius:6px;padding:1px 7px;font-size:12px;font-weight:600;white-space:nowrap}.pill.g{color:var(--good);background:var(--good-soft)}.pill.r{color:var(--bad);background:var(--bad-soft)}.pill.y{color:var(--warn);background:var(--warn-soft)}.pill.n{color:var(--muted);background:#f2f1f7}
.two{display:grid;grid-template-columns:1fr 1fr;gap:18px}
.bn{padding:12px 0;border-top:1px solid var(--line)}.bn:first-of-type{border-top:0}
.act{border:1px solid var(--line);border-radius:14px;padding:14px 16px;margin-bottom:10px}
pre{white-space:pre-wrap;font-size:13px;line-height:1.55;background:#f7f6fc;border:1px solid var(--line);border-radius:12px;padding:14px;margin:0;font-family:ui-monospace,SFMono-Regular,Menlo,monospace}
.empty{color:var(--muted);font-size:14px;margin:0}
.rd{display:grid;grid-template-columns:minmax(0,1fr) 120px 44px;align-items:center;gap:10px;padding:6px 0;font-size:14px}.rd .bar{height:8px;border-radius:99px;background:#f0eff7;overflow:hidden}.rd .bar i{display:block;height:100%;background:var(--accent,#5b4cf5)}.rd .c{text-align:right;color:var(--muted);font-variant-numeric:tabular-nums;font-size:13px}
.warnline{background:var(--bad-soft);color:var(--bad);border-radius:10px;padding:10px 12px;font-size:13px;margin:0 0 12px}
@media (max-width:760px){.rd{grid-template-columns:minmax(0,1fr) 70px 40px}}
.tag.g{background:var(--good-soft);color:var(--good)}.tag.r{background:var(--bad-soft);color:var(--bad)}
.senti{display:flex;align-items:baseline;gap:10px;margin:2px 0 10px}.senti .big{font-size:40px;font-weight:700;letter-spacing:-.02em;line-height:1}.senti .of{color:var(--muted);font-size:14px}
.segs{display:flex;height:10px;border-radius:99px;overflow:hidden;background:#f0eff7;margin:0 0 8px}.segs i{display:block;height:100%}
.legend{display:flex;flex-wrap:wrap;gap:6px 16px;font-size:13px;color:var(--muted);margin:0 0 12px}.legend span::before{content:"";display:inline-block;width:9px;height:9px;border-radius:3px;margin-right:6px;vertical-align:0;background:var(--c)}
.wordrow{margin:8px 0 0;font-size:13px}.wordrow b{display:inline-block;min-width:86px;font-weight:600}
.know{display:grid;grid-template-columns:1fr 1fr;gap:14px 18px;margin-top:6px}.know .v{font-size:26px;font-weight:700;letter-spacing:-.01em;line-height:1.1}.know .l{font-size:13px;color:var(--muted);margin-top:2px}
.trust{width:100%;border-collapse:collapse}.trust td{padding:9px 8px 9px 0;border-top:1px solid var(--line);font-size:14px;vertical-align:middle}.trust tr:first-child td{border-top:0}.trust .dn{font-weight:600;word-break:break-word}.trust .dk{color:var(--muted);font-size:13px}.trust .n{text-align:right;white-space:nowrap;font-variant-numeric:tabular-nums}.trust td:last-child{padding-right:0}
.sr{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap}
.foot{font-size:13px;color:var(--faint);margin-top:22px;line-height:1.6}
a:focus-visible,.btn:focus-visible{outline:3px solid #4a3ce0;outline-offset:2px}
@media (max-width:1080px){.grid{grid-template-columns:1fr 1fr}.grid .mid{grid-column:1/-1;order:-1}.vs .kf{display:none}}
@media (max-width:760px){.kpi{padding:18px 16px}.kpi .num{font-size:30px}.grid,.two{grid-template-columns:1fr}.kpis{grid-template-columns:1fr 1fr}.kpi:nth-child(3){border-left:0}.kpi{border-top:1px solid var(--line)}.kpi:nth-child(-n+2){border-top:0}.lead,.inner,.todo,.btns{margin-left:0;padding-left:0}.inner{padding:14px}.qt .w{display:none}.vs .hide-s{display:none}.vs .share{min-width:0}.vs .share .bar{display:none}.vs td,.vs th{padding-right:8px}.vs .who{white-space:normal}.srch{grid-template-columns:1fr 28px}.srch .bar{display:none}}
`;

// ---- KPI row ----
const rankKpi = myRank && myRank.avg ? `<span class="num">#${myRank.avg}</span>` : `<span class="num">–</span>`;
const kpis = `<div class="card kpis">
  <div class="kpi"><div class="lab">AI visibility score</div><div class="val"><span class="num">${r.score.total}<small> /100</small></span>${chip(delta, ' pts')}</div><div class="sub">Named in ${D.k} of ${D.n} buyer answers · likely ${D.range[0]}–${D.range[1]}%</div></div>
  <div class="kpi"><div class="lab">Share of voice</div><div class="val"><span class="num">${r.shareOfVoice}%</span></div><div class="sub">Of all brand mentions, vs your top ${Math.max(0, r.sov.length - 1)} rivals</div></div>
  <div class="kpi"><div class="lab">Position when named</div><div class="val">${rankKpi}</div><div class="sub">${myRank && myRank.named ? `Average spot in AI's list · named first ${myRank.first} ${myRank.first === 1 ? 'time' : 'times'}` : 'AI did not name you, so there is no position'}</div></div>
  <div class="kpi"><div class="lab">Questions won</div><div class="val"><span class="num">${r.won}<small> /${r.wonOf}</small></span></div><div class="sub">Buyer questions where AI named you at least once</div></div>
</div>`;

// ---- Wins by buyer stage ----
const stages = arr(r.stages).filter(s => s.n);
const stageCard = `<div class="card"><div class="head"><h2>Where you win and lose</h2></div><p class="note">How often AI names you at each step of a buyer's search, against the brand it names most.</p>
${stages.length ? stages.map(st => `<div class="stage"><div class="row"><b>${esc(st.label)}</b><span class="faint" style="font-size:13px">${esc(st.hint)}</span></div>
  <div class="bars"><span>You</span><div class="bar me"><i style="width:${Math.max(2, st.rate)}%"></i></div><span class="p">${st.rate}%</span>
  ${st.leader ? `<span title="${esc(st.leader)}">${esc(st.leader)}</span><div class="bar"><i style="width:${Math.max(2, st.leaderRate)}%"></i></div><span class="p">${st.leaderRate}%</span>` : ''}</div></div>`).join('') : '<p class="empty">Not enough answers to split by stage.</p>'}</div>`;

// ---- Trend ----
let trendSvg;
if (hist.length >= 2) {
  const W = 520, H = 110, pad = 6;
  const mx = Math.max(10, ...hist.map(h => h.pct));
  const pts = hist.map((h, i) => [pad + i * (W - 2 * pad) / (hist.length - 1), H - pad - (h.pct / mx) * (H - 2 * pad)]);
  const line = pts.map((p, i) => (i ? 'L' : 'M') + p[0].toFixed(1) + ' ' + p[1].toFixed(1)).join(' ');
  trendSvg = `<svg role="img" aria-label="AI visibility over ${hist.length} checks: ${hist.map(h => h.at + ' ' + h.pct + '%').join(', ')}" viewBox="0 0 ${W} ${H}" width="100%" height="110" preserveAspectRatio="none"><defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#5b4cf5" stop-opacity=".22"/><stop offset="1" stop-color="#5b4cf5" stop-opacity="0"/></linearGradient></defs><path d="${line} L ${pts[pts.length - 1][0]} ${H} L ${pts[0][0]} ${H} Z" fill="url(#g)"/><path d="${line}" fill="none" stroke="#5b4cf5" stroke-width="2.5" vector-effect="non-scaling-stroke"/></svg>
  <div style="display:flex;justify-content:space-between;font-size:13px" class="faint"><span>${esc(hist[0].at)} · ${hist[0].pct}%</span><span>${esc(hist[hist.length - 1].at)} · ${hist[hist.length - 1].pct}%</span></div>`;
} else {
  trendSvg = `<p class="empty">This is the first check (${D.rate}%). Run it again in a few weeks to see the trend.</p>`;
}
const trend = `<div class="card"><div class="head"><h2>AI visibility over time</h2><span class="faint" style="font-size:13px">${hist.length} ${hist.length === 1 ? 'check' : 'checks'}</span></div>${trendSvg}</div>`;

// ---- Agent card (the signature) ----
const crawl = arr(r.checks).find(c => /crawler/i.test(c.label));
const lines = [];
lines.push(D.k ? [true, `Named in ${D.k} of ${D.n} buyer answers`] : [false, `Not named in any of ${D.n} buyer answers`]);
if (r.score.recognised === false) lines.push([false, 'AI mixes you up with another company']);
else lines.push([true, 'AI knows who you are when asked by name']);
if (r.wrong && r.wrong.length) lines.push([false, `AI states ${r.wrong.length} wrong ${r.wrong.length === 1 ? 'fact' : 'facts'} about you`]);
else if (crawl) lines.push([crawl.status === 'pass', crawl.status === 'pass' ? 'Website open to AI crawlers' : 'AI crawlers blocked on your website']);
const C2 = 2 * Math.PI * 36, off = C2 * (1 - r.score.total / 100);
const ring = `<div class="ring"><svg role="img" aria-label="AI visibility score ${r.score.total} out of 100" width="84" height="84" viewBox="0 0 84 84"><circle cx="42" cy="42" r="36" fill="none" stroke="#eeecfe" stroke-width="7"/><circle cx="42" cy="42" r="36" fill="none" stroke="#5b4cf5" stroke-width="7" stroke-linecap="round" stroke-dasharray="${C2.toFixed(1)}" stroke-dashoffset="${off.toFixed(1)}" transform="rotate(-90 42 42)"/></svg><b aria-hidden="true">${r.score.total}</b></div>`;
const logo = `<svg aria-hidden="true" width="24" height="24" viewBox="0 0 24 24" fill="none"><path d="M4 13l8-7 8 7" stroke="#5b4cf5" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/><path d="M4 19l8-7 8 7" stroke="#a79ffa" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
const agent = `<div class="card agent">
  <div class="ask">Run a full AI visibility audit for ${esc(r.name)}</div>
  <div class="ah">${logo} AI Visibility agent</div>
  <p class="lead">I asked AI <b>${D.questions} buyer questions</b> about ${cat} in ${esc(r.market)}, ${r.runs} times each. You appear in <b>${D.rate}%</b> of answers${r.recommended ? ` and were recommended in ${r.recommended}` : ''}.${r.insightSummary ? ' ' + esc(r.insightSummary) : ''}</p>
  <div class="inner">${ring}<ul class="checks">${lines.slice(0, 3).map(([g, t]) => `<li><span class="${g ? 'ok' : 'x'}" aria-hidden="true">${g ? '✓' : '✕'}</span><span><span class="sr">${g ? 'Good: ' : 'Problem: '}</span>${esc(t)}</span></li>`).join('')}</ul></div>
  ${r.actions && r.actions.length ? `<div class="todo"><h3>What I'd do</h3><ol>${r.actions.map((x, i) => `<li><span class="n">${i + 1}</span><span>${esc(x.title)}</span></li>`).join('')}</ol></div>` : ''}
  <div class="btns"><a class="btn" href="#details">See every question</a>${kitEmpty ? '' : '<a class="btn dark" href="#fixkit">Get the fix kit</a>'}</div>
</div>`;

// ---- Why AI picks the leader ----
const reasons = arr(r.leaderReasons);
const leaderCard = leaderName ? `<div class="card"><div class="head"><h2>Why AI picks ${esc(leaderName)}</h2></div><p class="note">The reasons AI gives most often when it recommends ${esc(leaderName)}.</p>
${reasons.length ? reasons.map((x, i) => `<div class="reason"><span class="n">${i + 1}</span><div><b>${esc(x.reason)}</b>${x.evidence ? `<q>${esc(x.evidence)}</q>` : ''}</div></div>`).join('') : '<p class="empty">This part could not be read this time.</p>'}</div>` : '';

// ---- Wrong facts ----
const wrongCard = `<div class="card"><div class="head"><h2>What AI gets wrong about you</h2></div>
${r.wrong && r.wrong.length ? r.wrong.map(w => `<div class="wrong"><b>AI said:</b> ${esc(w.claim)}<br><span class="muted"><b>Your website says:</b> ${esc(w.website_says)}</span></div>`).join('') : `<p class="empty">No answer contradicted your website.</p>`}</div>`;

// ---- You vs competitors ----
const vsRows = arr(r.sov).map(x => {
  const rk = rankOf(x.isBrand ? r.name : x.name);
  const d = descOf(x.isBrand ? r.name : x.name);
  return `<tr class="${x.isBrand ? 'me' : ''}"><td class="who">${x.isBrand ? esc(r.name) + ' (you)' : esc(x.name)}</td>
  <td><div class="share"><div class="bar ${x.isBrand ? 'me' : ''}"><i style="width:${Math.max(2, x.pct)}%"></i></div><span class="p">${x.pct}%</span></div></td>
  <td class="num">${rk && rk.avg ? '#' + rk.avg : '–'}</td>
  <td class="num hide-s">${rk ? rk.first : 0}</td>
  <td>${d ? tonePill(d.tone) + (d.sentiment && d.sentiment.score !== null && d.sentiment.score !== undefined ? ` <span class="faint" style="font-size:13px">${d.sentiment.score}</span>` : '') : '<span class="faint">–</span>'}</td>
  <td class="kf">${d && d.known_for.length ? d.known_for.map(k => `<span class="tag">${esc(k)}</span>`).join('') : ''}</td></tr>`;
}).join('');
const vsCard = `<div class="card section"><div class="head"><h2>You vs competitors</h2><span class="faint" style="font-size:13px">From ${D.n} buyer answers</span></div>
<p class="note">How much of the conversation each brand owns, where it sits in AI's list, and how AI describes it.</p>
<div style="overflow-x:auto"><table class="vs"><tr><th>Brand</th><th>Share of voice</th><th>Position</th><th class="hide-s">Named first</th><th>AI's tone <span class="faint" style="font-weight:400">/100</span></th><th class="kf">Known for</th></tr>${vsRows}</table></div>
${desc.length ? `<div class="two" style="margin-top:14px">${desc.filter(d => d.strength || d.weakness).slice(0, 2).map(d => `<div class="bn" style="border-top:0"><b>${esc(d.isBrand ? 'You' : d.name)}</b><div class="muted" style="font-size:13px;margin-top:3px">${d.strength ? 'Liked for: ' + esc(d.strength) : ''}${d.weakness ? `<br>Held back by: ${esc(d.weakness)}` : ''}</div></div>`).join('')}</div>` : ''}
${r.marketplaces ? `<p class="faint" style="margin:12px 0 0;font-size:13px">${r.marketplaces.kind === 'brand' ? 'Big multi-category brands' : 'Big marketplaces'} are left out of this comparison: ${r.marketplaces.names.map(x => esc(x.name)).join(', ')}. They appear in ${r.marketplaces.answers} of ${r.marketplaces.of} buyer answers. That is the background buyers see, not your competition.</p>` : ''}
${r.stores && r.stores.length ? `<p class="faint" style="margin:12px 0 0;font-size:13px">Platforms AI sends buyers to: ${r.stores.map(x => esc(x.name)).join(', ')}</p>` : ''}</div>`;

// ---- How AI talks about you: sentiment score and the words behind it ----
const meD = desc.find(x => x.isBrand) || null;
const leadD = leaderName ? descOf(leaderName) : null;
const SC = { pos: '#1f9d63', neu: '#c9c4f8', neg: '#d64545' };
const sentBlock = d => {
  const st = d && d.sentiment;
  if (!st || !st.n) return '<p class="empty">AI did not say enough about you in buyer answers to judge its tone.</p>';
  const w = x => Math.round(x / st.n * 100);
  return `<div class="senti"><span class="big">${st.score}</span><span class="of">out of 100 · ${tonePill(d.tone)}</span></div>
  <div class="segs" role="img" aria-label="${st.pos} positive, ${st.neu} neutral, ${st.neg} negative sentences"><i style="width:${w(st.pos)}%;background:${SC.pos}"></i><i style="width:${w(st.neu)}%;background:${SC.neu}"></i><i style="width:${w(st.neg)}%;background:${SC.neg}"></i></div>
  <div class="legend"><span style="--c:${SC.pos}">${st.pos} positive</span><span style="--c:${SC.neu}">${st.neu} neutral</span><span style="--c:${SC.neg}">${st.neg} negative</span></div>
  ${d.praise && d.praise.length ? `<div class="wordrow"><b>Praised for</b>${d.praise.map(x => `<span class="tag g">${esc(x)}</span>`).join('')}</div>` : ''}
  ${d.criticism && d.criticism.length ? `<div class="wordrow"><b>Criticised for</b>${d.criticism.map(x => `<span class="tag r">${esc(x)}</span>`).join('')}</div>` : ''}`;
};
const leadSent = leadD && leadD.sentiment && leadD.sentiment.n ? leadD.sentiment : null;
const talkCard = `<div class="card"><div class="head"><h2>How AI talks about you</h2>${meD && meD.sentiment && meD.sentiment.n ? `<span class="faint" style="font-size:13px">From ${meD.sentiment.n} ${meD.sentiment.n === 1 ? 'sentence' : 'sentences'}</span>` : ''}</div>
<p class="note">Every sentence AI wrote about you in buyer answers, marked positive, neutral or negative. 50 means neutral.</p>
${sentBlock(meD)}
${leadSent ? `<p class="faint" style="font-size:13px;margin:12px 0 0">${esc(leaderName)} scores ${leadSent.score} from ${leadSent.n} sentences${leadD.praise && leadD.praise.length ? ', praised for ' + leadD.praise.slice(0, 2).map(x => '“' + esc(x) + '”').join(' and ') : ''}.</p>` : ''}</div>`;

// ---- How well AI knows you ----
const K = r.knowledge;
const knowLevel = K && K.n ? (K.known / K.n >= 0.8 && K.avgSentences >= 4 ? 'AI knows you well' : K.known / K.n >= 0.5 ? 'AI knows a little about you' : 'AI barely knows you') : '';
const knowCard = `<div class="card"><div class="head"><h2>How well AI knows you</h2>${knowLevel ? `<span class="pill ${/well/.test(knowLevel) ? 'g' : /little/.test(knowLevel) ? 'y' : 'r'}">${esc(knowLevel)}</span>` : ''}</div>
<p class="note">From the answers when buyers asked about you by name.</p>
${K && K.n ? `<div class="know">
  <div><div class="v">${K.known} of ${K.n}</div><div class="l">answers that actually described you</div></div>
  <div><div class="v">${K.avgSentences}</div><div class="l">sentences per answer about you</div></div>
  <div><div class="v">${K.details}</div><div class="l">specific details given (prices, numbers, years)</div></div>
  <div><div class="v">${K.sites}</div><div class="l">different sites AI read about you${K.ownSite ? `, your own in ${K.ownSite} ${K.ownSite === 1 ? 'answer' : 'answers'}` : ', never your own'}</div></div>
</div>` : '<p class="empty">No answers came back for questions about you by name.</p>'}</div>`;

// ---- Sites AI trusts most ----
const trusted = arr(r.trusted).slice(0, 8);
const trustCard = `<div class="card"><div class="head"><h2>Sites AI trusts most</h2><span class="faint" style="font-size:13px">Cited / with you</span></div>
<p class="note">Outside sites AI cited most often in buyer answers, and how many of those answers also named you.</p>
${trusted.length ? `<table class="trust">${trusted.map(t => `<tr><td><div class="dn">${esc(t.domain)}</div><div class="dk">${esc(t.type)}</div></td><td class="n">${t.total}×</td><td class="n">${t.withYou ? `<span class="pill g">${t.withYou} with you</span>` : '<span class="pill r">Never with you</span>'}</td></tr>`).join('')}</table>` : '<p class="empty">AI did not cite outside sites this time.</p>'}</div>`;

// ---- What AI searched ----
const searches = arr(r.searches).slice(0, 10);
const maxS = Math.max(1, ...searches.map(x => x.count));
const searchCard = `<div class="card"><div class="head"><h2>What AI searched before answering</h2><span class="faint" style="font-size:13px">${r.searchTotal || 0} searches</span></div>
<p class="note">AI ran these Google searches to answer your buyers. Pages that rank for them are what it reads.</p>
${searches.length ? searches.map(x => `<div class="srch"><span class="q">${esc(x.q)}</span><div class="bar"><i style="width:${Math.max(4, Math.round(x.count / maxS * 100))}%"></i></div><span class="c">${x.count}×</span></div>`).join('') : '<p class="empty">AI did not report its searches this time.</p>'}</div>`;

// ---- Pages to get onto ----
const pages = arr(r.pages).slice(0, 6);
const pagesCard = `<div class="card"><div class="head"><h2>Pages to get onto</h2><span class="faint" style="font-size:13px">${pages.length} found</span></div>
<p class="note">AI read these pages when it recommended a rival instead of you. Getting listed or mentioned on them is the fastest fix.</p>
${pages.length ? pages.map(p => `<div class="page"><div class="row"><div><div class="t">${esc(p.title || p.domain)}</div><div class="m">${esc(p.domain)}${p.rivals && p.rivals.length ? ' · names ' + esc(p.rivals.join(', ')) : ''}${p.count > 1 ? ` · read ${p.count} times` : ''}</div></div><a class="btn sm" href="${esc(p.url)}" target="_blank" rel="noopener">Open<span class="sr"> ${esc(p.title || p.domain)}</span></a></div></div>`).join('') : '<p class="empty">No outside pages were read for the questions you lost.</p>'}</div>`;

// ---- Where AI learns ----
const TYPE_COLORS = { 'Forums and Q&A': '#ef5a2a', 'Video and social': '#d14d7a', 'News and media': '#141320', 'Review sites': '#b7791f', 'Marketplaces and directories': '#1f9d63', 'Competitor websites': '#8a87a0', 'Your website': '#5b4cf5', 'Wikipedia': '#2c6fb3', 'Government and education': '#0f7c86', 'Blogs and other sites': '#c9c4f8' };
const types = arr(r.sourceTypes);
const learnCard = `<div class="card"><div class="head"><h2>Where AI learns about ${cat}</h2></div>
<p class="note">Every site AI cited in buyer answers, grouped by type.</p>
${types.length ? `<div class="stack" role="img" aria-label="${esc(types.map(t => t.type + ' ' + t.pct + '%').join(', '))}">${types.map(t => `<i style="width:${t.pct}%;background:${TYPE_COLORS[t.type] || '#c9c4f8'}"></i>`).join('')}</div>
${types.map(t => `<div class="ty"><span class="dot" style="background:${TYPE_COLORS[t.type] || '#c9c4f8'}"></span><span><b>${esc(t.type)}</b><span class="ex">${esc(t.examples.join(', '))}</span></span><span class="p">${t.pct}%</span></div>`).join('')}
<p class="faint" style="font-size:13px;margin:10px 0 0">AI cited your own website ${r.citations} ${r.citations === 1 ? 'time' : 'times'}.</p>` : '<p class="empty">No sources were returned.</p>'}</div>`;

// ---- Reddit & Quora ----
let oppHtml;
if (r.opportunities && r.opportunities.length) {
  oppHtml = r.opportunities.slice(0, 4).map(o => `<div class="opp"><div class="meta"><span class="dot" style="background:#ef5a2a"></span>${esc(o.place)}${o.mentioned ? ' <span class="pill g">You were named</span>' : ''}</div>
    <div class="t">${esc(o.title || (o.site === 'reddit' ? 'Reddit thread' : 'Quora answer page'))}</div>
    <div class="why">AI read this for: “${esc(o.q)}”</div>
    ${o.url ? `<a class="btn purple sm" href="${esc(o.url)}" target="_blank" rel="noopener">Open thread</a>` : ''}</div>`).join('');
} else {
  oppHtml = `<p class="empty">AI did not read any Reddit or Quora threads for these questions. Starting one on a question you lost is open ground:</p>` +
    arr(r.lost).map(x => `<div class="opp"><div class="t" style="font-weight:500">${esc(x.q)}</div></div>`).join('');
}
const opps = `<div class="card"><div class="head"><h2>Reddit and Quora threads</h2><span class="faint" style="font-size:13px">${arr(r.opportunities).length} found</span></div><p class="note">Conversations AI read. Join them with a genuine answer.</p>${oppHtml}</div>`;

// ---- Details ----
const qRow = p => `<tr><td class="l">${esc(p.label)}</td><td>${esc(p.q)}</td><td class="s"><span class="pill ${p.mentions ? 'g' : 'r'}">${p.mentions}/${p.runs}</span></td><td class="w">${p.named && p.named.length ? (p.mentions ? 'Also: ' : '') + esc(p.named.join(', ')) : ''}</td></tr>`;
const disc = r.questions.filter(p => p.kind === 'discovery');
const cust = r.questions.filter(p => p.kind === 'custom');
const badge = st => st === 'pass' ? '<span class="pill g">Pass</span>' : st === 'fail' ? '<span class="pill r">Fix</span>' : '<span class="pill y">Check</span>';

// ---- Website check: AI readiness audit (ported from the open-source GEO Optimizer audit, MIT) ----
const A = r.audit;
const siteCard = A ? `<div class="card"><div class="head"><h2>Website check</h2><span class="pill ${A.score >= 75 ? 'g' : A.score >= 50 ? 'y' : 'r'}">AI readiness ${A.score}/100</span></div>
  <p class="note">How easy your homepage is for AI to read, trust and quote. ${A.got} of ${A.max} points.</p>
  ${A.jsDependent ? `<p class="warnline"><b>Most AI crawlers see an almost empty page.</b> Your homepage shows only ${A.words} words before JavaScript runs.</p>` : ''}
  ${A.categories.map(c => `<div class="rd"><span class="l">${esc(c.label)}</span><div class="bar"><i style="width:${Math.round(c.got / c.max * 100)}%"></i></div><span class="c">${c.got}/${c.max}</span></div>`).join('')}
  ${A.fixes.length ? `<h3 style="margin:16px 0 4px;font-size:15px">Biggest gains</h3>${A.fixes.slice(0, 5).map(f => `<div class="bn"><b>${esc(f.label)}</b> <span class="faint" style="font-size:13px">+${f.points} pts</span><div class="muted" style="font-size:13px;margin-top:2px">${esc(f.fix)}</div></div>`).join('')}` : '<p class="empty">Every check passed.</p>'}
  ${arr(r.blockedBots).length ? `<p class="faint" style="font-size:13px;margin:12px 0 0">robots.txt also blocks AI training crawlers: ${esc(r.blockedBots.join(', '))}.</p>` : ''}
  <p class="faint" style="font-size:12px;margin:12px 0 0">Checks and weights from the open-source GEO Optimizer audit (MIT).</p>
</div>` : '';

const details = `
<div class="card section" id="details">
  <div class="head"><h2>Every buyer question</h2><span class="faint" style="font-size:13px">Named in / ${r.runs} runs</span></div>
  <p class="note">The same ${disc.length} questions are used for every company in this category. They come from how buyers ask on Reddit, Quora and forums, not from your website, and none of them contains your name.</p>
  <table class="qt">${disc.map(qRow).join('')}</table>
  ${cust.length ? `<h2 style="margin:24px 0 8px">Your own questions</h2><table class="qt">${cust.map(qRow).join('')}</table>` : ''}
</div>
<div class="two section">
  <div class="card"><div class="head"><h2>When buyers ask about you by name</h2></div>
    ${r.byName.map(b => `<div class="bn"><b>${esc(b.q)}</b><div class="muted" style="margin-top:4px">${esc(b.gist || 'No answer came back.')}</div></div>`).join('')}
  </div>
  ${r.audit ? siteCard : `<div class="card"><div class="head"><h2>Website check</h2><span class="faint" style="font-size:13px">${r.score.ready}% ready</span></div>
    <table class="qt">${arr(r.checks).map(c => `<tr><td class="s" style="width:64px">${badge(c.status)}</td><td><b>${esc(c.label)}</b><br><span class="muted">${esc(c.detail)}</span></td></tr>`).join('')}</table>
  </div>`}
</div>
${kitEmpty ? '' : `<div class="card section" id="fixkit">
  <div class="head"><h2>Fix kit</h2><span class="faint" style="font-size:13px">Ready to use</span></div>
  ${arr(r.actions).map((x, i) => `<div class="act"><b>${i + 1}. ${esc(x.title)}</b><div class="muted" style="margin:4px 0">${esc(x.why)}</div><div>${esc(x.how)}</div></div>`).join('')}
  <div class="two" style="margin-top:16px">
    <div>${r.faq && r.faq.length ? `<h3 style="margin:6px 0 10px">FAQ answers for your website</h3>` + r.faq.map(f => `<div class="bn"><b>${esc(f.q)}</b><div class="muted" style="margin-top:4px">${esc(f.a)}</div></div>`).join('') : ''}
      ${r.cmp ? `<h3 style="margin:18px 0 8px">Comparison page outline: ${esc(r.cmp.title || '')}</h3><ol style="margin:0;padding-left:18px">${r.cmp.sections.map(x => `<li style="padding:2px 0">${esc(x)}</li>`).join('')}</ol>` : ''}</div>
    <div>${r.llms ? `<h3 style="margin:6px 0 10px">Draft llms.txt <span class="faint" style="font-weight:400">upload to ${esc(r.website || 'your site')}/llms.txt</span></h3><pre>${esc(r.llms)}</pre>` : ''}</div>
  </div>
</div>`}
<p class="foot">How this was measured: ${D.questions} standard buyer questions for ${cat} in ${esc(r.market)}, each asked ${r.runs} times to an AI assistant with live Google Search (Google Gemini) on ${esc(r.date)}. ${D.steadyCount} of ${D.questions} questions gave the same result in every run. The likely range is a 95% confidence interval. AI visibility score = 60% share of buyer answers that name you + 20% website readiness + 20% whether AI knows you by name. Position is your average place in the list of options AI gives, counted only when you are named. Questions that name you are shown separately and do not count towards the score. ${r.failedCalls ? r.failedCalls + ' AI calls failed and are excluded. ' : ''}${r.unsourced ? r.unsourced + ' of ' + D.n + ' buyer answers got no web results, so AI answered those from what it already knew. ' : ''}AI answers change between runs and over time, so the percentage matters, not any single answer.</p>`;

const html = `<main class="wrap">
  <div class="top"><div><div class="eyebrow">AI visibility report · ${esc(r.date)}</div><h1>${esc(r.name)}</h1><div class="muted">${esc(r.category || '')}${r.category ? ' · ' : ''}${esc(r.market)}${r.website ? ` · <a href="${esc(r.website)}" target="_blank" rel="noopener">${esc(r.website.replace(/^https?:\/\//, '').replace(/\/$/, ''))}</a>` : ''}</div></div>
  <a class="btn" href="${PAGE}">Check another company</a></div>
  ${kpis}
  <div class="grid">
    <div class="col">${stageCard}${trend}</div>
    <div class="col mid">${agent}</div>
    <div class="col">${leaderCard}${wrongCard}</div>
  </div>
  ${vsCard}
  ${r.knowledge ? `<div class="two section">${talkCard}${knowCard}</div>
  <div class="two section">${searchCard}${learnCard}</div>
  <div class="two section">${trustCard}${pagesCard}</div>
  <div class="section">${opps}</div>` : `<div class="two section">${searchCard}${pagesCard}</div>
  <div class="two section">${learnCard}${opps}</div>`}
  ${details}
  <p class="foot">Made by Avi Malhotra · <a href="https://avimalhotra.com">avimalhotra.com</a></p>
</main>`;

return [{ json: { contentType: 'text/html; charset=utf-8', body: shell(`${r.name}: AI visibility report`, html) } }];
