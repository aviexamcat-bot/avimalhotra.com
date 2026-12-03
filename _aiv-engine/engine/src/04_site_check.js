/*HELPERS*/
/*AIREADY*/
const prof = $('Profile').first().json;
const home = safeNode('Fetch homepage');
const robots = safeNode('Fetch robots.txt');
const llms = safeNode('Fetch llms.txt');

const bodyOf = r => (typeof r.body === 'string' ? r.body : (typeof r.data === 'string' ? r.data : ''));
const statusOf = r => (typeof r.statusCode === 'number' ? r.statusCode : (r.error ? 0 : (bodyOf(r) ? 200 : 0)));

const html = prof.found ? bodyOf(home) : '';
const pick = re => { const m = html.match(re); return m ? m[1].replace(/\s+/g, ' ').trim() : ''; };
const unent = x => x.replace(/&#39;|&apos;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, '&').replace(/&nbsp;/g, ' ');
const title = unent(pick(/<title[^>]*>([\s\S]*?)<\/title>/i));
const metaDesc = unent(pick(/<meta[^>]+name=["']description["'][^>]+content=["']([^"']*)["']/i) || pick(/<meta[^>]+content=["']([^"']*)["'][^>]+name=["']description["']/i));
const siteText = html
  .replace(/<(script|style|noscript|svg|iframe)[\s\S]*?<\/\1>/gi, ' ')
  .replace(/<[^>]+>/g, ' ')
  .replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&#39;|&apos;/g, "'").replace(/&quot;/g, '"').replace(/&[a-z#0-9]+;/gi, ' ')
  .replace(/\s+/g, ' ').trim();
const hasSchema = /application\/ld\+json/i.test(html);

const BOTS = [
  ['GPTBot', 'ChatGPT'],
  ['OAI-SearchBot', 'ChatGPT search'],
  ['ChatGPT-User', 'ChatGPT browsing'],
  ['PerplexityBot', 'Perplexity'],
  ['ClaudeBot', 'Claude'],
  ['Google-Extended', 'Gemini'],
  ['Bingbot', 'Microsoft Copilot']
];
const robotsBody = statusOf(robots) === 200 ? bodyOf(robots) : '';
const robotsOk = robotsBody && !/^\s*</.test(robotsBody);
const groups = {};
if (robotsOk) {
  let agents = [], lastWasRule = false;
  for (const line of robotsBody.split(/\r?\n/)) {
    const l = line.replace(/#.*/, '').trim();
    const m = l.match(/^([A-Za-z-]+)\s*:\s*(.*)$/);
    if (!m) continue;
    const field = m[1].toLowerCase(), value = m[2].trim();
    if (field === 'user-agent') {
      if (lastWasRule) agents = [];
      agents.push(value.toLowerCase());
      lastWasRule = false;
      for (const a of agents) groups[a] = groups[a] || [];
    } else if (field === 'disallow' || field === 'allow') {
      for (const a of agents) groups[a].push([field, value]);
      lastWasRule = true;
    }
  }
}
const blockedBots = [];
for (const [bot, label] of BOTS) {
  const rules = groups[bot.toLowerCase()] || groups['*'] || [];
  const blocksAll = rules.some(([f, val]) => f === 'disallow' && val === '/');
  const allowsAll = rules.some(([f, val]) => f === 'allow' && val === '/');
  if (blocksAll && !allowsAll) blockedBots.push(`${bot} (${label})`);
}

const llmsBody = statusOf(llms) === 200 ? bodyOf(llms) : '';
const hasLlms = llmsBody.trim().length > 20 && !/^\s*</.test(llmsBody);

const checks = [];
if (!prof.found) {
  checks.push({ label: 'Website found', status: 'fail', detail: 'No official website could be identified for this company, so AI has little to read.' });
} else {
  checks.push({ label: 'Homepage readable', status: html ? (siteText.length >= 500 ? 'pass' : 'fail') : 'unknown',
    detail: !html ? 'The homepage could not be fetched, so this could not be checked.' : (siteText.length >= 500 ? `About ${siteText.split(' ').length} words of readable text on the homepage.` : 'Very little readable text without JavaScript. AI crawlers may see an almost empty page.') });
  checks.push({ label: 'AI crawlers allowed', status: !robotsOk ? 'unknown' : (blockedBots.length ? 'fail' : 'pass'),
    detail: !robotsOk ? 'No robots.txt found, which means crawlers are allowed by default.' : (blockedBots.length ? `robots.txt blocks: ${blockedBots.join(', ')}.` : 'robots.txt does not block the main AI crawlers.') });
  checks.push({ label: 'llms.txt file', status: hasLlms ? 'pass' : 'fail', detail: hasLlms ? 'An llms.txt file exists.' : 'No llms.txt file. It gives AI tools a short, clear summary of the company.' });
  checks.push({ label: 'Structured data', status: html ? (hasSchema ? 'pass' : 'fail') : 'unknown', detail: hasSchema ? 'The homepage has schema.org structured data.' : 'No schema.org structured data found on the homepage.' });
  checks.push({ label: 'Clear page description', status: metaDesc ? 'pass' : 'fail', detail: metaDesc ? `Meta description: "${metaDesc.slice(0, 160)}"` : 'The homepage has no meta description.' });
}

// Full AI readiness audit (ported from the open-source GEO Optimizer audit, MIT).
let audit = null;
if (prof.found && html) { try { audit = aiReadiness(html, robotsBody, !!robotsOk, llmsBody, hasLlms, prof.website || prof.origin || ''); } catch (e) { audit = null; } }

return [{ json: { title, metaDesc, siteText: siteText.slice(0, 8000), checks, blockedBots, hasLlms, hasSchema, audit } }];
