/*HELPERS*/
/*DSCOMMON*/
// Turn each DeepSeek reply into the same shape the rest of the workflow reads (text, searches, cited sources).
const meta = $('__REQ__').all().map(x => x.json);
const res = $input.all().map(x => x.json || {});
return meta.map((m, i) => {
  const r = res[i] || {};
  const raw = dsText(r);
  if (!raw) {
    const err = r.error || {};
    return { json: { error: { code: err.code || r.statusCode || 500, message: String(err.message || r.message || 'DeepSeek returned no answer').slice(0, 300), status: 'DEEPSEEK_ERROR' } } };
  }
  const sources = Array.isArray(m.sources) ? m.sources : [];
  const isJson = /^[\[{]/.test(raw.replace(/^```(json)?\s*/i, ''));
  const cited = [];
  let text = raw;
  if (!isJson) {
    text = raw.replace(/\s*\[(\d{1,2}(?:\s*[,–-]\s*\d{1,2})*)\]/g, (all, nums) => {
      for (const n of nums.split(/[,–-]/)) { const k = parseInt(n, 10); if (k >= 1 && k <= sources.length && !cited.includes(k)) cited.push(k); }
      return '';
    });
  }
  const used = cited.length ? cited.map(k => sources[k - 1]) : sources.slice(0, Math.min(sources.length, 5));
  const u = r.usage || {};
  return { json: {
    candidates: [{ content: { parts: [{ text }] }, finishReason: (((r.choices || [])[0] || {}).finish_reason || '').toUpperCase(),
      groundingMetadata: { webSearchQueries: m.queries || [], groundingChunks: used.map(s => ({ web: { uri: s.uri, title: hostOf(s.uri).replace(/^www\./, '') } })) } }],
    usageMetadata: { promptTokenCount: u.prompt_tokens || 0, candidatesTokenCount: u.completion_tokens || 0, thoughtsTokenCount: 0, cachedContentTokenCount: u.prompt_cache_hit_tokens || 0 },
    modelVersion: r.model || DS_MODEL
  } };
});
