/*HELPERS*/
// Serves a saved report as a dashboard page (the 27 Nov redesign: score ring, one-line verdict,
// small pictures per finding, long lists folded away), or its status as JSON for the form page.
const req = $input.first().json || {};
const q = req.query || {};
const id = String(q.id || '').replace(/[^a-z0-9]/gi, '').slice(0, 40);
const store = getStore() || {};
const entry = id && store.reports ? store.reports[id] : null;
const PAGE = '/webhook/ai-visibility';
const status = !entry ? 'missing' : entry.status;
const ageMin = entry ? Math.round((Date.now() - (entry.at || 0)) / 60000) : 0;

if (q.format === 'json') {
  return [{ json: { contentType: 'application/json', body: JSON.stringify({ status: status === 'running' && ageMin > 30 ? 'stuck' : status }) } }];
}

const css = `
:root{--color-paper:oklch(97.1% 0.002 286);--color-paper-2:oklch(100% 0 0);--color-paper-3:oklch(94.6% 0.003 286);--color-ink:oklch(22% 0.005 286);--color-ink-2:oklch(36% 0.006 286);--color-muted:oklch(51% 0.008 286);--color-rule:oklch(91.5% 0.003 286);--color-edge:oklch(62% 0.006 286);--color-accent:oklch(54% 0.19 256);--color-accent-deep:oklch(46% 0.17 256);--color-accent-ink:oklch(99.5% 0.003 256);--color-accent-soft:oklch(95.5% 0.025 256);--color-focus:oklch(54% 0.19 256);--color-rival:oklch(80% 0.006 286);--color-good:oklch(48% 0.12 150);--color-good-soft:oklch(95.5% 0.035 150);--color-bad:oklch(51% 0.18 27);--color-bad-soft:oklch(96% 0.022 27);--color-warn:oklch(50% 0.1 70);--color-warn-soft:oklch(96% 0.04 85);--color-src-forums:oklch(66% 0.17 45);--color-src-social:oklch(60% 0.17 0);--color-src-news:oklch(32% 0.01 286);--color-src-reviews:oklch(74% 0.14 82);--color-src-market:oklch(60% 0.13 155);--color-src-rivals:oklch(72% 0.008 286);--color-src-own:oklch(54% 0.19 256);--color-src-wiki:oklch(62% 0.1 215);--color-src-gov:oklch(52% 0.09 190);--color-src-blogs:oklch(86% 0.03 286);--color-pos:oklch(58% 0.13 150);--color-neu:oklch(84% 0.008 286);--color-neg:oklch(58% 0.18 27);--font-body:-apple-system,BlinkMacSystemFont,"SF Pro Text","Helvetica Neue","Segoe UI",system-ui,sans-serif;--font-display:-apple-system,BlinkMacSystemFont,"SF Pro Display","Helvetica Neue","Segoe UI",system-ui,sans-serif;--font-mono:ui-monospace,"SF Mono",SFMono-Regular,Menlo,monospace;--radius-card:20px;--radius-bar:4px;--radius-inner:12px;--radius-pill:999px;--dur-micro:120ms;--ease-out:cubic-bezier(0.16,1,0.3,1);--container:1200px;--gutter:32px;--gap:20px}
*,*::before,*::after{box-sizing:border-box}html,body{margin:0;overflow-x:clip}
body{font-family:var(--font-body);background:var(--color-paper);color:var(--color-ink);-webkit-font-smoothing:antialiased;font-size:16px;line-height:1.5;letter-spacing:-.011em;font-synthesis:none}
h1,h2,h3{margin:0;font-family:var(--font-display);font-weight:600;overflow-wrap:break-word;min-width:0;text-wrap:balance}p{text-wrap:pretty}b,strong{font-weight:600}
a{color:var(--color-accent-deep);text-decoration:none}a:hover{text-decoration:underline;text-underline-offset:.16em}a:active{color:var(--color-ink)}:focus-visible{outline:2px solid var(--color-focus);outline-offset:2px}
.wrap{max-width:var(--container);margin:0 auto;padding:48px var(--gutter) 72px}.card{background:var(--color-paper-2);border-radius:var(--radius-card);padding:28px}
h2{font-size:19px;letter-spacing:-.02em;line-height:1.25}.muted,.faint{color:var(--color-muted)}
.btn{display:inline-flex;align-items:center;gap:8px;min-height:40px;border-radius:var(--radius-pill);padding:8px 20px;font-weight:400;font-size:15px;border:1px solid var(--color-edge);background:var(--color-paper-2);color:var(--color-ink);cursor:pointer;text-decoration:none!important;white-space:nowrap;transition:background-color var(--dur-micro) var(--ease-out),transform var(--dur-micro) var(--ease-out)}
.btn:hover{background:var(--color-paper-3)}.btn:active{transform:scale(.98)}.btn.purple{background:var(--color-accent);border-color:var(--color-accent);color:var(--color-accent-ink)}.btn.purple:hover{background:var(--color-accent-deep);border-color:var(--color-accent-deep)}.btn.sm{min-height:32px;padding:4px 16px;font-size:14px}
.top{display:flex;align-items:flex-end;justify-content:space-between;gap:16px;margin:0 0 32px;flex-wrap:wrap}.kicker{font-size:15px;color:var(--color-muted);margin:0 0 8px}
h1{font-size:48px;line-height:1.05;letter-spacing:-.035em;margin:0 0 12px}.meta-row{display:flex;flex-wrap:wrap;gap:4px 16px;font-size:15px;color:var(--color-muted)}
h3{font-size:15px;font-weight:600;margin:0 0 12px;letter-spacing:-.01em}.card h2{margin-bottom:20px}.head{display:flex;justify-content:space-between;align-items:baseline;gap:12px;margin-bottom:20px}.head h2{margin:0}.head .faint{font-size:14px}.tiny{font-size:14px;color:var(--color-muted);margin:0}
.overview{display:grid;grid-template-columns:minmax(0,5fr) minmax(0,7fr);gap:var(--gap)}
.score{display:flex;flex-direction:column;align-items:center;text-align:center}.score h2{align-self:flex-start}.score .ring{margin-top:auto}.score .scoreline{margin-bottom:auto}
.ring{position:relative;width:208px;height:208px;margin:4px 0 20px}.ring svg{width:100%;height:100%}.ring b{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;font-family:var(--font-display);font-size:64px;font-weight:600;letter-spacing:-.04em;line-height:1;font-variant-numeric:tabular-nums}.ring b small{font-size:14px;font-weight:400;letter-spacing:0;color:var(--color-muted);margin-top:8px}
.ring .track{stroke:var(--color-paper-3)}.ring .fill{stroke:var(--color-accent)}
.scoreline{display:flex;flex-direction:column;align-items:center;gap:8px;font-size:15px;color:var(--color-ink-2)}
.chip{font-size:13px;font-weight:600;border-radius:var(--radius-pill);padding:4px 12px;white-space:nowrap;font-variant-numeric:tabular-nums}.chip.up{color:var(--color-good);background:var(--color-good-soft)}.chip.down{color:var(--color-bad);background:var(--color-bad-soft)}.chip.neutral{color:var(--color-muted);background:var(--color-paper-3)}
.summary .verdict{font-family:var(--font-display);font-size:28px;line-height:1.25;letter-spacing:-.03em;margin:0 0 24px;max-width:24ch;text-wrap:balance}
.checks{list-style:none;margin:0;padding:0;font-size:16px;display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px 24px}.checks li{display:flex;gap:8px;color:var(--color-ink-2)}
.x{color:var(--color-bad);font-weight:600}.ok{color:var(--color-good);font-weight:600}
.todo{margin:24px 0 0;padding-top:20px;border-top:1px solid var(--color-rule)}.todo ol,.reasons{list-style:none;margin:0;padding:0}.todo li,.reasons li{display:flex;gap:12px;padding:8px 0;align-items:baseline}
.n{font-family:var(--font-display);font-weight:600;color:var(--color-accent-deep);min-width:16px;font-variant-numeric:tabular-nums}.btns{display:flex;gap:12px;margin:24px 0 0;flex-wrap:wrap}
.tiles{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:var(--gap);margin-top:var(--gap)}.tile .lab{font-size:15px;color:var(--color-muted)}
.tile .num{font-family:var(--font-display);font-size:44px;font-weight:600;letter-spacing:-.035em;line-height:1;margin:8px 0 20px;font-variant-numeric:tabular-nums}.tile .num small{font-size:17px;color:var(--color-muted);font-weight:400;letter-spacing:0}
.mini{display:grid;gap:8px}.mrow{display:grid;grid-template-columns:88px minmax(0,1fr);gap:12px;align-items:center;font-size:14px;color:var(--color-ink-2)}.mrow span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.scale{position:relative;height:40px}.scale .line{position:absolute;left:0;right:0;top:8px;height:8px;border-radius:4px;background:linear-gradient(90deg,var(--color-good-soft),var(--color-paper-3))}.scale i{position:absolute;top:4px;width:16px;height:16px;margin-left:-8px;border-radius:50%;background:var(--color-accent);border:3px solid var(--color-paper-2)}.scale span{position:absolute;top:24px;font-size:13px;color:var(--color-muted)}.scale .s1{left:0}.scale .s2{right:0}
.qgrid{display:grid;grid-template-columns:repeat(8,minmax(0,1fr));gap:4px}.qgrid i{aspect-ratio:1;border-radius:4px;background:var(--color-paper-3)}.qgrid i.w{background:var(--color-accent)}
.bar{height:8px;background:var(--color-paper-3);border-radius:var(--radius-bar);overflow:hidden;min-width:40px}.bar i{display:block;height:100%;background:var(--color-rival);border-radius:var(--radius-bar)}.bar.me i{background:var(--color-accent)}
.section{margin-top:var(--gap)}.grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:var(--gap);margin-top:var(--gap);align-items:start}
.vs{display:grid;gap:4px}.vrow{display:grid;grid-template-columns:minmax(0,180px) minmax(0,1fr) 48px 56px;gap:16px;align-items:center;padding:8px 12px;border-radius:var(--radius-inner);font-size:16px}.vrow .bar{height:12px}
.vrow .who{font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.vrow .p,.vrow .rk{text-align:right;color:var(--color-muted);font-variant-numeric:tabular-nums}.vrow.me{background:var(--color-accent-soft)}.vrow.me .who{color:var(--color-accent-deep)}.vhead{font-size:13px;padding-top:0;padding-bottom:0}
.stage{padding:12px 0;border-top:1px solid var(--color-rule)}.stage:first-of-type{border-top:0;padding-top:0}.stage .bars{display:grid;grid-template-columns:88px minmax(0,1fr) 44px;gap:8px 12px;align-items:center;margin-top:8px;font-size:14px}
.stage .bars span:first-child,.stage .bars span:nth-child(4){color:var(--color-ink-2);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.stage .bars .p{text-align:right;color:var(--color-muted);font-variant-numeric:tabular-nums}
.wrong{background:var(--color-bad-soft);border-radius:var(--radius-inner);padding:12px 16px;margin-top:12px;font-size:15px}
.senti{display:flex;align-items:baseline;gap:8px;margin:0 0 12px}.senti .big{font-family:var(--font-display);font-size:48px;font-weight:600;letter-spacing:-.035em;line-height:1;font-variant-numeric:tabular-nums}.senti .of{color:var(--color-muted);font-size:15px}
.segs{display:flex;height:12px;border-radius:var(--radius-bar);overflow:hidden;background:var(--color-paper-3);margin:0 0 12px;gap:2px}.segs i{display:block;height:100%;background:var(--c)}
.legend{display:flex;flex-wrap:wrap;gap:8px 16px;font-size:14px;color:var(--color-muted);margin:0 0 16px}.legend span::before{content:"";display:inline-block;width:8px;height:8px;border-radius:2px;margin-right:8px;vertical-align:1px;background:var(--c)}
.tags{margin-top:4px}.tag{display:inline-block;background:var(--color-paper-3);border-radius:var(--radius-pill);padding:4px 12px;font-size:13px;color:var(--color-ink-2);margin:4px 4px 0 0}.tag.g{background:var(--color-good-soft);color:var(--color-good)}.tag.r{background:var(--color-bad-soft);color:var(--color-bad)}
.know{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:24px}.know .v{font-family:var(--font-display);font-size:36px;font-weight:600;letter-spacing:-.03em;line-height:1;font-variant-numeric:tabular-nums}.know .v small{font-size:17px;font-weight:400;color:var(--color-muted);letter-spacing:0}.know .l{font-size:14px;color:var(--color-muted);margin-top:4px}
.stack{display:flex;height:16px;border-radius:var(--radius-bar);overflow:hidden;margin:0 0 16px;background:var(--color-paper-3);gap:2px}.stack i{display:block;height:100%;background:var(--c,var(--color-rival))}
.keys{list-style:none;margin:0;padding:0}.keys li{display:grid;grid-template-columns:12px minmax(0,1fr) 48px;gap:12px;align-items:center;padding:8px 0;border-top:1px solid var(--color-rule);font-size:15px}.keys li:first-child{border-top:0}.keys .p{text-align:right;color:var(--color-muted);font-variant-numeric:tabular-nums}
.key{width:12px;height:12px;border-radius:3px;display:inline-block;background:var(--c,var(--color-rival))}
.trust{width:100%;border-collapse:collapse}.trust td{padding:8px 12px 8px 0;border-top:1px solid var(--color-rule);font-size:15px;vertical-align:middle}.trust tr:first-child td{border-top:0}.trust .dn{font-weight:600;word-break:break-word}.trust .cnt{text-align:right;white-space:nowrap;font-variant-numeric:tabular-nums;color:var(--color-muted)}.trust td:last-child{padding-right:0}
.place{display:flex;justify-content:space-between;align-items:center;gap:16px;padding:12px 0;border-top:1px solid var(--color-rule)}.place:first-of-type{border-top:0;padding-top:0}.place .t{font-weight:600;line-height:1.35;overflow-wrap:anywhere}.place .m{font-size:14px;color:var(--color-muted);margin-top:4px;overflow-wrap:anywhere}
.rd{display:grid;grid-template-columns:minmax(0,1fr) 120px 48px;align-items:center;gap:12px;padding:4px 0;font-size:15px}.rd .bar i{background:var(--color-accent)}.rd .c{text-align:right;color:var(--color-muted);font-variant-numeric:tabular-nums;font-size:14px}
.bn{padding:12px 0;border-top:1px solid var(--color-rule)}.bn:first-of-type{border-top:0}.bn .muted{margin-top:4px;font-size:15px}
.pill{display:inline-block;border-radius:var(--radius-pill);padding:2px 12px;font-size:13px;font-weight:600;white-space:nowrap;font-variant-numeric:tabular-nums}.pill.g{color:var(--color-good);background:var(--color-good-soft)}.pill.r{color:var(--color-bad);background:var(--color-bad-soft)}.pill.y{color:var(--color-warn);background:var(--color-warn-soft)}.pill.n{color:var(--color-muted);background:var(--color-paper-3)}
.warnline{background:var(--color-bad-soft);color:var(--color-bad);border-radius:var(--radius-inner);padding:12px 16px;font-size:14px;margin:0 0 12px}
.acts{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,300px),1fr));gap:12px;margin-bottom:8px}.act{display:flex;gap:12px;background:var(--color-paper);border-radius:var(--radius-inner);padding:16px 20px}.act p{margin:4px 0 0;font-size:15px;color:var(--color-ink-2)}
details{border-top:1px solid var(--color-rule)}details:first-of-type{border-top:0}#fixkit details:first-of-type{border-top:1px solid var(--color-rule);margin-top:16px}
summary{cursor:pointer;list-style:none;display:flex;justify-content:space-between;gap:12px;padding:16px 0;font-weight:600;border-radius:4px;transition:color var(--dur-micro) var(--ease-out)}summary::-webkit-details-marker{display:none}
summary::after{content:"+";font-weight:400;font-size:20px;line-height:1;color:var(--color-muted)}details[open]>summary::after{content:"−"}summary .faint{font-weight:400;font-size:14px;margin-left:auto}summary:hover{color:var(--color-accent-deep)}
details>:not(summary){margin-bottom:16px}
.qt{width:100%;border-collapse:collapse}.qt td{padding:12px 12px 12px 0;border-top:1px solid var(--color-rule);vertical-align:top;font-size:15px}.qt .s{white-space:nowrap;width:64px;text-align:right;padding-right:0}
.plain{margin:0;padding-left:20px}.plain li{padding:2px 0}
pre{white-space:pre-wrap;font-size:13px;line-height:1.6;background:var(--color-paper);border-radius:var(--radius-inner);padding:16px;margin:0;font-family:var(--font-mono)}
.empty{color:var(--color-muted);font-size:15px;margin:0}.sr{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}
.foot{font-size:14px;color:var(--color-muted);line-height:1.6;max-width:75ch;margin:0}.credit{display:flex;gap:16px;font-size:14px;color:var(--color-muted);margin-top:24px}
.center{min-height:100vh;display:flex;align-items:center;justify-content:center;padding:20px}.box{max-width:520px;text-align:center}.box h1{font-size:28px;margin:0 0 12px}.box p{color:var(--color-ink-2)}
.spin{width:44px;height:44px;border-radius:50%;border:4px solid var(--color-accent-soft);border-top-color:var(--color-accent);animation:s 1s linear infinite;margin:0 auto 20px}@keyframes s{to{transform:rotate(360deg)}}
@media (max-width:1080px){.overview{grid-template-columns:minmax(0,1fr)}}
@media (max-width:860px){.tiles,.grid{grid-template-columns:minmax(0,1fr)}}
@media (max-width:760px){:root{--gutter:16px}.card{padding:20px}.wrap{padding-top:28px}h1{font-size:36px}.summary .verdict{font-size:22px}.checks{grid-template-columns:minmax(0,1fr)}.ring{width:176px;height:176px}.ring b{font-size:52px}.vrow{grid-template-columns:minmax(0,96px) minmax(0,1fr) 40px 48px;gap:8px;padding:8px}.rd{grid-template-columns:minmax(0,1fr) 72px 44px}.place{flex-wrap:wrap}}
@media (prefers-reduced-motion:reduce){*,*::before,*::after{animation-duration:.01ms!important;animation-iteration-count:1!important;transition-duration:.01ms!important}}
`;
const shell = (title, inner, extraHead = '') => `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)}</title><meta name="description" content="How often AI assistants recommend this company to buyers, who they name instead, and what to fix.">${extraHead}<style>${css}</style></head><body>${inner}</body></html>`;
const page = (title, inner, extraHead) => [{ json: { contentType: 'text/html; charset=utf-8', body: shell(title, inner, extraHead) } }];

