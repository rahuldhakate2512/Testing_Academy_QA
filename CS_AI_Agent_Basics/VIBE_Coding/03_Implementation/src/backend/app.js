import express from "express";
import { createHash, timingSafeEqual } from "node:crypto";
import dotenv from "dotenv";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { fetchIssue } from "./jira.js";
import { generatePlan } from "./generator.js";
import { generateTestStrategy, testStrategySource } from "./test-strategy-generator.js";
import {
  extractIssueKeyForJiraHost,
  generateTestCases,
  testCaseSource
} from "./test-case-generator.js";
import { isProductionEnvironment, publicSettings, resolveSettings, saveSettings } from "./settings.js";

const here = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(here, "../../../../../.env") });

const app = express();
app.use(express.json({ limit: "1mb" }));
app.use("/api", (req, res, next) => {
  if (!isProductionEnvironment()) return next();

  const expected = process.env.APP_ACCESS_PASSWORD;
  if (!expected) {
    return res.status(503).json({ error: "APP_ACCESS_PASSWORD is not configured for this deployment." });
  }

  const supplied = req.get("x-app-access-password") || "";
  const expectedHash = createHash("sha256").update(expected).digest();
  const suppliedHash = createHash("sha256").update(supplied).digest();
  if (!timingSafeEqual(expectedHash, suppliedHash)) {
    return res.status(401).json({ error: "A valid deployment access password is required." });
  }
  next();
});
const testCaseStatuses = new Map();
const testStrategyStatuses = new Map();

app.get("/api/settings", async (_req, res, next) => {
  try {
    res.json({
      ...publicSettings(await resolveSettings()),
      settingsManaged: isProductionEnvironment()
    });
  } catch (error) {
    next(error);
  }
});

app.post("/api/settings/save", async (req, res, next) => {
  try {
    if (isProductionEnvironment()) {
      return res.json({
        message: "Settings are managed through environment variables on this deployment.",
        settings: publicSettings(await resolveSettings())
      });
    }
    const config = await saveSettings(req.body || {});
    res.json({ message: "Settings saved on this server.", settings: publicSettings(config) });
  } catch (error) {
    next(error);
  }
});

app.post("/api/settings/test-jira", async (req, res, next) => {
  try {
    const config = await resolveSettings(req.body || {});
    if (!config.jiraEmail || !config.jiraApiKey || !config.jiraUrl) {
      return res.status(503).json({ error: "Enter the Jira URL, email, and API token in Settings." });
    }
    const base = new URL(config.jiraUrl);
    if (base.protocol !== "https:" || !base.hostname.endsWith(".atlassian.net")) {
      return res.status(400).json({ error: "Use a valid HTTPS Jira Cloud URL ending in atlassian.net." });
    }
    const response = await fetch(`${base.origin}/rest/api/3/myself`, {
      headers: {
        Authorization: `Basic ${Buffer.from(`${config.jiraEmail}:${config.jiraApiKey}`).toString("base64")}`,
        Accept: "application/json"
      },
      signal: AbortSignal.timeout(15000)
    });
    if (response.status === 401) return res.status(401).json({ error: "Jira authentication failed. Check the email and API token." });
    if (response.status === 403) return res.status(403).json({ error: "The Jira account is not permitted to connect." });
    if (!response.ok) return res.status(502).json({ error: `Jira connection test failed (HTTP ${response.status}).` });
    res.json({ message: "Jira connection successful." });
  } catch (error) {
    next(error);
  }
});

app.post("/api/settings/test-groq", async (req, res, next) => {
  try {
    const config = await resolveSettings(req.body || {});
    if (!config.groqApiKey) return res.status(503).json({ error: "Enter a Groq API key in Settings." });
    const response = await fetch("https://api.groq.com/openai/v1/models", {
      headers: { Authorization: `Bearer ${config.groqApiKey}` },
      signal: AbortSignal.timeout(15000)
    });
    if (response.status === 401) return res.status(401).json({ error: "Groq authentication failed. Check the API key." });
    if (!response.ok) return res.status(502).json({ error: `Groq connection test failed (HTTP ${response.status}).` });
    res.json({ message: "Groq connection successful." });
  } catch (error) {
    if (error.name === "TypeError" || error.name === "TimeoutError") {
      return res.status(502).json({ error: "Groq could not be reached. Check your network connection." });
    }
    next(error);
  }
});

app.post("/api/generate/test-plan", async (req, res, next) => {
  try {
    const input = req.body || {};
    const config = await resolveSettings(input);
    const { issue, source, url } = await fetchIssue(input.issueInput, config);
    const plan = await generatePlan(source, issue.key, typeof input.strategy === "string" ? input.strategy : "", config);
    res.json({ issueKey: issue.key, issueUrl: url, plan });
  } catch (error) {
    next(error);
  }
});

