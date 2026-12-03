# AI Visibility Check: project brief (state on 27 Nov 2026)

Owner: Avi Malhotra. Built in n8n on his Hostinger VPS. This brief describes the system as it is today, the decisions behind it and the open problems. The code in this pack is the source of truth; where this brief and the code disagree, the code wins.

## 1. What it is and who it is for

A free tool for founders, used as an outreach asset. A founder enters their company name, email, optional website, optional up to 3 competitors and optional own buyer questions. About 4 minutes later a report page opens showing how often AI assistants recommend the company to buyers, who AI recommends instead, what AI says about the company, which sites AI relies on, how ready the website is for AI, and a fix kit.

## 2. Live system

- n8n 2.45.7 on Hostinger VPS 2119280, project n8n-8xhw. Base URL: https://n8n-8xhw.srv2119280.hstgr.cloud
- Two workflows built from the same source:
  - **DeepSeek version (current, live):** workflow id g7nITYiKYVOtDHzv. Form: /webhook/ai-visibility-ds. Run: /webhook/ai-visibility-ds-run. Report: /webhook/ai-visibility-ds-report?id=... Internal job: /webhook/ai-visibility-ds-job.
  - **Gemini version (older, out of credit):** workflow id VLgUWyXHgNBS8Xay, paths without "-ds". Not yet updated with the November changes. Its old credential was converted into the DeepSeek key, so it needs a new credential before it can run.
- Search for the DeepSeek version: a self-hosted SearXNG container (aiv-searxng) on the n8n Docker network, at http://aiv-searxng:8080/search, settings in ds/searx.yml.
- Credentials are entered by Avi in n8n. Never put API keys in files or chat.

## 3. How one report is made (in order)

1. **Validate request** (src/01_validate.js): checks input, rate limits (one report at a time, repeat-company window, daily cap), creates the report id, marks the workflow busy.
2. **Find company** (02_find_request.js, 03_profile.js): AI with web search identifies the company: category, country, business type (brand, retailer, platform, service, software), scope.
3. **Site check** (04_site_check.js, 04b_ai_readiness.js): fetches homepage, robots.txt and llms.txt; computes an AI-readiness score out of 100 (ported from the open-source geo-optimizer-skill weights).
4. **Question set** (05_question_set.js, 05_questions_request.js): 16 standard buyer questions for the category and country, researched once and cached per category, plus the founder's own questions.
5. **Ask buyer questions** (06_make_jobs.js): each question asked 3 times to the AI with live web search. 48 answers.
6. **Extract names** (06b_brands_request.js): AI lists every name each answer recommends, with kind (brand, store, other) and scope (specialist or general).
7. **Pick peers** (06c_brand_jobs.js): builds the competitor list. Founder-named competitors first, then the most-named peers of the same business model. General players (Amazon, Flipkart and other everything-stores, or multi-category brands) are left out of the comparison and summarised in one line. Then 4 questions that name the company are asked 3 times each.
8. **Score** (07_score.js): share of buyer answers that name the company, a 95% confidence range, share of voice vs peers, stage breakdown, sources, trusted sites, knowledge depth, answers without web sources.
9. **Opportunities, insights, fix kit** (07b, 07c, 07d, 08): pages to get onto, sentiment and praise/criticism phrases, why AI picks the leader, what AI gets wrong, fixes, FAQ drafts, llms.txt draft.
10. **Build and render report** (09_build_report.js, 10_render_report.js).

**Headline score** (09_build_report.js): 60% x share of buyer answers that name you + 20% x website AI-readiness + 20% x whether AI recognises you by name (100, 50 or 0).

DeepSeek version: every "Gemini: X" node is replaced by a chain (src/ds/): write search queries, run them on SearXNG, answer with numbered citations, then an adapter turns the answer into the same shape Gemini returned, so the downstream code is shared.

## 4. Decisions made, and the data behind them

- **DeepSeek + self-hosted search instead of Gemini:** Gemini cost too much. A DeepSeek report uses about 89,000 input and 40,000 output tokens: about $0.07 at peak price, half off-peak. Search is free.
- **Search engines Yahoo, DuckDuckGo, Google CSE, Wikipedia; one search every 2 seconds; identical searches shared across the 3 repeat runs:** on 27 Nov, Google CSE was rate-limited after about 12 searches and DuckDuckGo showed CAPTCHAs, so 84 of 96 searches came back empty. Yahoo returned clean results on every test query; Brave returned mostly broken ad links. After the change, 66 of 66 buyer searches returned results.
- **Peers only in the comparison:** a founder cannot compete with Amazon on range. For DuckDuckBaby (baby products, India) the rival changed from Amazon to FirstCry.
- **Sentiment score:** 50 + 50 x (positive - negative) / number of quotes. This matches the formula used by Elmo (positive 100, neutral 50, negative 0, averaged).

## 5. Known problems and open questions

- "How AI talks about you" can rest on very few sentences (DuckDuckBaby: 2), which makes the tone score unreliable for small brands.
- "What AI gets wrong" flags facts that are simply not on the company's website, which may be true.
- FAQ drafts in the fix kit contain "[Add: ...]" placeholders.
- "Amazon" and "Amazon Business" can appear separately.
- The extraction AI sometimes mislabels names (for example a product brand as a store); the peer list depends on these labels.
- The 16-question set is cached per category: if it is biased, every company in that category gets the same bias.
- When the 3 repeat runs write the same searches (most do), they share the same search results, so those repeats vary only in the AI's wording, not in what it read.
- Report email is switched off (EMAIL_OFF=1).
- Reports and rate-limit state are stored in the workflow's static data, so only one report can run at a time.
- No written design existed before this brief.

## 6. Live result used for testing

DuckDuckBaby (duckduckbaby.in), 27 Nov 2026: score 41/100, named in 4 of 48 buyer answers (likely 3-20%), share of voice 6% vs FirstCry 52%, The Mom Store 22%, Hopscotch 7%, AllThingsBaby.com 6%, OZi 6%. Website readiness 79/100. Report: https://n8n-8xhw.srv2119280.hstgr.cloud/webhook/ai-visibility-ds-report?id=9eclfb9u9jkp2wejmwyp

## 7. Building, testing and deploying

- Build DeepSeek version: `PROVIDER=deepseek WF_ID=g7nITYiKYVOtDHzv DS_CRED_ID=XPJU3LHZP3vmnXn2 DS_CRED_NAME="DeepSeek API key" EMAIL_OFF=1 OUT=ops/ds.json python3 build.py`
- Build Gemini version: `WF_ID=VLgUWyXHgNBS8Xay CRED_ID=<new credential id> CRED_NAME="<name>" EMAIL_OFF=1 OUT=ops/gemini.json python3 build.py`
- Tests: `WF_FILE=ops/ds.json node test/ds_chain.js`, `node test/peers.js`, `node test/run.js` (all mocked; no live calls).
- Deploy: the VPS is reached through the Hostinger connector (Docker Compose projects; content and environment limits are 8,192 characters each). Small changes are deployed with ops/patch: gen.py makes find-and-replace edits between two builds, srv2.js runs in a one-off n8n container, exports the live workflow, applies the edits, checks a hash of every changed node against the new build, then imports and publishes. Never delete Docker projects that mount volumes.
