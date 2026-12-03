// ---- AI readiness audit ----
// Ported from the open-source GEO Optimizer audit by Auriti Labs (MIT licence,
// github.com/Auriti-Labs/geo-optimizer-skill): same checks and point weights (scoring v3),
// limited to what can be read from the homepage, robots.txt and llms.txt.
// Checks that need extra fetches (Google indexing, /ai/ discovery files, llms-full.txt) are left out,
// and the score is scaled to 100 over the checks that apply.
function aiReadiness(html, robotsBody, robotsFound, llmsBody, hasLlmsFile, pageUrl) {
  const strip = h => h.replace(/<(script|style|noscript|template|svg)[\s\S]*?<\/\1>/gi, ' ').replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&#39;|&apos;/g, "'").replace(/&quot;/g, '"').replace(/&[a-z#0-9]+;/gi, ' ')
    .replace(/\s+/g, ' ').trim();
  const attr = (tag, name) => { const m = tag.match(new RegExp('\\b' + name + '\\s*=\\s*(?:"([^"]*)"|\'([^\']*)\'|([^\\s>]+))', 'i')); return m ? (m[1] ?? m[2] ?? m[3] ?? '') : ''; };
  const tagsOf = name => html.match(new RegExp('<' + name + '\\b[^>]*>', 'gi')) || [];
  const metaBy = (key, val) => tagsOf('meta').find(t => attr(t, key).toLowerCase() === val);
  const inner = name => { const m = html.match(new RegExp('<' + name + '\\b[^>]*>([\\s\\S]*?)<\\/' + name + '>', 'i')); return m ? strip(m[1]) : ''; };
  const bodyHtml = (html.match(/<body\b[^>]*>([\s\S]*)<\/body>/i) || [, html])[1];
  const text = strip(bodyHtml);
  const words = text ? text.split(/\s+/) : [];

  // JSON-LD, with @graph and arrays flattened
  const schemas = [];
  for (const m of html.matchAll(/<script[^>]+type\s*=\s*["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)) {
    try {
      const j = JSON.parse(m[1].trim());
      const walk = x => { if (Array.isArray(x)) x.forEach(walk); else if (x && typeof x === 'object') { if (Array.isArray(x['@graph'])) x['@graph'].forEach(walk); if (x['@type']) schemas.push(x); } };
      walk(j);
    } catch (e) {}
  }
  const typesOf = s => (Array.isArray(s['@type']) ? s['@type'] : [s['@type']]).map(String);
  const ORG = ['Organization', 'Corporation', 'LocalBusiness', 'OnlineStore', 'Store', 'NGO', 'EducationalOrganization', 'ProfessionalService', 'RealEstateAgent'];
  const ART = ['Article', 'BlogPosting', 'NewsArticle', 'TechArticle', 'ScholarlyArticle'];
  const find = list => schemas.filter(s => typesOf(s).some(t => list.includes(t)));
  const orgs = find(ORG), sites = find(['WebSite']), faqs = find(['FAQPage']), arts = find(ART);

  const items = [];
  const add = (cat, label, max, got, fix) => items.push({ cat, label, max, got: Math.max(0, Math.min(max, got)), fix });

  // Robots: the bots that fetch pages to cite them in answers
  const CITE = ['OAI-SearchBot', 'Claude-SearchBot', 'PerplexityBot', 'Googlebot', 'Applebot'];
  let citeAllowed = CITE.length;
  if (robotsFound) {
    const groups = {}; let agents = [], lastRule = false;
    for (const line of robotsBody.split(/\r?\n/)) {
      const m = line.replace(/#.*/, '').trim().match(/^([A-Za-z-]+)\s*:\s*(.*)$/);
      if (!m) continue;
      const f = m[1].toLowerCase(), v = m[2].trim();
      if (f === 'user-agent') { if (lastRule) agents = []; agents.push(v.toLowerCase()); lastRule = false; for (const a of agents) groups[a] = groups[a] || []; }
      else if (f === 'disallow' || f === 'allow') { for (const a of agents) groups[a].push([f, v]); lastRule = true; }
    }
    citeAllowed = CITE.filter(b => { const r = groups[b.toLowerCase()] || groups['*'] || []; return !(r.some(([f, v]) => f === 'disallow' && v === '/') && !r.some(([f, v]) => f === 'allow' && v === '/')); }).length;
  }
  add('robots', 'AI search crawlers can read the site', 14, citeAllowed === CITE.length ? 14 : citeAllowed > 0 ? 11 : 0,
    'Allow OAI-SearchBot, Claude-SearchBot, PerplexityBot, Googlebot and Applebot in robots.txt. These fetch pages to cite them in answers.');

  // Structured data
  if (schemas.length) {
    const counts = schemas.map(s => Object.keys(s).filter(k => !['@context', '@type', '@id'].includes(k)).length);
    const avg = counts.reduce((a, b) => a + b, 0) / counts.length;
    add('schema', 'Has schema.org structured data', 2, 2, '');
    add('schema', 'Structured data is detailed (5+ fields per item)', 2, avg >= 4 ? 2 : avg >= 3 ? 1 : 0, 'Fill in more schema fields: description, logo, sameAs, address, contactPoint.');
  } else {
    add('schema', 'Has schema.org structured data', 2, 0, 'Add JSON-LD structured data (Organization and WebSite at minimum) to the homepage.');
    add('schema', 'Structured data is detailed (5+ fields per item)', 2, 0, 'Fill in more schema fields: description, logo, sameAs, address, contactPoint.');
  }
  add('schema', 'Organization markup', 3, orgs.length ? (orgs.some(o => o.name && o.url) ? 3 : 1) : 0, 'Add Organization schema with name, url, logo, description and sameAs links.');
  add('schema', 'WebSite markup', 1, sites.length ? 1 : 0, 'Add WebSite schema with the site name and url.');
  const ogType = (attr(metaBy('property', 'og:type') || '', 'content') || '').toLowerCase();
  if (arts.length || ogType.startsWith('article')) add('schema', 'Article markup', 2, arts.length ? (arts.every(a => a.headline && a.author) ? 2 : 1) : 0, 'Add Article schema with headline, author and dateModified.');
  const qHeads = (bodyHtml.match(/<(h[2-6]|summary|dt|button)\b[^>]*>([\s\S]*?)<\/\1>/gi) || []).map(strip).filter(t => t.length >= 8 && t.length <= 200 && /[?？]$/.test(t));
  if (faqs.length || qHeads.length >= 2) add('schema', 'FAQ markup for the questions on the page', 2, faqs.length ? (faqs.every(f => f.mainEntity) ? 2 : 1) : 0, 'The page shows questions and answers: wrap them in FAQPage schema.');
  const named = orgs.concat(sites).map(s => s.name).filter(n => typeof n === 'string' && n.trim().length >= 2);
  const lowText = text.toLowerCase();
  add('schema', 'Structured data matches what visitors see', 2, named.length && named.every(n => lowText.includes(n.toLowerCase().trim())) ? 2 : 0, 'Make sure the names in your structured data appear in the visible page text.');

  // Meta tags
  const title = strip(inner('title'));
  const desc = attr(metaBy('name', 'description') || '', 'content').trim();
  const ogT = attr(metaBy('property', 'og:title') || '', 'content').trim(), ogD = attr(metaBy('property', 'og:description') || '', 'content').trim();
  add('meta', 'Page title', 5, title ? 5 : 0, 'Add a clear <title> naming the company and what it does.');
  add('meta', 'Meta description', 2, desc ? 2 : 0, 'Add a meta description: one plain sentence on what you sell and to whom.');
  add('meta', 'Open Graph title and description', 4, ogT && ogD ? 4 : 0, 'Add og:title and og:description tags.');

  // Content
  const h1 = inner('h1');
  const nums = (text.match(/\b\d+[%€$£₹]|\b\d+\.\d+|\b\d{3,}\b/g) || []).length;
  let host = ''; try { host = new URL(pageUrl).hostname.replace(/^www\./, ''); } catch (e) {}
  const extLinks = tagsOf('a').map(t => attr(t, 'href')).filter(h => /^https?:\/\//i.test(h) && (!host || !h.includes(host))).length;
  const imgs = tagsOf('img');
  const altOk = !imgs.length || imgs.filter(t => attr(t, 'alt').trim() || (attr(t, 'role').toLowerCase() === 'presentation')).length / imgs.length >= 0.9;
  const first30 = words.slice(0, Math.max(Math.floor(words.length * 0.3), 1));
  add('content', 'One main heading (H1)', 2, h1 ? 2 : 0, 'Add one H1 that says plainly what the company offers.');
  add('content', 'Specific numbers and facts', 1, nums >= 3 ? 1 : 0, 'Add concrete numbers: prices, customers served, years, sizes. AI quotes specifics.');
  add('content', 'Links to outside sources', 1, extLinks ? 1 : 0, 'Link to press coverage, reviews or certifications on other sites.');
  add('content', 'Enough text (300+ words)', 1, words.length >= 300 ? 1 : 0, `The homepage has about ${words.length} words of text. Aim for 300 or more.`);
  add('content', 'Clear section headings (H2 and H3)', 3, /<h2\b/i.test(bodyHtml) && /<h3\b/i.test(bodyHtml) ? 3 : 0, 'Organise the page with H2 sections and H3 sub-points.');
  add('content', 'Lists or tables', 2, /<(ul|ol|table)\b/i.test(bodyHtml) ? 2 : 0, 'Use lists or a table for features, prices or comparisons. AI lifts these easily.');
  add('content', 'Key facts near the top', 2, first30.length >= 50 && first30.some(w => /\d/.test(w)) ? 2 : 0, 'Put a key number or fact in the first part of the page.');
  add('content', 'Images have descriptions (alt text)', 2, altOk ? 2 : 0, 'Give at least 9 in 10 images alt text that describes them.');

  // Brand and entity
  const cut = s => String(s || '').split(/\s[|\-–—:·]\s/)[0].trim().toLowerCase();
  const names = [cut(h1), cut(title), cut(ogT)].concat(named.map(cut)).filter(Boolean);
  const freq = {}; names.forEach(n => { freq[n] = (freq[n] || 0) + 1; });
  const top = Math.max(0, ...Object.values(freq));
  const sdesc = (orgs.concat(sites).map(s => s.description).find(d => typeof d === 'string') || '').trim().toLowerCase();
  add('brand', 'Same brand name everywhere', 2, names.length >= 2 && top >= Math.ceil(names.length / 2) ? 2 : 0, 'Use the exact same brand name in the title, H1, og:title and schema.');
  add('brand', 'Schema description matches the meta description', 1, sdesc && desc && (sdesc.includes(desc.toLowerCase().slice(0, 60)) || desc.toLowerCase().includes(sdesc.slice(0, 60))) ? 1 : 0, 'Use the same one-line description in schema and in the meta description.');
  const sameAs = orgs.concat(sites).flatMap(s => Array.isArray(s.sameAs) ? s.sameAs : s.sameAs ? [s.sameAs] : []).map(String);
  const pillars = ['wikipedia.org', 'wikidata.org', 'linkedin.com', 'crunchbase.com'].filter(d => sameAs.some(u => u.toLowerCase().includes(d))).length;
  add('brand', 'Linked to Wikipedia, Wikidata, LinkedIn or Crunchbase', 4, pillars >= 3 ? 4 : pillars === 2 ? 3 : pillars === 1 ? 2 : 0, 'Add sameAs links in Organization schema to your LinkedIn, Crunchbase, Wikidata or Wikipedia pages.');
  const hrefs = tagsOf('a').map(t => attr(t, 'href').toLowerCase());
  add('brand', 'About page link', 2, hrefs.some(h => /\/about|about-us|our-story/.test(h)) ? 2 : 0, 'Link to an About page from the homepage.');
  add('brand', 'Contact details', 1, orgs.some(o => o.address || o.telephone || o.email || o.contactPoint) || hrefs.some(h => /^(tel:|mailto:)/.test(h)) ? 1 : 0, 'Show a phone number or email, and add them to Organization schema.');
  add('brand', 'Location or service area', 1, tagsOf('link').some(t => /alternate/i.test(attr(t, 'rel')) && attr(t, 'hreflang')) || schemas.some(s => s.areaServed) || orgs.some(o => o.address) ? 1 : 0, 'Add address or areaServed to Organization schema.');
  const faqCount = faqs.reduce((n, f) => n + (Array.isArray(f.mainEntity) ? f.mainEntity.length : f.mainEntity ? 1 : 0), 0);
  add('brand', 'Depth on your topic (FAQ or dated articles)', 1, faqCount >= 3 || arts.some(a => a.dateModified) ? 1 : 0, 'Answer at least 3 common buyer questions on the site, or publish dated articles.');

  // llms.txt (llms-full.txt is not fetched, so its point is left out)
  if (hasLlmsFile) {
    add('llms', 'llms.txt file', 3, 3, '');
    add('llms', 'llms.txt has sections', 1, /^##\s/m.test(llmsBody) ? 1 : 0, 'Split llms.txt into ## sections.');
    add('llms', 'llms.txt links to key pages', 1, /\]\(https?:\/\//.test(llmsBody) ? 1 : 0, 'List your key pages in llms.txt as markdown links.');
  } else {
    add('llms', 'llms.txt file', 3, 0, 'Add /llms.txt: a short markdown summary of the company with links to key pages.');
    add('llms', 'llms.txt has sections', 1, 0, '');
    add('llms', 'llms.txt links to key pages', 1, 0, '');
  }

  // Signals
  const lang = attr((html.match(/<html\b[^>]*>/i) || [''])[0], 'lang').trim();
  const rss = tagsOf('link').some(t => /rss|atom/i.test(attr(t, 'type')));
  const fresh = schemas.map(s => s.dateModified || s.datePublished).find(Boolean) || attr(metaBy('property', 'article:modified_time') || '', 'content');
  const freshOk = !!fresh && !isNaN(Date.parse(fresh)) && Date.parse(fresh) <= Date.now() + 2 * 86400000;
  add('signals', 'Page language declared', 3, lang ? 3 : 0, 'Add lang="en" (or your language) to the <html> tag.');
  add('signals', 'RSS or Atom feed', 1, rss ? 1 : 0, 'Offer an RSS feed for news or blog posts.');
  add('signals', 'Last-updated date', 2, freshOk ? 2 : 0, 'Add dateModified to your schema so AI knows the page is current.');

  // Content that only appears after JavaScript runs is invisible to most AI crawlers.
  const headings = (bodyHtml.match(/<h[1-6]\b/gi) || []).length;
  const emptyRoot = /<div[^>]+id=["'](root|app|__next|__nuxt|gatsby-focus-wrapper)["'][^>]*>\s*<\/div>/i.test(bodyHtml);
  const jsDependent = !!html && ((words.length < 100 && headings === 0) || (emptyRoot && words.length < 200) || words.length < 50);

  const CATS = [['robots', 'AI crawler access'], ['schema', 'Structured data'], ['content', 'Content AI can quote'], ['brand', 'Brand identity'],
    ['meta', 'Titles and previews'], ['signals', 'Language and freshness'], ['llms', 'llms.txt']];
  const categories = CATS.map(([key, label]) => {
    const its = items.filter(i => i.cat === key);
    return { key, label, got: its.reduce((n, i) => n + i.got, 0), max: its.reduce((n, i) => n + i.max, 0) };
  }).filter(c => c.max > 0);
  const got = categories.reduce((n, c) => n + c.got, 0), max = categories.reduce((n, c) => n + c.max, 0);
  const fixes = items.filter(i => i.got < i.max && i.fix).sort((a, b) => (b.max - b.got) - (a.max - a.got))
    .map(i => ({ label: i.label, fix: i.fix, points: i.max - i.got, cat: i.cat }));
  return { score: max ? Math.round(got / max * 100) : 0, got, max, categories, fixes, jsDependent, words: words.length, schemaTypes: [...new Set(schemas.flatMap(typesOf))].slice(0, 12) };
}