app.post("/api/generate/test-strategy", async (req, res, next) => {
  let requestId = "";
  try {
    const input = req.body || {};
    const config = await resolveSettings(input);
    requestId = typeof input.requestId === "string" &&
      /^[\da-f]{8}-[\da-f]{4}-4[\da-f]{3}-[89ab][\da-f]{3}-[\da-f]{12}$/i.test(input.requestId)
      ? input.requestId
      : "";
    if (requestId) testStrategyStatuses.set(requestId, { waiting: false, retryNumber: 0, phase: "retrieving" });
    const issueKey = extractIssueKeyForJiraHost(input.issueInput, config.jiraUrl);
    const { issue, source, url } = await fetchIssue(issueKey, config);
    if (requestId) testStrategyStatuses.set(requestId, { waiting: false, retryNumber: 0, phase: "generating" });
    const generated = await generateTestStrategy(testStrategySource(issue, source), issue.key, config, {
      onRateLimitWait: (status) => {
        if (requestId) testStrategyStatuses.set(requestId, { ...status, phase: "generating" });
      }
    });
    res.json({ issueKey: issue.key, issueUrl: url, ...generated });
  } catch (error) {
    next(error);
  } finally {
    if (requestId) testStrategyStatuses.delete(requestId);
  }
});

app.get("/api/generate/test-strategy/status/:requestId", (req, res) => {
  const requestId = req.params.requestId;
  if (!/^[\da-f]{8}-[\da-f]{4}-4[\da-f]{3}-[89ab][\da-f]{3}-[\da-f]{12}$/i.test(requestId)) {
    return res.status(400).json({ error: "Invalid generation request ID." });
  }
  res.json(testStrategyStatuses.get(requestId) || { waiting: false, retryNumber: 0 });
});

app.get("/api/generate/test-cases/status/:requestId", (req, res) => {
  const requestId = req.params.requestId;
  if (!/^[\da-f]{8}-[\da-f]{4}-4[\da-f]{3}-[89ab][\da-f]{3}-[\da-f]{12}$/i.test(requestId)) {
    return res.status(400).json({ error: "Invalid generation request ID." });
  }
  res.json(testCaseStatuses.get(requestId) || { waiting: false, retryNumber: 0 });
});

app.post("/api/generate/test-cases", async (req, res, next) => {
  let requestId = "";
  try {
    const input = req.body || {};
    const config = await resolveSettings(input);
    const issueKey = extractIssueKeyForJiraHost(input.issueInput, config.jiraUrl);
    const { issue, acceptanceCriteria, url } = await fetchIssue(issueKey, config);
    requestId = typeof input.requestId === "string" &&
      /^[\da-f]{8}-[\da-f]{4}-4[\da-f]{3}-[89ab][\da-f]{3}-[\da-f]{12}$/i.test(input.requestId)
      ? input.requestId
      : "";
    if (requestId) testCaseStatuses.set(requestId, { waiting: false, retryNumber: 0 });
    const source = testCaseSource(issue, acceptanceCriteria);
    const generated = await generateTestCases(
      source,
      issue.key,
      config,
      {
        onRateLimitWait: (status) => {
          if (requestId) testCaseStatuses.set(requestId, { ...testCaseStatuses.get(requestId), ...status });
        },
        onProgress: (status) => {
          if (requestId) testCaseStatuses.set(requestId, { ...testCaseStatuses.get(requestId), ...status });
        }
      }
    );
    res.json({
      issueKey: issue.key,
      issueUrl: url,
      testCases: generated.testCases,
      caseCount: generated.caseCount,
      sourceSegmented: generated.sourceSegmented,
      sourcePartial: generated.sourcePartial,
      rateLimited: generated.rateLimited || false,
      limitReached: generated.limitReached || false,
      skippedSegments: generated.skippedSegments || 0,
      remainingSegments: generated.remainingSegments || 0,
      processedSegments: generated.processedSegments || 0,
      totalSegments: generated.totalSegments || 0
    });
  } catch (error) {
    next(error);
  } finally {
    if (requestId) testCaseStatuses.delete(requestId);
  }
});

app.use((error, _req, res, _next) => {
  if (res.headersSent) return;
  const status = error.status || (error.type === "entity.parse.failed" ? 400 : 502);
  const message = error.type === "entity.parse.failed"
    ? "Invalid request body. Send valid JSON."
    : error.name === "TimeoutError"
      ? "The request timed out. Try again."
      : error.name === "TypeError"
        ? "A configured service could not be reached. Check its URL and network connection."
        : error.message || "The request could not be completed.";
  res.status(status).json({ error: message });
});

export default app;