if (status !== 'done') {
  if (status === 'running' && ageMin <= 30) {
    return page('Making your report', `<div class="center"><div class="card box"><div class="spin"></div><h1>Your report for ${esc(entry.company)} is being made</h1><p>AI is answering the buyer questions now. This page refreshes by itself and opens the report when it is ready, usually in 5 to 8 minutes.</p></div></div>`, '<meta http-equiv="refresh" content="15">');
  }
  const body = status === 'running' || status === 'failed'
    ? `<h1>This report could not be finished</h1><p>Something went wrong while the AI answers were being collected. Please try again in a few minutes.</p><p><a class="btn purple" href="${PAGE}">Try again</a></p>`
    : `<h1>Report not found</h1><p>This link is not valid or the report has expired.</p><p><a class="btn purple" href="${PAGE}">Run a new check</a></p>`;
  return page('AI visibility report', `<div class="center"><div class="card box">${body}</div></div>`);
}

const r = entry.data;
const arr = x => Array.isArray(x) ? x : [];
const D = r.D;
const hist = arr(r.history);
const prev = hist.length >= 2 ? hist[hist.length - 2] : null;
const delta = prev ? D.rate - prev.pct : null;
const chip = d => d === null ? `<span class="chip neutral">First check</span>` : d === 0 ? `<span class="chip neutral">No change</span>` : `<span class="chip ${d > 0 ? 'up' : 'down'}">${d > 0 ? '↑ +' : '↓ '}${d} pts</span>`;
const ranks = arr(r.ranks);
const myRank = ranks.find(x => x.isBrand) || null;
const rankOf = name => ranks.find(x => norm(x.name) === norm(name)) || null;
const desc = arr(r.described);
const descOf = name => desc.find(x => norm(x.name) === norm(name) || (x.isBrand && norm(name) === norm(r.name))) || null;
const tonePill = t => t ? `<span class="pill ${t === 'positive' ? 'g' : t === 'negative' ? 'r' : t === 'mixed' ? 'y' : 'n'}">${esc(t.charAt(0).toUpperCase() + t.slice(1))}</span>` : '';
const cat = esc(r.category || 'your category');
const sov = arr(r.sov);
const me = sov.find(x => x.isBrand) || { pct: 0 };
const leaderRow = sov.filter(x => !x.isBrand).sort((a, b) => b.pct - a.pct)[0] || null;
const leaderName = r.leader || (leaderRow || {}).name || '';
const kitEmpty = !(r.actions && r.actions.length) && !(r.faq && r.faq.length) && !r.llms && !r.cmp;
const longDate = (() => { const d = new Date(String(r.date || '')); return isNaN(d) ? esc(r.date || '') : d.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }); })();

