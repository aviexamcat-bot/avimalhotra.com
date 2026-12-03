# AI visibility check: engine

The page lives in `/check` on avimalhotra.com (GitHub Pages).
This folder is the engine that runs on Cloudflare (Workers + Workflows + KV).
The leading underscore keeps GitHub Pages from publishing this folder.

- `worker/` is what Cloudflare deploys (root directory for Workers Builds).
- `engine/` holds the step code; `node engine/build.mjs` regenerates `worker/src/nodes.gen.js`.
- `test/` holds the tests: `cd worker && npm test`.

Secrets are set in Cloudflare only, never in files: DEEPSEEK_API_KEY (required), OWNER_KEY, SERPER_API_KEY (optional).
