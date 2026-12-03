/*DSCOMMON*/
// A plain DeepSeek call for steps that need no web search (writing, extraction, analysis).
return $input.all().map((it, i) => {
  const prompt = promptOf(it.json);
  const json = wantsJson(it.json) || /\bjson\b/i.test(prompt.slice(-1500));
  const body = { model: DS_MODEL, thinking: { type: 'disabled' }, max_tokens: 8000,
    messages: [{ role: 'user', content: prompt }] };
  if (json) body.response_format = { type: 'json_object' };
  return { json: { i, queries: [], sources: [], dsBody: body } };
});