// ---- Score ring ----
const C2 = 2 * Math.PI * 36, off = C2 * (1 - r.score.total / 100);
const scoreCard = `<div class="card score"><h2>AI visibility score</h2><div class="ring"><svg role="img" aria-label="AI visibility score ${r.score.total} out of 100" viewBox="0 0 84 84"><circle class="track" cx="42" cy="42" r="36" fill="none" stroke-width="6"/><circle class="fill" cx="42" cy="42" r="36" fill="none" stroke-width="6" stroke-linecap="round" stroke-dasharray="${C2.toFixed(1)}" stroke-dashoffset="${off.toFixed(1)}" transform="rotate(-90 42 42)"/></svg><b aria-hidden="true">${r.score.total}<small>out of 100</small></b></div><div class="scoreline">${chip(delta)}<span>Named in ${D.k} of ${D.n} buyer answers</span></div></div>`;

// ---- In short ----
let verdict;
if (leaderRow && leaderRow.pct > me.pct) verdict = `<b>${esc(leaderRow.name)}</b> gets ${leaderRow.pct}% of the mentions. You get ${me.pct}%.`;
else if (leaderRow && me.pct >= leaderRow.pct && me.pct > 0) verdict = `You lead with ${me.pct}% of the mentions. <b>${esc(leaderRow.name)}</b> has ${leaderRow.pct}%.`;
else verdict = D.k ? `AI names you in ${D.rate}% of buyer answers.` : `AI did not name you in any of ${D.n} buyer answers.`;
const crawl = arr(r.checks).find(c => /crawler/i.test(c.label));
const lines = [];
const leading = !!(D.k && (!leaderRow || me.pct >= leaderRow.pct));
lines.push(!D.k ? [false, `AI did not name you in ${D.n} answers`] : leading ? [true, `AI names you in ${D.rate}% of answers, more than anyone else`] : [false, `AI names you in only ${D.rate}% of answers`]);
lines.push(r.score.recognised === false ? [false, 'AI mixes you up with another company'] : [true, 'AI knows who you are']);
lines.push(r.wrong && r.wrong.length ? [false, `AI states ${r.wrong.length} wrong ${r.wrong.length === 1 ? 'fact' : 'facts'} about you`] : [true, 'No wrong facts about you']);
const readable = arr(r.checks).find(c => /homepage readable/i.test(c.label));
if (readable && readable.status === 'fail') lines.push([false, 'AI sees an almost empty homepage']);
else if (crawl && crawl.status === 'fail') lines.push([false, 'AI crawlers are blocked on your website']);
else if (crawl && crawl.status === 'pass') lines.push([true, 'AI can read your website']);
const actions = arr(r.actions);
const summaryCard = `<div class="card summary">
  <h2>In short</h2>
  <p class="verdict">${verdict}</p>
  <ul class="checks">${lines.map(([g, t]) => `<li><span class="${g ? 'ok' : 'x'}" aria-hidden="true">${g ? '✓' : '✕'}</span><span><span class="sr">${g ? 'Good: ' : 'Problem: '}</span>${esc(t)}</span></li>`).join('')}</ul>
  ${actions.length ? `<div class="todo"><h3>Do these first</h3><ol>${actions.slice(0, 3).map((x, i) => `<li><span class="n">${i + 1}</span><span>${esc(x.title)}</span></li>`).join('')}</ol></div>` : ''}
  <div class="btns">${kitEmpty ? '' : '<a class="btn purple" href="#fixkit">See how to fix it</a>'}<a class="btn" href="#details">All questions</a></div>
</div>`;

