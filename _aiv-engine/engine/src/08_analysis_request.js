const v = $('Job input').first().json;
const prof = $('Profile').first().json;
const site = $('Site check').first().json;
const s = $('Score').first().json;

// Brand answers describe the company, so they come first for fact-checking.
const mentionedAnswers = s.answers.filter(a => a.ok && a.mentioned)
  .sort((a, b) => (a.kind === 'brand' ? 0 : 1) - (b.kind === 'brand' ? 0 : 1))
  .slice(0, 18).map(a => ({ id: a.id, question: a.q, answer: a.text.slice(0, 1400) }));
const missedQuestions = s.perQuestion.filter(p => p.kind === 'discovery' && p.mentions === 0).map(p => p.q);

const data = {
  company: prof.name, website: prof.website, sells: prof.one_line, category: prof.category,
  buyer_questions: { named_in: s.discovery.k, out_of: s.discovery.n, likely_range_percent: s.discovery.range },
  brands_ai_recommends_most: s.brandsRanked.slice(0, 8).map(b => ({ name: b.name, answers: b.count, ...(b.scope === 'general' ? { type: 'big marketplace or multi-category brand: background, not a direct competitor' } : {}) })),
  stores_ai_sends_buyers_to: s.storesRanked.slice(0, 5).map(b => ({ name: b.name, answers: b.count, ...(b.scope === 'general' ? { type: 'big marketplace: background, not a direct competitor' } : {}) })),
  top_competitor: s.rival,
  buyer_questions_where_company_never_named: missedQuestions,
  sites_ai_read_when_naming_others: s.gapSources,
  most_cited_sites: s.topSources,
  website_checks: site.checks.map(c => ({ check: c.label, status: c.status, detail: c.detail }))
};

const prompt = `You are preparing an AI-visibility report for ${prof.name}. Use ONLY the data below. Never invent numbers, customers, prices or facts.

DATA:
${JSON.stringify(data)}

COMPANY WEBSITE TEXT (source of truth about the company):
${site.siteText.slice(0, 6000) || '(not available)'}

ANSWERS WHERE AI NAMED THE COMPANY:
${JSON.stringify(mentionedAnswers)}

Return JSON with exactly these keys:
"mentions": for each answer above, {"id":"...","recommended":true or false} where recommended means the answer actually suggests choosing the company, not just mentions it.
"wrong_claims": claims in those answers about the company that the website text clearly contradicts, as {"claim":"...","website_says":"...","id":"..."}. Empty list if none or if the website text is not available. Do not flag claims the website simply does not mention.
"actions": exactly 3 actions, most impactful first, as {"title":"short imperative","why":"one sentence that cites a specific number, brand or site from DATA. Never claim the company is absent from or present on a site: DATA only shows which sites AI cited, not where the company is listed","how":"one or two practical sentences"}.
"faq": 5 FAQ entries for the company's website, answering buyer questions where the company was never named, as {"q":"...","a":"40 to 60 words"}. Use only facts from the website text. Where a needed fact is missing write [Add: what is needed].
"llms_txt": a draft llms.txt in markdown: "# ${prof.name}", a one-line blockquote summary, then short sections "## What we do", "## Who it is for", "## Key pages" with links only to ${prof.website || 'the homepage'}. Only facts from the website text.
"comparison_page": {"title":"${prof.name} vs ${s.rival || '[top competitor]'}","sections":["5 to 7 section headings"]}.
"recognised": true if the answers to questions that name the company describe this company (its products and website), false if they describe a different company or say they do not know it.
"email_hook": one plain sentence for a cold email to the founder, stating the single most striking finding with its number.`;

return [{ json: { model: v.config.MODEL, geminiBody: { contents: [{ role: 'user', parts: [{ text: prompt }] }], generationConfig: { responseMimeType: 'application/json' } } } }];
