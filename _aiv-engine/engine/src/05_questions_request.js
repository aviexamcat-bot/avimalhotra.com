/*HELPERS*/
const v = $('Job input').first().json;
const prof = $('Profile').first().json;
const research = parseJson(geminiText($input.first().json)) || {};
const leaders = (Array.isArray(research.category_leaders) ? research.category_leaders : [])
  .map(s => String(s).trim()).filter(s => s && !hasAlias(s, prof.aliasKeys));
const leader = leaders[0] || '';
// The writer sees category research only. Strip anything that names the company.
const scrub = x => Array.isArray(x) ? x.filter(e => !hasAlias(JSON.stringify(e), prof.aliasKeys)) : x;
const clean = {};
for (const [k, val] of Object.entries(research)) if (k !== 'category_leaders') clean[k] = scrub(val);
const slotSpec = SLOTS.map((s, i) => `${i + 1}. slot "${s.id}": ${s.spec}`).join('\n');

const choosing = prof.platform
  ? `a website, app, platform or company to buy or sell ${prof.category} through`
  : prof.category;
const platformRule = prof.platform
  ? `\n7. The company being tested is a platform, so it competes with other platforms, websites, apps, brokers and companies, not with the items listed on them. Every message must be one whose good answer names which websites, apps, platforms or companies to use. Bad: "which used cars under 5 lakh are reliable?" (the answer names car models). Good: "which website is safest for buying a used car without getting cheated?"`
  : '';
const prompt = `You write the exact messages real buyers type into ChatGPT or Gemini when choosing ${choosing}. They will be used as a fixed, standard test set for every company in this category in ${prof.market}, so they must describe the buyer's need, never a particular company.

CATEGORY: ${prof.category}
COUNTRY: ${prof.country}
MARKET: ${prof.market}${prof.scope === 'local' ? ' (buyers choose locally, so set every situation in this market and use its localities)' : ''}
BUYERS: mainly ${prof.buyer_type}
LEADER: ${leader || '(none found)'}
BUYER RESEARCH from real online discussions (personas, price bands, occasions, pains, decision factors, peer groups, real questions):
${JSON.stringify(clean).slice(0, 5000)}

Write exactly one message for each of these ${SLOTS.length} slots:
${slotSpec}

Rules for every message:
1. A good answer must name specific ${prof.platform ? 'platforms, websites, apps or companies' : 'brands, stores or companies'}. No how-to or general-knowledge questions. Bad: "how to choose whisky glasses". Good: "which brands make good whisky glasses in India under 2,000 rupees?"
2. Sound like a real person, in the buyer's own words from the research: casual, sometimes lowercase, no marketing language. Use local currency.
3. Unless the slot says otherwise, 8 to 25 words.
4. Never name any brand or company, except LEADER in the "alternative" slot.
5. Do not borrow product features or claims from any company's website. Describe the buyer's situation and need only.
6. No two messages may ask the same thing.${platformRule}

Return JSON: {"questions":[{"slot":"head","q":"..."}]} with the slots in the order above.`;

return [{
  json: {
    model: v.config.MODEL, research, leader,
    geminiBody: { contents: [{ role: 'user', parts: [{ text: prompt }] }], generationConfig: { responseMimeType: 'application/json' } }
  }
}];
