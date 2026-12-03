/*HELPERS*/
// Questions belong to the category, not the company. One set per category and
// country is researched once, saved, and reused for every later run.
const v = $('Job input').first().json;
const prof = $('Profile').first().json;
const store = getStore();
const qkey = `${QSET_VERSION}|${prof.category_key || prof.category}|${norm(prof.country)}` + (prof.scope === 'local' && prof.region ? `|${norm(prof.region)}` : '') + (prof.platform ? '|platform' : '');
const sets = store ? (store.qsets = store.qsets || {}) : {};
const hit = prof.category ? sets[qkey] : null;
const maxAgeDays = 120;

if (hit && Date.now() - (hit.at || 0) < maxAgeDays * 86400000 && Array.isArray(hit.questions) && hit.questions.length === SLOTS.length) {
  return [{ json: { cached: true, qkey, qset: hit } }];
}

const buyers = prof.buyer_type === 'businesses' ? 'businesses' : prof.buyer_type === 'both' ? 'consumers and businesses' : 'consumers';
// A platform (marketplace, broker, aggregator) competes with other platforms, not with
// the items listed on it, so its questions are about which platform or company to use.
const choosing = prof.platform
  ? `which website, app, platform or company to use to buy or sell ${prof.category || 'this kind of product'}`
  : (prof.category || 'this kind of product');
const prompt = `Use Google Search to research how real buyers in ${prof.market} ask for recommendations when they are choosing ${choosing} (buyers are mainly ${buyers}).
Look at Reddit threads, Quora, forums, YouTube comments, review sites and "People also ask" questions from ${prof.market}.
Return ONLY one JSON object and no other text:
{"personas":[{"who":"type of buyer","need":"what they need it for","budget":"typical budget in local currency","trigger":"the occasion or event that makes them buy"}],
"price_bands":{"entry":"typical low budget in local currency","mid":"","premium":""},
"occasions":["occasions or events people buy for"],
"pains":["problems people complain about with what they bought or use now"],
"decision_factors":["what buyers compare options on"],
"peer_groups":["groups whose choices people ask about, e.g. home bar owners, early-stage founders"],
"category_leaders":["the ${prof.platform ? 'platforms, websites or companies' : 'brands or companies'} most often recommended in these discussions"],
"real_questions":["up to 15 questions in buyers' own words, as found"]}
Give 3 to 5 personas. Only include what you actually found.`;

return [{
  json: {
    cached: false, qkey,
    model: v.config.MODEL,
    geminiBody: { contents: [{ role: 'user', parts: [{ text: prompt }] }], tools: [{ google_search: {} }] }
  }
}];
