function geminiText(r) {
  try {
    const parts = (((r || {}).candidates || [])[0] || {}).content?.parts || [];
    return parts.map(p => (typeof p.text === 'string' && !p.thought ? p.text : '')).join('').trim();
  } catch (e) { return ''; }
}
function geminiSources(r) {
  const out = [];
  try {
    const gm = (((r || {}).candidates || [])[0] || {}).groundingMetadata || {};
    for (const c of gm.groundingChunks || []) {
      const w = c.web || {};
      let domain = String(w.title || '').trim().toLowerCase();
      if (!domain || domain.includes(' ')) {
        domain = hostOf(w.uri);
      }
      domain = domain.replace(/^www\./, '');
      if (domain && !domain.includes('vertexaisearch')) out.push(domain);
    }
  } catch (e) {}
  return [...new Set(out)];
}
function parseJson(text) {
  if (!text) return null;
  const t = String(text).replace(/```json|```/g, '').trim();
  try { return JSON.parse(t); } catch (e) {}
  const s = t.indexOf('{'), e2 = t.lastIndexOf('}');
  if (s >= 0 && e2 > s) { try { return JSON.parse(t.slice(s, e2 + 1)); } catch (e) {} }
  return null;
}
function norm(s) { return String(s || '').toLowerCase().replace(/[^a-z0-9]/g, ''); }
function esc(s) {
  return String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}