// ---- Three small tiles ----
const disc = arr(r.questions).filter(p => p.kind === 'discovery');
const cust = arr(r.questions).filter(p => p.kind === 'custom');
const avg = myRank && myRank.avg ? Number(myRank.avg) : null;
const tiles = `<div class="tiles">
  <div class="card tile"><div class="lab">Share of mentions</div><div class="num">${me.pct}%</div>
    <div class="mini" role="img" aria-label="You ${me.pct}%${leaderRow ? ', ' + esc(leaderRow.name) + ' ' + leaderRow.pct + '%' : ''}">
      <div class="mrow"><span>You</span><div class="bar me"><i style="width:${Math.max(2, me.pct)}%"></i></div></div>
      ${leaderRow ? `<div class="mrow"><span>${esc(leaderRow.name)}</span><div class="bar"><i style="width:${Math.max(2, leaderRow.pct)}%"></i></div></div>` : ''}
    </div></div>
  <div class="card tile"><div class="lab">Your spot in AI’s list</div><div class="num">${avg ? '#' + avg : '–'}</div>
    ${avg ? `<div class="scale" role="img" aria-label="Average position ${avg} on a scale from 1 to 10"><div class="line"></div><i style="left:${Math.min(100, Math.max(0, (avg - 1) / 9 * 100))}%"></i><span class="s1">#1</span><span class="s2">#10</span></div>` : '<p class="tiny">AI did not name you, so there is no position.</p>'}</div>
  <div class="card tile"><div class="lab">Questions won</div><div class="num">${r.won}<small> of ${r.wonOf}</small></div>
    <div class="qgrid" role="img" aria-label="${r.won} of ${r.wonOf} buyer questions named you">${disc.map(p => `<i class="${p.mentions ? 'w' : ''}" title="${esc(p.q)}"></i>`).join('')}</div></div>
