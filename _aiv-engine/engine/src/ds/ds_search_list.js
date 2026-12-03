/*HELPERS*/
/*DSCOMMON*/
// Step 2: one item per unique search query, so the search node can run them one by one.
// Repeat runs of the same question usually write the same queries, so identical queries are searched once
// and the results are shared (fewer requests, so the search engines don't rate-limit us).
const plan = $('__PLAN__').all().map(x => x.json);
const res = $input.all().map(x => x.json || {});
const out = [], byKey = {};
plan.forEach((p, i) => {
  const parsed = parseJson(dsText(res[i])) || {};
  let qs = (Array.isArray(parsed.queries) ? parsed.queries : []).map(q => String(q || '').replace(/\s+/g, ' ').trim()).filter(q => q.length >= 3).slice(0, 2);
  if (!qs.length) qs = [p.prompt.replace(/\s+/g, ' ').split(' ').slice(0, 12).join(' ')];
  for (const q of [...new Set(qs.map(x => x.slice(0, 200)))]) {
    const key = (p.lang || '') + '|' + q.toLowerCase();
    if (byKey[key]) { if (!byKey[key].is.includes(i)) byKey[key].is.push(i); continue; }
    byKey[key] = { i, is: [i], q, lang: p.lang };
    out.push({ json: byKey[key] });
  }
});
return out;
