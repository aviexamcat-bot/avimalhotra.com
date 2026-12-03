/*HELPERS*/
const v = $('Job input').first().json;
const p = parseJson(geminiText($input.first().json)) || {};
const store = getStore();

let website = v.website || String(p.website || '').trim();
if (website && !/^https?:\/\//i.test(website)) website = 'https://' + website;
const host = hostOf(website);
let origin = '', domain = '';
if (host && host.includes('.')) { origin = originOf(website); domain = host.replace(/^www\./, ''); } else { website = ''; }

// The category decides which questions are asked, so a company keeps the category
// from its first run. Re-runs then ask exactly the same questions.
const ckey = domain || norm(v.company);
const cache = store ? (store.profiles = store.profiles || {}) : {};
let cat = cache[ckey];
const fresh = !cat || Date.now() - (cat.at || 0) > 180 * 86400000 || cat.v !== QSET_VERSION || !cat.scope;
if (fresh) {
  const clean = s => String(s || '').trim();
  const buyer = ['consumers', 'businesses', 'both'].includes(clean(p.buyer_type)) ? clean(p.buyer_type) : 'consumers';
  cat = {
    v: QSET_VERSION, at: Date.now(),
    category: clean(p.category).toLowerCase(),
    category_key: clean(p.category_key).toLowerCase().replace(/[^a-z0-9 ]/g, '').trim() || clean(p.category).toLowerCase(),
    buyer_type: buyer, customer: clean(p.customer), country: clean(p.country) || 'India', city: clean(p.city),
    business_type: ['brand', 'retailer', 'platform', 'service', 'software'].includes(clean(p.business_type)) ? clean(p.business_type) : 'brand',
    scope: clean(p.scope) === 'local' ? 'local' : 'national',
    region: clean(p.region) || clean(p.city)
  };
  // A profile saved before scope existed keeps its category, so its saved question set still applies.
  const old = cache[ckey];
  if (old && old.v === QSET_VERSION && !old.scope && Date.now() - (old.at || 0) <= 180 * 86400000) {
    for (const k of ['category', 'category_key', 'buyer_type', 'customer', 'country', 'city', 'at']) if (old[k]) cat[k] = old[k];
  }
  if (store && cat.category) cache[ckey] = cat;
}

// Prefer the official brand name when it matches what was typed or the website
// ("houseeasy" typed, HouseEazy official on houseeazy.com). A legal name that
// matches neither (a GST name such as AiViA) is ignored.
const official = String(p.official_name || '').trim();
const dRoot = domain ? norm(domain.split('.')[0]) : '';
const overlaps = Boolean(official) && (norm(official).includes(norm(v.company)) || norm(v.company).includes(norm(official))
  || (dRoot.length >= 3 && (norm(official) === dRoot || norm(official).includes(dRoot))));
const name = overlaps ? official : v.company;
const userCompetitors = (v.competitors || []).map(c => String(c).trim()).filter(c => c && norm(c) !== norm(name)).slice(0, 3);
const domainRoot = domain ? domain.split('.')[0] : '';
const aliases = [...new Set([name, v.company, domainRoot].map(s => String(s || '').trim()).filter(s => norm(s).length >= 3))];

return [{
  json: {
    name, website, origin: origin || 'https://invalid.invalid', domain, aliases, aliasKeys: aliasKeys(aliases),
    userCompetitors,
    one_line: String(p.one_line || ''),
    category: cat.category, category_key: cat.category_key, buyer_type: cat.buyer_type, b2b: cat.buyer_type === 'businesses',
    customer: cat.customer, country: cat.country, city: cat.city,
    business_type: cat.business_type, platform: cat.business_type === 'platform', retailer: cat.business_type === 'retailer', scope: cat.scope, region: cat.region,
    market: cat.scope === 'local' && cat.region ? `${cat.region}, ${cat.country}` : cat.country,
    profileCached: !fresh,
    found: Boolean(website)
  }
}];