</div>`;

// ---- Who AI recommends ----
const vsCard = `<div class="card section"><div class="head"><h2>Who AI recommends</h2><span class="faint">Share of mentions</span></div>
  <div class="vs" role="table" aria-label="Share of mentions and average position"><div class="vrow vhead" role="row"><span></span><span></span><span class="p">Share</span><span class="rk">Spot</span></div>${sov.map(x => {
    const rk = rankOf(x.isBrand ? r.name : x.name);
    return `<div class="vrow${x.isBrand ? ' me' : ''}"><span class="who">${x.isBrand ? 'You' : esc(x.name)}</span><div class="bar${x.isBrand ? ' me' : ''}"><i style="width:${Math.max(2, x.pct)}%"></i></div><span class="p">${x.pct}%</span><span class="rk">${rk && rk.avg ? '#' + rk.avg : '–'}</span></div>`;
  }).join('')}</div>
  ${r.marketplaces ? `<p class="tiny" style="margin-top:16px">Left out: ${r.marketplaces.names.map(x => esc(x.name)).join(', ')}. They show up in ${r.marketplaces.answers} of ${r.marketplaces.of} answers.</p>` : ''}
</div>`;

// ---- Where you lose buyers / why AI picks the leader ----
const stages = arr(r.stages).filter(s => s.n);
const stageCard = `<div class="card"><h2>Where you lose buyers</h2>
${stages.length ? stages.map(st => `<div class="stage"><b>${esc(st.label)}</b>
  <div class="bars"><span>You</span><div class="bar me"><i style="width:${Math.max(2, st.rate)}%"></i></div><span class="p">${st.rate}%</span>
  ${st.leader ? `<span title="${esc(st.leader)}">${esc(st.leader)}</span><div class="bar"><i style="width:${Math.max(2, st.leaderRate)}%"></i></div><span class="p">${st.leaderRate}%</span>` : ''}</div></div>`).join('') : '<p class="empty">Not enough answers to split by stage.</p>'}</div>`;
const reasons = arr(r.leaderReasons);
const leaderCard = leaderName ? `<div class="card"><h2>Why AI picks ${esc(leaderName)}</h2>
${reasons.length ? `<ol class="reasons">${reasons.map((x, i) => `<li><span class="n">${i + 1}</span><span>${esc(x.reason)}</span></li>`).join('')}</ol>` : '<p class="empty">This part could not be read this time.</p>'}
${r.wrong && r.wrong.length ? r.wrong.map(w => `<div class="wrong"><b>AI said:</b> ${esc(w.claim)}<br><span class="muted"><b>Your website says:</b> ${esc(w.website_says)}</span></div>`).join('') : ''}</div>`
  : (r.wrong && r.wrong.length ? `<div class="card"><h2>What AI gets wrong</h2>${r.wrong.map(w => `<div class="wrong"><b>AI said:</b> ${esc(w.claim)}<br><span class="muted"><b>Your website says:</b> ${esc(w.website_says)}</span></div>`).join('')}</div>` : '');

// ---- Tone / does AI know you ----
const meD = desc.find(x => x.isBrand) || null;
const st = meD && meD.sentiment;
const toneCard = `<div class="card"><div class="head"><h2>Tone</h2>${meD ? tonePill(meD.tone) : ''}</div>
${st && st.n ? (() => {
    const w = x => Math.round(x / st.n * 100);
    const tags = arr(meD.praise).map(x => `<span class="tag g">${esc(x)}</span>`).concat(arr(meD.criticism).map(x => `<span class="tag r">${esc(x)}</span>`));
    return `<div class="senti"><span class="big">${st.score}</span><span class="of">out of 100</span></div>
  <div class="segs" role="img" aria-label="${st.pos} positive, ${st.neu} neutral, ${st.neg} negative sentences"><i style="width:${w(st.pos)}%;--c:var(--color-pos)"></i><i style="width:${w(st.neu)}%;--c:var(--color-neu)"></i><i style="width:${w(st.neg)}%;--c:var(--color-neg)"></i></div>
  <div class="legend"><span style="--c:var(--color-pos)">${st.pos} good</span><span style="--c:var(--color-neu)">${st.neu} neutral</span><span style="--c:var(--color-neg)">${st.neg} bad</span></div>
  ${tags.length ? `<div class="tags">${tags.join('')}</div>` : ''}
  ${st.n < 5 ? `<p class="tiny" style="margin-top:12px">Based on only ${st.n} ${st.n === 1 ? 'sentence' : 'sentences'}, so treat the tone as a rough signal.</p>` : ''}`;
  })() : '<p class="empty">AI did not say enough about you in buyer answers to judge its tone.</p>'}</div>`;
const K = r.knowledge;
const knowLevel = K && K.n ? (K.known / K.n >= 0.8 && K.avgSentences >= 4 ? 'Knows you well' : K.known / K.n >= 0.5 ? 'Knows a little' : 'Barely knows you') : '';
const knowCard = `<div class="card"><div class="head"><h2>Does AI know you?</h2>${knowLevel ? `<span class="pill ${/well/.test(knowLevel) ? 'g' : /little/.test(knowLevel) ? 'y' : 'r'}">${knowLevel}</span>` : ''}</div>
${K && K.n ? `<div class="know">
  <div><div class="v">${K.known}<small>/${K.n}</small></div><div class="l">answers described you</div></div>
  <div><div class="v">${K.avgSentences}</div><div class="l">sentences each</div></div>
  <div><div class="v">${K.details}</div><div class="l">facts given</div></div>
  <div><div class="v">${K.sites}</div><div class="l">sites read, ${K.ownSite ? 'yours included' : 'never yours'}</div></div>
</div>` : '<p class="empty">No answers came back for questions about you by name.</p>'}</div>`;

// ---- Where AI looks / sites AI trusts ----
const TYPE_VAR = { 'Forums and Q&A': 'forums', 'Video and social': 'social', 'News and media': 'news', 'Review sites': 'reviews', 'Marketplaces and directories': 'market', 'Competitor websites': 'rivals', 'Your website': 'own', 'Wikipedia': 'wiki', 'Government and education': 'gov', 'Blogs and other sites': 'blogs' };
const cv = t => `var(--color-src-${TYPE_VAR[t] || 'blogs'})`;
const types = arr(r.sourceTypes);
const looksCard = `<div class="card"><h2>Where AI looks</h2>
${types.length ? `<div class="stack" role="img" aria-label="${esc(types.map(t => t.type + ' ' + t.pct + '%').join(', '))}">${types.map(t => `<i style="width:${t.pct}%;--c:${cv(t.type)}"></i>`).join('')}</div>
<ul class="keys">${types.slice(0, 5).map(t => `<li><span class="key" style="--c:${cv(t.type)}"></span><span>${esc(t.type)}</span><span class="p">${t.pct}%</span></li>`).join('')}</ul>` : '<p class="empty">No sources were returned.</p>'}</div>`;
const trusted = arr(r.trusted).slice(0, 5);
const trustCard = `<div class="card"><h2>Sites AI trusts</h2>
${trusted.length ? `<table class="trust">${trusted.map(t => `<tr><td class="dn">${esc(t.domain)}</td><td class="cnt">${t.total}×</td><td class="cnt">${t.withYou ? '<span class="pill g">With you</span>' : '<span class="pill r">Not you</span>'}</td></tr>`).join('')}</table>` : '<p class="empty">AI did not cite outside sites this time.</p>'}</div>`;

// ---- Get mentioned here / website check ----
// Product and store listings on marketplaces are not places to get mentioned; skip them.
const isListing = u => /(amazon\.|flipkart\.|myntra\.|meesho\.|nykaa\.|jiomart\.|blinkit\.|zeptonow\.)/i.test(u || '') && /\/(dp|gp|stores|p|product|prn|s)(\/|\?|$)|[?&](k|q)=/i.test(u || '');
// A title only counts if it reads like words (no "ref=", ids or codes).
const okTitle = t => t && !/[=&]/.test(t) && (t.match(/[a-z]{3,}/gi) || []).length >= 2;
const places = arr(r.pages).filter(p => !isListing(p.url)).slice(0, 3).map(p => ({ t: okTitle(p.title) ? p.title : 'A page on ' + p.domain, m: p.rivals && p.rivals.length ? 'Names ' + p.rivals.join(', ') : p.domain, url: p.url }))
  .concat(arr(r.opportunities).slice(0, 3).map(o => ({ t: o.title || (o.site === 'reddit' ? 'Reddit thread' : 'Quora answer page'), m: o.place + (o.mentioned ? ' · you were named' : ''), url: o.url })))
  .filter(p => p.url).slice(0, 5);
const placesCard = `<div class="card"><h2>Get mentioned here</h2>
${places.length ? places.map(p => `<div class="place"><div><div class="t">${esc(p.t)}</div><div class="m">${esc(p.m)}</div></div><a class="btn sm" href="${esc(p.url)}" target="_blank" rel="noopener">Open<span class="sr"> ${esc(p.t)}</span></a></div>`).join('')
  : `<p class="empty">AI read no outside pages or threads for the questions you lost. Questions with open ground:</p>${arr(r.lost).map(x => `<div class="place"><div class="t" style="font-weight:400">${esc(x.q)}</div></div>`).join('')}`}</div>`;
const A = r.audit;
const siteCard = A ? `<div class="card"><div class="head"><h2>Website check</h2><span class="pill ${A.score >= 75 ? 'g' : A.score >= 50 ? 'y' : 'r'}">${A.score}/100</span></div>
  ${A.jsDependent ? `<p class="warnline"><b>Most AI crawlers see an almost empty page.</b> Your homepage shows only ${A.words} words before JavaScript runs.</p>` : ''}
  ${arr(A.categories).map(c => `<div class="rd"><span class="l">${esc(c.label)}</span><div class="bar"><i style="width:${Math.round(c.got / c.max * 100)}%"></i></div><span class="c">${c.got}/${c.max}</span></div>`).join('')}
  ${arr(A.fixes).length ? `<h3 style="margin:20px 0 4px">Quick wins</h3>${A.fixes.slice(0, 3).map(f => `<div class="bn"><b>${esc(f.label)}</b> <span class="pill n">+${f.points} pts</span></div>`).join('')}` : '<p class="empty">Every check passed.</p>'}
