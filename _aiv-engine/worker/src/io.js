// Network calls, returning the same shapes the n8n HTTP Request nodes returned
// (with "never error": failures come back as { error: { ... } } instead of stopping the run).

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const UA = 'Mozilla/5.0 (compatible; AIVisibilityCheck/1.0; +https://avimalhotra.com)';

async function withTimeout(ms, fn) {
  const ac = new AbortController();
  const t = setTimeout(() => ac.abort(), ms);
  try { return await fn(ac.signal); } finally { clearTimeout(t); }
}

// Run fn over items, at most n at a time, keeping the order.
export async function pool(items, n, fn) {
  const out = new Array(items.length);
  let next = 0;
  const worker = async () => {
    while (next < items.length) {
      const i = next++;
      try { out[i] = await fn(items[i], i); } catch (e) { out[i] = { error: { message: String(e && e.message || e).slice(0, 300) } }; }
    }
  };
  await Promise.all(Array.from({ length: Math.max(1, Math.min(n, items.length)) }, worker));
  return out;
}

// DeepSeek chat completion. n8n retried up to 3 times, 5 seconds apart, with a 240-second timeout.
export async function dsCall(env, body) {
  const url = env.DS_URL || 'https://api.deepseek.com/chat/completions';
  let last = null;
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      const res = await withTimeout(240000, (signal) => fetch(url, {
        method: 'POST', signal,
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + env.DEEPSEEK_API_KEY },
        body: JSON.stringify(body),
      }));
      const text = await res.text();
      let data = null;
      try { data = JSON.parse(text); } catch (e) { data = null; }
      if (res.ok && data) return data;
      last = { error: { code: res.status, message: String((data && data.error && data.error.message) || text || res.statusText).slice(0, 300) } };
      if (res.status !== 429 && res.status < 500) return last; // a bad request will not get better by retrying
    } catch (e) {
      last = { error: { code: 0, message: String(e && e.message || e).slice(0, 300) } };
    }
    if (attempt < 3) await sleep(5000 * attempt);
  }
  return last;
}

// Web search, returned in the SearXNG shape the step code reads: { results: [{ url, title, content, publishedDate }] }.
// SEARCH_PROVIDER = "deepseek" (default, DeepSeek Search API) or "serper" (Google results via serper.dev).
export async function webSearch(env, q, lang) {
  const provider = String(env.SEARCH_PROVIDER || 'deepseek').toLowerCase();
  const query = String(q || '').slice(0, 128);
  if (!query.trim()) return { results: [] };
  for (let attempt = 1; attempt <= 2; attempt++) {
    try {
      if (provider === 'serper') {
        const gl = (String(lang || '').split('-')[1] || '').toLowerCase();
        const res = await withTimeout(25000, (signal) => fetch('https://google.serper.dev/search', {
          method: 'POST', signal,
          headers: { 'Content-Type': 'application/json', 'X-API-KEY': env.SERPER_API_KEY || '' },
          body: JSON.stringify(Object.assign({ q: query, num: 10, hl: 'en' }, gl ? { gl } : {})),
        }));
        const d = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error('search ' + res.status + ' ' + String(d.message || '').slice(0, 120));
        return { results: (d.organic || []).map((x) => ({ url: x.link, title: x.title || '', content: x.snippet || '', publishedDate: x.date || '' })) };
      }
      const res = await withTimeout(25000, (signal) => fetch(env.DS_SEARCH_URL || 'https://api.deepseek.com/v1/tools/search', {
        method: 'POST', signal,
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + env.DEEPSEEK_API_KEY },
        body: JSON.stringify({ query, count: 10 }),
      }));
      const d = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error('search ' + res.status + ' ' + String((d.error && d.error.message) || '').slice(0, 120));
      return { results: (d.results || []).map((x) => ({ url: x.url, title: x.title || '', content: x.summary || x.snippet || '', publishedDate: x.date ? String(x.date).slice(0, 10) : '' })) };
    } catch (e) {
      if (attempt === 2) return { error: { message: String(e && e.message || e).slice(0, 300) } };
      await sleep(3000);
    }
  }
}

// GET a web page as text (homepage, robots.txt, llms.txt). n8n: full response, follow redirects, 20 s.
export async function fetchPage(url) {
  if (!/^https?:\/\/[^\s]+$/i.test(String(url || '')) || /\.invalid(\/|$)/i.test(url)) return { error: { message: 'Invalid URL' } };
  try {
    return await withTimeout(20000, async (signal) => {
      const res = await fetch(url, { redirect: 'follow', signal, headers: { 'User-Agent': UA, Accept: 'text/html,text/plain,*/*' } });
      const headers = {};
      res.headers.forEach((v, k) => { headers[k] = v; });
      let body = await res.text();
      if (body.length > 1500000) body = body.slice(0, 1500000);
      return { statusCode: res.status, headers, body };
    });
  } catch (e) {
    return { error: { message: String(e && e.message || e).slice(0, 300) } };
  }
}

// Where a link points, without following it. n8n: no redirects, 10 s.
export async function resolveLink(url) {
  if (!/^https?:\/\//i.test(String(url || ''))) return { error: { message: 'Invalid URL' } };
  try {
    return await withTimeout(10000, async (signal) => {
      const res = await fetch(url, { redirect: 'manual', signal, headers: { 'User-Agent': UA } });
      const loc = res.headers.get('location') || '';
      try { await res.body?.cancel(); } catch (e) {}
      return { statusCode: res.status, headers: loc ? { location: loc } : {}, body: '' };
    });
  } catch (e) {
    return { error: { message: String(e && e.message || e).slice(0, 300) } };
  }
}
