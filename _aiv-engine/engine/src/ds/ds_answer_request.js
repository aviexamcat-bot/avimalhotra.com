/*HELPERS*/
/*DSCOMMON*/
// Step 3: give DeepSeek the search results and the user's message, and ask for a normal assistant answer with numbered citations.
const plan = $('__PLAN__').all().map(x => x.json);
const list = $('__LIST__').all().map(x => x.json);
const res = $input.all().map(x => x.json || {});
const today = new Date().toISOString().slice(0, 10);
const per = plan.map(() => ({ queries: [], lists: [] }));
list.forEach((l, k) => {
  const r = res[k] || {};
  const rs = (Array.isArray(r.results) ? r.results : []).filter(x => /^https?:\/\//i.test(String(x.url || '')));
  for (const i of (Array.isArray(l.is) ? l.is : [l.i])) if (per[i]) { per[i].queries.push(l.q); per[i].lists.push(rs); }
});
return plan.map((p, i) => {
  const seen = new Set(), sources = [];
  const lists = per[i].lists;
  for (let rank = 0; sources.length < 8 && lists.some(l => rank < l.length); rank++) {
    for (const l of lists) {
      const x = l[rank];
      if (!x || sources.length >= 8) continue;
      const key = String(x.url).replace(/[#?].*$/, '').replace(/\/$/, '').toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      sources.push({ uri: String(x.url), title: String(x.title || '').slice(0, 160), snippet: String(x.content || '').replace(/\s+/g, ' ').slice(0, 320), published: String(x.publishedDate || '').slice(0, 10) });
    }
  }
  const block = sources.length
    ? sources.map((s, n) => `[${n + 1}] ${s.title}\n${s.uri}${s.published ? ' (' + s.published + ')' : ''}\n${s.snippet}`).join('\n\n')
    : '(no results came back)';
  const sys = `You are a helpful AI assistant with live web search, like ChatGPT or Gemini. Today is ${today}.
Answer the user's message the way a good assistant would: direct and specific, naming the actual brands, companies, stores, platforms or products you would recommend, with short reasons.
Use the web search results below as your main evidence, and your own knowledge where they are thin. When a sentence relies on a result, put its number in square brackets right after it, like [2]. Never mention that you were given search results.
If the message asks for JSON, return only that JSON, with no citation numbers inside it.

WEB SEARCH RESULTS
${block}`;
  const body = { model: DS_MODEL, thinking: { type: 'disabled' }, max_tokens: p.json ? 8000 : 1600,
    messages: [{ role: 'system', content: sys }, { role: 'user', content: p.prompt }] };
  if (p.json) body.response_format = { type: 'json_object' };
  return { json: { i, queries: per[i].queries, sources, dsBody: body } };
});
