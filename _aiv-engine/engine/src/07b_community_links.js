// Every Reddit/Quora thread and every page to get onto comes back from Gemini as a redirect link.
// One item per link, so the next node can read where each one really points.
const s = $('Score').first().json;
const list = (Array.isArray(s.community) ? s.community : []).map(c => ({ url: c.uri }))
  .concat((Array.isArray(s.pages) ? s.pages : []).map(p => ({ url: p.uri })));
if (!list.length) return [{ json: { url: '', skip: true } }];
return list.map((c, i) => ({ json: { url: c.url, i } }));
