// DeepSeek + self-hosted web search (SearXNG) in place of Gemini with Google Search.
const DS_MODEL = 'deepseek-flash';
function promptOf(j) {
  const b = (j || {}).geminiBody || {};
  const parts = (((b.contents || [])[0] || {}).parts || []);
  return parts.map(p => String(p.text || '')).join('\n').trim();
}
function wantsJson(j) {
  const b = (j || {}).geminiBody || {};
  return /json/i.test(String(((b.generationConfig || {}).responseMimeType) || ''));
}
function dsText(r) {
  try { return String(((((r || {}).choices || [])[0] || {}).message || {}).content || '').trim(); } catch (e) { return ''; }
}
function searchLang() {
  let c = '';
  try { c = String(($('Profile').first().json || {}).country || ''); } catch (e) {}
  const map = { india: 'en-IN', 'united states': 'en-US', usa: 'en-US', 'united kingdom': 'en-GB', uk: 'en-GB', australia: 'en-AU', canada: 'en-CA', singapore: 'en-SG', 'united arab emirates': 'en-AE', uae: 'en-AE' };
  return map[c.trim().toLowerCase()] || 'en';
}