</div>` : `<div class="card"><div class="head"><h2>Website check</h2><span class="pill n">${r.score.ready}% ready</span></div>
  <table class="qt">${arr(r.checks).map(c => `<tr><td><b>${esc(c.label)}</b><br><span class="muted">${esc(c.detail)}</span></td><td class="s"><span class="pill ${c.status === 'pass' ? 'g' : c.status === 'fail' ? 'r' : 'y'}">${c.status === 'pass' ? 'Pass' : c.status === 'fail' ? 'Fix' : 'Check'}</span></td></tr>`).join('')}</table></div>`;

// ---- Fix kit ----
const fixkit = kitEmpty ? '' : `<div class="card section" id="fixkit"><h2>How to fix it</h2>
  ${actions.length ? `<div class="acts">${actions.map((x, i) => `<div class="act"><span class="n">${i + 1}</span><div><b>${esc(x.title)}</b><p>${esc(x.how || x.why || '')}</p></div></div>`).join('')}</div>` : ''}
  ${arr(r.faq).length ? `<details><summary>FAQ answers for your website <span class="faint">${r.faq.length}</span></summary>${r.faq.map(f => `<div class="bn"><b>${esc(f.q)}</b><div class="muted">${esc(f.a)}</div></div>`).join('')}</details>` : ''}
  ${r.cmp ? `<details><summary>Comparison page outline</summary><p style="margin:8px 0"><b>${esc(r.cmp.title || '')}</b></p><ol class="plain">${arr(r.cmp.sections).map(x => `<li>${esc(x)}</li>`).join('')}</ol></details>` : ''}
  ${r.llms ? `<details><summary>Draft llms.txt file</summary><p class="tiny" style="margin:8px 0">Upload to ${esc((r.website || 'your site').replace(/\/$/, ''))}/llms.txt</p><pre>${esc(r.llms)}</pre></details>` : ''}
