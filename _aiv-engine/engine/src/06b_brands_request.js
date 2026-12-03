/*HELPERS*/
// Find out which brands AI actually recommends, straight from its answers.
// This decides the competitor list, so it does not depend on a guess.
const v = $('Job input').first().json;
const prof = $('Profile').first().json;
const jobs = $('Make jobs').all().map(i => i.json);
const res = $input.all().map(i => i.json);
const list = jobs.map((j, i) => ({ id: j.id, answer: geminiText(res[i] || {}).slice(0, 1200) })).filter(x => x.answer);
// One call with every answer took over 3 minutes and timed out, so split it.
const CHUNK = 12;
const parts = [];
for (let i = 0; i < list.length; i += CHUNK) parts.push(list.slice(i, i + CHUNK));
if (!parts.length) parts.push([]);

const promptFor = part => `Below are AI answers to questions from people choosing ${prof.category || 'a product or service'}. For each answer, list every name the answer gives as an option to buy from or use.
Rules:
- Use each name's usual short form, the same spelling every time (for example "Glencairn", not "Glencairn Crystal Studio glasses").
${prof.platform
  ? `- kind is "store" for any website, app, marketplace, platform, broker or company that people use to buy or sell ${prof.category || 'this category'} from many different brands or sellers, "brand" for a maker or brand that sells only its own products, even through its own website or shops, and "other" for individual items, projects, listings, products, places or developers that are being bought (for example a specific housing society or car model), and for publications, clubs or events.`
  : `- kind is "brand" for a brand, maker, company or provider that sells ${prof.category || 'this category'} itself, "store" for a marketplace, retailer or platform that mainly sells other brands, and "other" for anything else that is named (for example products from a different category, clubs, publications, events).`}
- scope is "specialist" if the name mainly sells or makes ${prof.category || 'this category'}, and "general" if it sells many unrelated categories (an everything marketplace such as Amazon or Flipkart, a department store, a supermarket, or a brand that makes many unrelated things).
- Ignore websites that are only cited as sources, and ignore generic words such as "local stores".
Return JSON: {"answers":[{"id":"...","names":[{"name":"...","kind":"brand|store|other","scope":"specialist|general"}]}]}

ANSWERS:
${JSON.stringify(part)}`;

return parts.map((part, i) => ({ json: { model: v.config.MODEL, part: i, count: part.length, total: list.length, geminiBody: { contents: [{ role: 'user', parts: [{ text: promptFor(part) }] }], generationConfig: { responseMimeType: 'application/json' } } } }));
