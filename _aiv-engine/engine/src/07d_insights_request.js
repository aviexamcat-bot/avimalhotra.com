/*HELPERS*/
// One extra AI call that reads what AI already said: how it describes each brand,
// why it keeps picking the leader, and what it gets wrong about the company.
const v = $('Job input').first().json;
const prof = $('Profile').first().json;
const site = $('Site check').first().json;
const s = $('Score').first().json;

const disc = s.answers.filter(a => a.ok && a.kind === 'discovery');
const rivals = s.sov.filter(x => !x.isBrand && x.count > 0).slice(0, 4).map(x => x.name);
const leader = rivals[0] || '';

// Sentences that mention a brand, so the model judges only what AI actually said.
const sentencesAbout = (keys, max) => {
  const out = [];
  const seen = new Set();
  for (const a of disc) {
    for (const raw of a.text.split(/(?<=[.!?])\s+|\n+/)) {
      const t = raw.replace(/[*#_`>]+/g, '').replace(/\s+/g, ' ').trim();
      if (t.length < 25 || t.length > 400) continue;
      const n = norm(t);
      if (!keys.some(k => k.length >= 3 && n.includes(k))) continue;
      const sig = n.slice(0, 80);
      if (seen.has(sig)) continue;
      seen.add(sig);
      out.push(t);
      if (out.length >= max) return out;
    }
  }
  return out;
};

const brands = [{ name: prof.name, said: sentencesAbout(prof.aliasKeys, 12) }]
  .concat(rivals.map(r => ({ name: r, said: sentencesAbout([norm(r)], 12) })))
  .filter(b => b.said.length);
const aboutCompany = s.answers.filter(a => a.ok && a.kind === 'brand' && a.run === 1)
  .map(a => ({ question: a.q, answer: a.text.slice(0, 1500) }));

const prompt = `Below is what an AI assistant said when buyers asked it about ${prof.category || 'this category'} in ${prof.market || prof.country}. Judge only from these quotes. Never add facts of your own.

QUOTES ABOUT EACH BRAND (from answers to buyer questions, numbered):
${JSON.stringify(brands.map(b => ({ name: b.name, said: b.said.map((t, i) => (i + 1) + '. ' + t) })))}

ANSWERS WHEN BUYERS ASKED ABOUT ${prof.name} BY NAME:
${JSON.stringify(aboutCompany)}

${prof.name.toUpperCase()} WEBSITE TEXT (source of truth about ${prof.name}):
${(site.siteText || '').slice(0, 5000) || '(not available)'}

Return JSON with exactly these keys:
"brands": one entry per brand in QUOTES, in the same order, as {"name":"...","tone":"positive" | "mixed" | "neutral" | "negative","labels":["one label per numbered quote, in order: positive if the quote speaks well of this brand, negative if it criticises it or warns buyers, neutral if it only names or lists it"],"praise":["up to 4 words or short phrases of 1 to 4 words, copied exactly from the quotes, that speak well of this brand"],"criticism":["up to 4 words or short phrases of 1 to 4 words, copied exactly from the quotes, that criticise this brand; empty if none"],"known_for":["2 or 3 short phrases of 2 to 5 words, the way the AI describes this brand"],"strength":"the main reason the AI recommends it, under 15 words","weakness":"the main drawback the AI mentions, under 15 words, or empty"}.
"leader_reasons": ${leader ? `the 3 reasons the AI gives most often for recommending ${leader}, as {"reason":"under 10 words","evidence":"a short quote from QUOTES, under 20 words"}` : 'an empty list'}.
"wrong_facts": claims about ${prof.name} in the quotes or answers that the website text clearly contradicts, as {"claim":"what AI said","correct":"what the website says"}. Empty list if none, or if the website text is not available. Do not flag things the website simply does not mention.
"summary": one plain sentence comparing how the AI sees ${prof.name} with ${leader || 'its rivals'}.`;

return [{ json: { model: v.config.MODEL, leader, quoted: brands, geminiBody: { contents: [{ role: 'user', parts: [{ text: prompt }] }], generationConfig: { responseMimeType: 'application/json' } } } }];