</div>`;

// ---- Details ----
const qRows = list => `<table class="qt">${list.map(p => `<tr><td>${esc(p.q)}</td><td class="s"><span class="pill ${p.mentions ? 'g' : 'r'}">${p.mentions}/${p.runs}</span></td></tr>`).join('')}</table>`;
const searches = arr(r.searches).slice(0, 10);
const details = `<div class="card section" id="details"><h2>Details</h2>
  <details><summary>All ${disc.length} buyer questions <span class="faint">named you / ${r.runs} tries</span></summary>${qRows(disc)}</details>
  ${cust.length ? `<details><summary>Your own questions <span class="faint">${cust.length}</span></summary>${qRows(cust)}</details>` : ''}
  <details><summary>What AI says when asked about you</summary>${arr(r.byName).map(b => `<div class="bn"><b>${esc(b.q)}</b><div class="muted">${esc(b.gist || 'No answer came back.')}</div></div>`).join('')}</details>
  <details><summary>What AI searched <span class="faint">${r.searchTotal || 0}</span></summary>${searches.length ? searches.map(x => `<div class="bn">${esc(x.q)} <span class="faint">${x.count}×</span></div>`).join('') : '<p class="empty">AI did not report its searches this time.</p>'}</details>
  <details><summary>How this was measured</summary><p class="foot">${D.questions} standard buyer questions for ${cat} in ${esc(r.market)}, each asked ${r.runs} times to an AI assistant with live web search (DeepSeek with live web search) on ${longDate}. ${D.steadyCount} of ${D.questions} questions gave the same result in every run. Likely range: ${D.range[0]} to ${D.range[1]}% (95% confidence). Score = 60% share of buyer answers that name you + 20% website readiness + 20% whether AI knows you by name. Spot is your average place in AI’s list, counted only when you are named. Questions that name you do not count towards the score. ${r.failedCalls ? r.failedCalls + ' AI calls failed and are excluded. ' : ''}${r.unsourced ? r.unsourced + ' of ' + D.n + ' buyer answers got no web results, so AI answered those from what it already knew. ' : ''}AI answers change between runs, so the percentage matters, not any single answer.</p></details>
