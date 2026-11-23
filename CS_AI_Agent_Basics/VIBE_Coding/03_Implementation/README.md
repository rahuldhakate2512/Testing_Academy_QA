# Rahul Automation Hub

Simple local React app with Jira-backed **Test Case**, **Test Strategy**, and **Test Plan** generators and Jira/Groq settings.

## Run locally

Requires Node.js 20+.

```powershell
npm install
npm run dev
```

Open [http://localhost:5176](http://localhost:5176).

## Configuration and privacy

The backend reads the repository-root `.env` (the parent of `CS_AI_Agent_Basics`) without printing or changing it. It uses `JIRA_URL`, `JIRA_EMAIL`, `JIRA_API_KEY`, and `GROQ_API_KEY`. Groq is selected automatically, and the app supplies its default model; no provider or model setting is required.

The Settings page can save or test connections. Saved values are kept on the backend at `src/backend/config/settings.local.json`, which is git-ignored. Empty secret inputs keep the current secret. The browser only receives a masked secret value, never the actual token or key. Nothing is written to browser storage. Cancel reloads saved/environment settings and discards unsaved edits.

The Settings page lets you save or test the Groq API key. Jira and Groq calls are live only when the credentials and services are reachable.

## Use

Use any tab to enter a Jira issue key or Jira link, such as `QA-123` or `https://example.atlassian.net/browse/QA-123`, then Generate. Test Case generation uses `POST /api/generate/test-cases` and the exact prompt in `src/backend/prompts/test-case.md` (copied from `Test_Case_Template.md`). It sends only the Jira key, summary, description, and acceptance criteria in the prompt's Context section. Normal-sized Jira content is sent in one request. Large issues are processed in bounded segments, requesting up to five cases per segment and merging valid results, with a 25-case total cap. If Groq rejects a segment with HTTP 413, that segment is split and retried. If a normal-sized request reaches a Groq rate limit, the backend retries with smaller Jira segments and returns cases from successful segments when another segment cannot complete. The UI labels partial results as pending and identifies skipped or remaining segments. Test Case calls use low reasoning effort and suppress separate reasoning output so the response budget is available for the requested tables. The output is capped at 8,192 completion tokens (12,288 on retry if Groq reports token-limit exhaustion). The backend validates the case count, five-step limit, and three required tables, including the Traceability Matrix Note column; it retries once for an empty or invalid result and up to three times after waiting for Groq's 429 retry time.

Test Strategy generation uses `POST /api/generate/test-strategy` and the prompt in `src/backend/prompts/test-strategy.md`, copied exactly from `Test_Strategy_Template.md`. It reuses Jira issue retrieval and rich-text-to-Markdown conversion, validates exact section headings and order, and retries once when the output structure is invalid. If Groq reaches a request or token limit, it generates the remaining sections in smaller groups and returns completed sections with pending sections identified; the UI shows: “Due to limit reached this is pending and Generated data for some points”. The full request waits/retries once when Groq provides a 429 reset time; fallback section requests stop on a further 429 so completed work is retained. The strategy source includes subtasks and linked issues only when their references are already present in Jira's issue response; it makes no additional issue queries. Jira links to hosts other than the configured URL are rejected. Each tab keeps its own input, loading state, and result. Copy and Download (.md) export the active document.

Groq requests use temperature 0 and a fixed seed. Provider-side changes can still cause output variation.

## Verification

```powershell
npm run build
npm test
npx playwright install chromium
npm run test:e2e
```

Backend tests cover Jira key extraction and host validation, Jira rich-text-to-Markdown conversion, preservation and segmentation of large Test Case context, exact prompt copying and Context insertion, Test Strategy section validation/retry/partial output, rate-limit retries and partial results, server-side secret storage/masking, automatic Groq model selection, and mocked Jira/Groq Test Case, Test Strategy, and Test Plan generation. Playwright tests cover tab isolation, Test Case routing/count/progress and partial-result notices, Test Strategy section rendering/export/pending notices, Test Plan Markdown/export, API error handling, and settings masking/save/cancel. Jira/Groq integration checks use mocks; live calls require valid credentials and network access.

## Deployment

The Vercel configuration builds the frontend into `dist` and routes `/api/*` to the existing Express app as a serverless function. All other paths serve the frontend entry point. `.vercelignore` excludes `.env`, the local settings file, and `node_modules`; these are also excluded by `.gitignore`.

Configure these Vercel **Production** environment variables:

- `JIRA_URL`
- `JIRA_EMAIL`
- `JIRA_API_KEY`
- `GROQ_API_KEY`
- `GROQ_MODEL` (optional; defaults to the model configured by the app)
- `APP_ACCESS_PASSWORD` (required; the shared password protecting API access)

Use `VERCEL_TOKEN` only as a local CLI authentication variable; do not add it to the Vercel project environment. In production, settings are read only from environment variables, secrets are returned to the browser as masked values, and Save Settings reports that deployment settings are environment-managed. Ollama is unavailable on Vercel; Groq is used automatically. Enter the `APP_ACCESS_PASSWORD` in the deployment's password gate; it is held in page memory and must be entered again after a reload.

Deploy or redeploy from this folder after linking the Vercel project:

```powershell
npx vercel --prod
```

The API function is configured for a maximum duration of 60 seconds. The account plan and its maximum allowed duration: **Insufficient information to determine.** Generation remains subject to Groq rate limits and Vercel function limits.
