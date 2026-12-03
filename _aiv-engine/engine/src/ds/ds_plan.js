/*DSCOMMON*/
// Step 1 of a search-backed answer: DeepSeek decides what to search, like an assistant does before it answers.
const today = new Date().toISOString().slice(0, 10);
const lang = searchLang();
return $input.all().map((it, i) => {
  const prompt = promptOf(it.json);
  const sys = `You plan the web searches an AI assistant runs before it answers a user. Today is ${today}. Read the user's message and write the 1 or 2 search queries the assistant should type into a search engine to answer it well: 3 to 10 words each, specific, in the user's language, including the place if the message names one. Return json like {"queries": ["best resale flat platform noida", "verified resale flats delhi ncr reviews"]}.`;
  return { json: {
    i, prompt, json: wantsJson(it.json), lang,
    dsBody: { model: DS_MODEL, thinking: { type: 'disabled' }, temperature: 0.3, max_tokens: 200,
      response_format: { type: 'json_object' },
      messages: [{ role: 'system', content: sys }, { role: 'user', content: prompt.slice(0, 4000) }] }
  } };
});
