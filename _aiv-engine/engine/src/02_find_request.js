const v = $input.first().json;
const prompt = `Use Google Search to identify the company "${v.company}"${v.website ? ` whose website is ${v.website}` : ''}.
Return ONLY one JSON object and no other text, in exactly this shape:
{"official_name":"","website":"","one_line":"what they sell and to whom, one sentence","category":"","category_key":"","buyer_type":"consumers|businesses|both","business_type":"brand|retailer|platform|service|software","customer":"who buys from them","country":"","city":"main city or empty","scope":"local|national","region":"the metro area or state they serve, or empty"}
Rules:
- category: the plain words a buyer types when looking for this kind of product or service, 2 to 5 words. Examples: "whisky glasses and barware", "resale flats", "CRM software", "strategy consulting for startups". No brand names. No marketing adjectives such as premium, luxury, handcrafted, artisanal, best. No material or quality claims.
- category_key: the same category as 1 to 3 lowercase generic words, for example "barware", "resale homes", "crm software".
- business_type: "brand" if they make or sell their own products, "retailer" if they mainly sell other companies' brands through their own store or website, "platform" if they are a marketplace or platform that connects buyers with sellers or listings, "service" for agencies, consultants and other services, "software" for software products.
- scope: "local" if buyers choose them because they serve a particular city or region (for example real estate, clinics, local services), otherwise "national".
- Use empty strings when you are not sure. Never invent a website address.`;

return [{
  json: {
    model: v.config.MODEL,
    geminiBody: {
      contents: [{ role: 'user', parts: [{ text: prompt }] }],
      tools: [{ google_search: {} }]
    }
  }
}];