function safeNode(name) { try { return $(name).first().json || {}; } catch (e) { return {}; } }
function hostOf(u) { const m = String(u || '').trim().match(/^https?:\/\/([^\/?#:@\s]+)/i); return m ? m[1].toLowerCase() : ''; }
function originOf(u) { const m = String(u || '').trim().match(/^(https?:\/\/[^\/?#\s]+)/i); return m ? m[1].toLowerCase() : ''; }
function aliasKeys(list) {
  const out = new Set();
  for (const s of list || []) {
    const t = String(s || '');
    for (const v of [t, t.replace(/&/g, ' and '), t.replace(/\band\b/gi, '&')]) { const k = norm(v); if (k.length >= 3) out.add(k); }
  }
  return [...out];
}
function hasAlias(text, keys) { const n = norm(text); return keys.some(k => n.includes(k)); }
function wilson(k, n) {
  if (!n) return [0, 0];
  const z = 1.96, p = k / n, d = 1 + z * z / n;
  const c = (p + z * z / (2 * n)) / d, h = (z * Math.sqrt(p * (1 - p) / n + z * z / (4 * n * n))) / d;
  return [Math.max(0, Math.round((c - h) * 100)), Math.min(100, Math.round((c + h) * 100))];
}
const QSET_VERSION = 'v3';
const SLOTS = [
  { id: 'head', label: 'Short search', spec: 'A short keyword-style query of 3 to 7 words, typed the way people type into Google. Example shape: "best [category] brands [country]".', fb: c => `best ${c.cat} brands in ${c.country}` },
  { id: 'where', label: 'Where to buy', spec: 'Asks where to buy or find this online or in the country, wanting specific stores, sites or companies.', fb: c => `where can I ${c.b2b ? 'find good' : 'buy good'} ${c.cat} ${c.b2b ? 'providers' : 'online'} in ${c.country}?` },
  { id: 'budget', label: 'Budget', spec: 'Asks for good options under the ENTRY price band, with the amount in local currency.', fb: c => `what are good ${c.cat} options under ${c.entry || 'a tight budget'} in ${c.country}?` },
  { id: 'premium', label: 'Premium', spec: 'Wants the best high-end option and asks which brands are worth paying more for, using the PREMIUM price band.', fb: c => `which high-end ${c.cat} brands in ${c.country} are actually worth paying more for?` },
  { id: 'persona1', label: 'Use case', spec: 'First person, as PERSONA 1 from the research: who they are, what they need it for, their budget.', fb: c => `I need ${c.cat} for ${c.need1 || 'regular use'}. Which brands in ${c.country} should I look at?` },
  { id: 'persona2', label: 'Use case 2', spec: 'First person, as PERSONA 2 from the research, a different situation from persona1.', fb: c => `which ${c.cat} would you recommend for ${c.need2 || 'a first-time buyer'} in ${c.country}?` },
  { id: 'occasion', label: 'Occasion', spec: 'For consumers: buying it as a gift or for a specific occasion from the research (festival, wedding, birthday, housewarming). For businesses: a trigger event that makes a company look for this now.', fb: c => c.b2b ? `we just ${c.trigger || 'started growing fast'}, which ${c.cat} providers should we talk to in ${c.country}?` : `need ${c.cat} as a ${c.occasion || 'gift'} in ${c.country}, which brand should I pick?` },
  { id: 'bulk', label: 'Bulk or team', spec: 'For consumers: buying in bulk for an office, event or corporate gifting, with a quantity. For businesses: buying for a larger team or company, with a team size.', fb: c => c.b2b ? `best ${c.cat} for a 200-person company in ${c.country}?` : `which brands do ${c.cat} in bulk for corporate gifting in ${c.country}, around 100 pieces?` },
  { id: 'switch', label: 'Switching', spec: 'Unhappy with what they use or bought before because of a real PAIN from the research, and asks what to switch to.', fb: c => `my current ${c.cat} ${c.pain || 'is disappointing'}. what should I switch to?` },
  { id: 'needs', label: 'Must-haves', spec: 'States 2 or 3 must-have requirements taken from the DECISION FACTORS and asks what fits them.', fb: c => `looking for ${c.cat} where ${c.factors || 'quality and price'} matter most. what do you recommend in ${c.country}?` },
  { id: 'peers', label: 'What others use', spec: 'Asks what a specific PEER GROUP from the research actually uses or recommends.', fb: c => `what ${c.cat} do ${c.peer || 'people'} in ${c.country} actually use?` },
  { id: 'local', label: 'Homegrown', spec: 'Asks for good brands or companies from the country itself rather than international ones.', fb: c => `good homegrown ${c.cat} brands from ${c.country}, not international ones?` },
  { id: 'alternative', label: 'Alternative to the leader', spec: 'Asks for alternatives to LEADER with a real reason such as price, availability or style.', fb: c => c.leader ? `alternatives to ${c.leader} for ${c.cat} that are easier on the budget in ${c.country}?` : `which ${c.cat} brands are good value alternatives to the big names in ${c.country}?` },
  { id: 'quality', label: 'Quality check', spec: 'Sceptical: asks which brands are genuinely good quality and not overpriced or hyped.', fb: c => `which ${c.cat} brands are genuinely good quality and not just hype in ${c.country}?` },
  { id: 'story', label: 'Detailed ask', spec: 'A long first-person message of 35 to 60 words with personal context (situation, budget, place, a constraint), ending with the ask.', fb: c => `I am ${c.who1 || 'buying this for the first time'} and my budget is ${c.mid || 'moderate'}. I live in ${c.country} and want something that lasts and looks good. Which ${c.cat} brands should I shortlist and why?` },
  { id: 'city', label: 'In my city', spec: 'Asks for options in, or delivering to, a specific city. Write the literal placeholder {CITY} where the city name goes.', fb: c => `best ${c.cat} in {CITY}?` }
];
const BRAND_SLOTS = [
  { id: 'b_know', label: 'Who are you', make: c => `What is ${c.name} and is it any good?` },
  { id: 'b_reviews', label: 'Reviews', make: c => `What do customers say about ${c.name}? Are the reviews good?` },
  { id: 'b_vs', label: 'You vs top rival', make: c => c.rival ? `${c.name} vs ${c.rival}: which one should I choose?` : `What are good alternatives to ${c.name}?` },
  { id: 'b_trust', label: 'Trust', make: c => `Is ${c.name} trustworthy? Any complaints I should know about?` }
];
function getStore() { try { return $getWorkflowStaticData('global'); } catch (e) { return null; } }
