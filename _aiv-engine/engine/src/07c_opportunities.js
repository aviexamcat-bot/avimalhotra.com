/*HELPERS*/
// Turn the redirect links into real threads and pages with readable titles.
const s = $('Score').first().json;
const list = Array.isArray(s.community) ? s.community : [];
const pageList = Array.isArray(s.pages) ? s.pages : [];
const res = $input.all().map(i => i.json || {});
const cap = t => { t = String(t || '').trim(); return t ? t.charAt(0).toUpperCase() + t.slice(1) : t; };
const locOf = (r, fb) => { const h = (r || {}).headers || {}; const u = String(h.location || h.Location || ''); if (/^https?:\/\//i.test(u)) return u; const f = String(fb || ''); return /^https?:\/\//i.test(f) && !/vertexaisearch/i.test(f) ? f : ''; };

const out = [];
const seen = new Set();
list.forEach((c, i) => {
  const url = locOf(res[i], c.uri);
  let place = c.site === 'reddit' ? 'Reddit' : 'Quora', title = '';
  const m = url.match(/reddit\.com\/r\/([^\/]+)\/comments\/[^\/]+\/([^\/?#]+)/i);
  if (m) { place = 'r/' + m[1]; title = cap(decodeURIComponent(m[2]).replace(/_/g, ' ')); }
  const q = url.match(/quora\.com\/(?:[^\/]+\/)?([^\/?#]+)(?:\/answer\/|$|\?)/i) || url.match(/quora\.com\/([^\/?#]+)/i);
  if (!m && q && !/^(profile|topic|spaces?|q)$/i.test(q[1])) { title = cap(decodeURIComponent(q[1]).replace(/-/g, ' ')); }
  const k = url || c.uri;
  if (seen.has(k)) return;
  seen.add(k);
  out.push({ place, title: title.slice(0, 140), url, site: c.site, q: c.q, label: c.label, mentioned: c.mentioned });
});
out.sort((a, b) => (b.title ? 1 : 0) - (a.title ? 1 : 0));

// A readable title from the page address: the last meaningful part of the path.
const titleOf = (url, domain) => {
  try {
    const u = new URL(url);
    const parts = u.pathname.split('/').filter(Boolean).map(p => decodeURIComponent(p).replace(/\.(html?|php|aspx?)$/i, ''));
    const good = parts.reverse().find(p => /[a-z]{3,}/i.test(p) && /[-_ ]/.test(p) && !/^\d+$/.test(p));
    if (!good) return '';
    return cap(good.replace(/[-_]+/g, ' ').replace(/\b[0-9a-f]{8,}\b/gi, '').replace(/\s+/g, ' ').trim()).slice(0, 120);
  } catch (e) { return ''; }
};
const byUrl = new Map();
pageList.forEach((p, j) => {
  const url = locOf(res[list.length + j], p.uri);
  const key = url || p.uri;
  const cur = byUrl.get(key);
  if (cur) { cur.count++; for (const r of p.rivals) if (!cur.rivals.includes(r)) cur.rivals.push(r); return; }
  byUrl.set(key, { url, domain: hostOf(url).replace(/^www\./, '') || p.domain, type: p.type, title: url ? titleOf(url, p.domain) : '', q: p.q, rivals: p.rivals.slice(), count: 1 });
});
const pages = [...byUrl.values()].filter(p => p.url)
  .sort((a, b) => b.count - a.count || (b.title ? 1 : 0) - (a.title ? 1 : 0)).slice(0, 8)
  .map(p => ({ ...p, rivals: p.rivals.slice(0, 3) }));

return [{ json: { opportunities: out.slice(0, 6), pages } }];