</div>`;

const html = `<main class="wrap">
  <div class="top"><div><p class="kicker">AI visibility report, ${longDate}</p><h1>${esc(r.name)}</h1><div class="meta-row">${r.category ? `<span>${esc(r.category)}</span>` : ''}<span>${esc(r.market)}</span>${r.website ? `<a href="${esc(r.website)}" target="_blank" rel="noopener">${esc(r.website.replace(/^https?:\/\//, '').replace(/\/$/, ''))}</a>` : ''}</div></div>
  <a class="btn" href="${PAGE}">Check another company</a></div>
  <div class="overview">${scoreCard}${summaryCard}</div>
  ${tiles}
  ${vsCard}
  <div class="grid">${stageCard}${leaderCard}</div>
  <div class="grid">${toneCard}${knowCard}</div>
  <div class="grid">${looksCard}${trustCard}</div>
  <div class="grid">${placesCard}${siteCard}</div>
  ${fixkit}
  ${details}
  <p class="credit"><span>Made by Avi Malhotra</span><a href="https://avimalhotra.com">avimalhotra.com</a></p>
</main>
<script>(function(){function o(){var h=location.hash&&document.getElementById(location.hash.slice(1));if(h&&h.id==='details'){var d=h.querySelector('details');if(d)d.open=true;}}window.addEventListener('hashchange',o);o();})();</script>`;

return page(`${r.name}: AI visibility report`, html);
