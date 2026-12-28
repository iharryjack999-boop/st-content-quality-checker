# Content Quality Checker (Netlify)

Paste text or a URL and get an overall score plus Value, Originality, Readiness, Grammar, Uniqueness, E-E-A-T, Trust and Valuable information scores, with issues and fixes.

## Deploy
Functions need a real deploy, so use one of these (drag-and-drop may skip the functions):
1. Push this folder to GitHub, then Netlify > Add new site > Import from Git (no build command, publish dir `public`, already set in netlify.toml), or
2. `npm i -g netlify-cli`, then `netlify deploy --prod` in this folder.

## Environment variables (Site configuration > Environment variables)
| Name | Required | Example |
|---|---|---|
| `AI_API_KEY` | yes | your provider key |
| `AI_BASE_URL` | yes | any OpenAI-compatible endpoint, e.g. `https://api.deepseek.com` or `https://openrouter.ai/api/v1` |
| `AI_MODEL` | yes | model name from your provider, e.g. `deepseek-chat` |
| `TAVILY_API_KEY` | recommended | Free key from tavily.com: 1,000 searches a month, no card needed. Each check uses 5 searches (about 200 checks a month). |
| `SERPER_API_KEY` | optional | Alternative from serper.dev: 2,500 free searches once at signup, no card. Used only if no Tavily key is set. |
| `BRAVE_API_KEY` | optional | Brave asks for a card, so skip it unless you already have a key. |

Keys stay on the server inside the functions; they are never sent to the browser.

## Notes
- Each function works inside a 24 second budget (Netlify's documented limit is 30 to 60 seconds), and the page retries by itself up to 3 times if the AI is slow, rate limited or returns a broken reply. Set `FN_BUDGET_MS` to change the budget.
- Small models (around 7B) may return weaker scores or invalid JSON. A larger model gives better results.
- Uniqueness finds related pages online (via Tavily or Serper) and asks the AI how much new information and angle your content adds compared with them. It is not a copy-paste scan. It needs a search key and the AI variables.
- URL fetching blocks localhost and private network addresses. Pages that need login or render content with JavaScript may return little text; paste the text instead.

## Files
- `public/index.html` the app
- `netlify/functions/extract.js` reads a page from a URL
- `netlify/functions/analyze.js` AI scoring for 7 checks
- `netlify/functions/fix.js` writes the "Do it for me" rewrite for an issue
- `netlify/functions/share.mjs` and `report.mjs` save and load shared reports (Netlify Blobs) for short links like /r/AbC123xYz9
- `netlify/functions/version.js` lets the page confirm the functions are up to date (shown at the bottom of the left panel)
- `netlify/functions/uniqueness.js` online uniqueness check
- `netlify/lib/util.js` shared helpers
