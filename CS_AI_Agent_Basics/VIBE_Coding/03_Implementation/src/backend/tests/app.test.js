import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { adfToMarkdown, extractIssueKey, issueSource } from "../jira.js";
import { DEFAULT_GROQ_MODEL, publicSettings, resolveSettings, saveSettings } from "../settings.js";
import { completeWithGroq } from "../groq.js";
import {
  extractIssueKeyForJiraHost,
  generateTestCases,
  testCaseSource
} from "../test-case-generator.js";
import {
  generateTestStrategy,
  TEST_STRATEGY_SECTIONS,
  testStrategySource,
  validateTestStrategy
} from "../test-strategy-generator.js";
import app from "../app.js";

const testStrategyHeadings = [
  "Document Control",
  "1 Introduction and Scope",
  "2 Test Approach and Levels",
  "3 Test Types",
  "4 Test Automation Strategy",
  "5 Test Environments and Test Data",
  "6 Roles, Responsibilities and Communication",
  "7 Defect Management",
  "8 Entry, Exit Criteria and Metrics",
  "9 Risks, Assumptions, Dependencies and Constraints",
  "10 Tools, Deliverables and Approval"
];

function testStrategyMarkdown(headings = testStrategyHeadings) {
  return [
    "# Test Strategy",
    ...headings.flatMap((heading, index) => [
      `## ${heading}`,
      "",
      index === 0
        ? "| Attribute | Value |\n| --- | --- |\n| Status | Draft |"
        : "- Insufficient information to determine.",
      ""
    ])
  ].join("\n");
}

function testCaseMarkdown(issueKey, tidNumber, requirementId) {
  const tid = `TC-${issueKey.replace(/-/g, "")}-${String(tidNumber).padStart(3, "0")}`;
  return `Total test cases: 1

## Test Cases
| TID | Req ID | Category | Description | Pre-conditions | Test Data | Steps | Expected Result | Priority |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| ${tid} | ${requirementId} | Functional | Verify the requirement | None | None | 1) Submit | Succeeds | P1 |

## Traceability Matrix
| Req ID | Requirement summary | Test case IDs | Coverage (Full / Partial / None) | Note |
| --- | --- | --- | --- | --- |
| ${requirementId} | Requirement | ${tid} | Full | Covered |

## Gaps and Questions
| # | Req ID | Gap | Question for author |
| --- | --- | --- | --- |`;
}

function manyTestCasesMarkdown(issueKey, count, steps = "1) Submit", startIndex = 1) {
  const tids = Array.from({ length: count }, (_value, index) => (
    `TC-${issueKey.replace(/-/g, "")}-${String(startIndex + index).padStart(3, "0")}`
  ));
  const caseRows = tids.map((tid) => (
    `| ${tid} | ${issueKey}-AC1 | Functional | Verify the requirement | None | None | ${steps} | Succeeds | P1 |`
  ));
  return `Total test cases: ${count}

## Test Cases
| TID | Req ID | Category | Description | Pre-conditions | Test Data | Steps | Expected Result | Priority |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
${caseRows.join("\n")}

## Traceability Matrix
| Req ID | Requirement summary | Test case IDs | Coverage | Note |
| --- | --- | --- | --- | --- |
| ${issueKey}-AC1 | Requirement | ${tids.join(", ")} | Full | Covered |

## Gaps and Questions
| # | Req ID | Gap | Question for author |
| --- | --- | --- | --- |`;
}

test("issue keys can be extracted from Jira links", () => {
  assert.equal(extractIssueKey("AB-12"), "AB-12");
  assert.equal(extractIssueKey("https://example.atlassian.net/browse/qa-345?focusedCommentId=1"), "QA-345");
  assert.throws(() => extractIssueKey("not a Jira issue"), /Enter a Jira issue key/);
});

test("ADF becomes readable Markdown, including formatting, lists and tables", () => {
  const markdown = adfToMarkdown({
    type: "doc",
    content: [
      { type: "heading", attrs: { level: 2 }, content: [{ type: "text", text: "Details" }] },
      { type: "paragraph", content: [{ type: "text", text: "Important", marks: [{ type: "strong" }] }] },
      { type: "bulletList", content: [{ type: "listItem", content: [{ type: "paragraph", content: [{ type: "text", text: "First" }] }] }] },
      { type: "table", content: [
        { type: "tableRow", content: [{ type: "tableHeader", content: [{ type: "paragraph", content: [{ type: "text", text: "Name" }] }] }] },
        { type: "tableRow", content: [{ type: "tableCell", content: [{ type: "paragraph", content: [{ type: "text", text: "QA" }] }] }] }
      ] }
    ]
  });
  assert.match(markdown, /## Details/);
  assert.match(markdown, /\*\*Important\*\*/);
  assert.match(markdown, /- First/);
  assert.match(markdown, /\| Name \|/);
  assert.match(markdown, /\| QA \|/);
});

test("issue source includes missing-information markers and metadata", () => {
  const source = issueSource({ key: "QA-2", fields: { summary: "A story" } });
  assert.match(source, /# QA-2: A story/);
  assert.match(source, /Insufficient information to determine\./);
});

test("Test Case prompt is an exact copy of the supplied template", async () => {
  const supplied = await readFile(new URL("../../../Test_Case_Template.md", import.meta.url), "utf8");
  const runtime = await readFile(new URL("../prompts/test-case.md", import.meta.url), "utf8");
  assert.equal(runtime, supplied);
});

test("Test Strategy prompt is an exact copy of the supplied template", async () => {
  const supplied = await readFile(new URL("../../../Test_Strategy_Template.md", import.meta.url), "utf8");
  const runtime = await readFile(new URL("../prompts/test-strategy.md", import.meta.url), "utf8");
  assert.equal(runtime, supplied);
});

test("Test Strategy validation enforces every exact section heading once and in order", () => {
  assert.deepEqual(TEST_STRATEGY_SECTIONS, testStrategyHeadings);
  assert.equal(validateTestStrategy(testStrategyMarkdown()), true);
  assert.equal(validateTestStrategy(testStrategyMarkdown(testStrategyHeadings.slice(0, -1))), false);
  const reordered = [...testStrategyHeadings];
  [reordered[1], reordered[2]] = [reordered[2], reordered[1]];
  assert.equal(validateTestStrategy(testStrategyMarkdown(reordered)), false);
});

test("Test Strategy source keeps Jira rich text and response-provided issue references", () => {
  const source = testStrategySource({
    key: "QA-200",
    fields: {
      subtasks: [{ key: "QA-201", fields: { summary: "Review subtask" } }],
      issuelinks: [{
        type: { name: "Blocks", outward: "blocks" },
        outwardIssue: { key: "QA-202", fields: { summary: "Related issue" } }
      }]
    }
  }, "# QA-200: Product requirement\n\n## Description\n\n| Field | Value |\n| --- | --- |\n| Scope | Submit form |");
  assert.match(source, /\| Field \| Value \|/);
  assert.match(source, /\| Sub-task \| QA-201 \| Review subtask \|/);
  assert.match(source, /\| blocks \| QA-202 \| Related issue \|/);
});

test("Test Case context contains only the requested Jira fields in Markdown", () => {
  const source = testCaseSource({
    key: "QA-9",
    fields: {
      summary: "A story",
      description: { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "Details" }] }] },
      status: { name: "Open" },
      priority: { name: "High" }
    }
  }, "- User can submit.");
  assert.match(source, /Issue key: QA-9/);
  assert.match(source, /Summary:\nA story/);
  assert.match(source, /Description:\nDetails/);
  assert.match(source, /Acceptance criteria:\n- User can submit\./);
  assert.doesNotMatch(source, /Open|High/);
});

test("Test Case source retains all Jira fields for segmented processing", () => {
  const source = testCaseSource({
    key: "QA-10",
    fields: {
      summary: `${"S".repeat(2000)}SUMMARY_END`,
      description: `${"D".repeat(13000)}DESCRIPTION_END`
    }
  }, `${"A".repeat(9000)}CRITERIA_END`);
  assert.ok(source.length > 23000);
  assert.match(source, /SUMMARY_END/);
  assert.match(source, /DESCRIPTION_END/);
  assert.match(source, /CRITERIA_END/);
});

test("Groq uses its configured API key with an automatic default model", async () => {
  const config = await resolveSettings({}, {
    file: path.join(os.tmpdir(), `missing-settings-${process.pid}.json`),
    env: { GROQ_API_KEY: "configured-key" }
  });
  assert.equal(config.groqApiKey, "configured-key");
  assert.equal(DEFAULT_GROQ_MODEL, "openai/gpt-oss-120b");
  assert.equal(config.groqModel, DEFAULT_GROQ_MODEL);
});

test("production settings use only environment values", async () => {
  const config = await resolveSettings({
    jiraUrl: "https://untrusted.example",
    jiraEmail: "untrusted@example.invalid",
    jiraApiKey: "untrusted-jira-key",
    groqApiKey: "untrusted-groq-key"
  }, {
    file: path.join(os.tmpdir(), `missing-production-settings-${process.pid}.json`),
    env: {
      VERCEL: "1",
      JIRA_URL: "https://configured.atlassian.net/",
      JIRA_EMAIL: "configured@example.invalid",
      JIRA_API_KEY: "configured-jira-key",
      GROQ_API_KEY: "configured-groq-key",
      GROQ_MODEL: "configured/model"
    }
  });
  assert.equal(config.jiraUrl, "https://configured.atlassian.net");
  assert.equal(config.jiraEmail, "configured@example.invalid");
  assert.equal(config.jiraApiKey, "configured-jira-key");
  assert.equal(config.groqApiKey, "configured-groq-key");
  assert.equal(config.groqModel, "configured/model");
});

test("production APIs require the access password and use environment settings", async () => {
  const envKeys = [
    "VERCEL", "NODE_ENV", "APP_ACCESS_PASSWORD", "JIRA_URL", "JIRA_EMAIL",
    "JIRA_API_KEY", "GROQ_API_KEY", "GROQ_MODEL"
  ];
  const previousEnv = Object.fromEntries(envKeys.map((key) => [key, process.env[key]]));
  const originalFetch = globalThis.fetch;
  const externalRequests = [];
  process.env.VERCEL = "1";
  process.env.NODE_ENV = "production";
  process.env.APP_ACCESS_PASSWORD = "test-deployment-password";
  process.env.JIRA_URL = "https://configured.atlassian.net";
  process.env.JIRA_EMAIL = "configured@example.invalid";
  process.env.JIRA_API_KEY = "configured-jira-secret";
  process.env.GROQ_API_KEY = "configured-groq-secret";
  process.env.GROQ_MODEL = "configured/model";
  globalThis.fetch = async (url, options = {}) => {
    externalRequests.push({ url: String(url), headers: options.headers });
    return new Response("{}", { status: 200, headers: { "content-type": "application/json" } });
  };
  const server = app.listen(0, "127.0.0.1");
  try {
    await new Promise((resolve) => server.once("listening", resolve));
    const root = `http://127.0.0.1:${server.address().port}`;
    const unauthorized = await originalFetch(`${root}/api/settings`);
    const wrongPassword = await originalFetch(`${root}/api/settings`, {
      headers: { "x-app-access-password": "wrong-password" }
    });
    assert.equal(unauthorized.status, 401);
    assert.equal(wrongPassword.status, 401);

    const headers = { "x-app-access-password": "test-deployment-password" };
    const settingsResponse = await originalFetch(`${root}/api/settings`, { headers });
    const settings = await settingsResponse.json();
    assert.equal(settingsResponse.status, 200);
    assert.equal(settings.settingsManaged, true);
    assert.equal(settings.jiraUrl, "https://configured.atlassian.net");
    assert.equal(settings.jiraApiKeyMasked, "••••••••cret");
    assert.equal(settings.groqApiKeyMasked, "••••••••cret");
    assert.equal(JSON.stringify(settings).includes("configured-jira-secret"), false);
    assert.equal(JSON.stringify(settings).includes("configured-groq-secret"), false);

    const saveResponse = await originalFetch(`${root}/api/settings/save`, {
      method: "POST",
      headers: { ...headers, "content-type": "application/json" },
      body: JSON.stringify({
        jiraUrl: "https://untrusted.example",
        jiraEmail: "untrusted@example.invalid",
        jiraApiKey: "untrusted-jira-secret",
        groqApiKey: "untrusted-groq-secret"
      })
    });
    const saved = await saveResponse.json();
    assert.equal(saved.message, "Settings are managed through environment variables on this deployment.");
    assert.equal(saved.settings.jiraUrl, "https://configured.atlassian.net");

    for (const kind of ["jira", "groq"]) {
      const response = await originalFetch(`${root}/api/settings/test-${kind}`, {
        method: "POST",
        headers: { ...headers, "content-type": "application/json" },
        body: JSON.stringify({ jiraApiKey: "untrusted-jira-secret", groqApiKey: "untrusted-groq-secret" })
      });
      assert.equal(response.status, 200);
    }
    assert.equal(externalRequests.length, 2);
    assert.match(externalRequests[0].url, /configured\.atlassian\.net\/rest\/api\/3\/myself$/);
    assert.equal(externalRequests[0].headers.Authorization,
      `Basic ${Buffer.from("configured@example.invalid:configured-jira-secret").toString("base64")}`);
    assert.equal(externalRequests[1].url, "https://api.groq.com/openai/v1/models");
    assert.equal(externalRequests[1].headers.Authorization, "Bearer configured-groq-secret");

    delete process.env.APP_ACCESS_PASSWORD;
    const missingConfiguration = await originalFetch(`${root}/api/settings`, { headers });
    assert.equal(missingConfiguration.status, 503);
  } finally {
    globalThis.fetch = originalFetch;
    for (const [key, value] of Object.entries(previousEnv)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
    await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
  }
});

test("Groq rate limits return an actionable error", async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => new Response(JSON.stringify({
    error: { message: "Rate limit reached on tokens per minute (TPM)." }
  }), {
    status: 429,
    headers: { "content-type": "application/json", "retry-after": "8" }
  });
  try {
    await assert.rejects(
      completeWithGroq([], { groqApiKey: "test-key", groqModel: DEFAULT_GROQ_MODEL }, "test-case"),
      (error) => error.status === 429 &&
        /token-per-minute rate limit reached/i.test(error.message) &&
        /retry in 8 seconds/i.test(error.message)
    );
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("Groq 413 returns actionable guidance for oversized Test Case requests", async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => new Response("", { status: 413 });
  try {
    await assert.rejects(
      completeWithGroq([], { groqApiKey: "test-key", groqModel: DEFAULT_GROQ_MODEL }, "test-case"),
      (error) => error.status === 413 && /request as too large/i.test(error.message) &&
        /processed in segments/i.test(error.message)
    );
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("Groq empty responses expose completion-limit exhaustion for retry handling", async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => new Response(JSON.stringify({
    choices: [{ finish_reason: "length", message: { content: "" } }]
  }), { status: 200, headers: { "content-type": "application/json" } });
  try {
    await assert.rejects(
      completeWithGroq([], { groqApiKey: "test-key", groqModel: DEFAULT_GROQ_MODEL }, "test-case"),
      (error) => error.code === "empty_completion" &&
        error.finishReason === "length" &&
        /completion token budget/i.test(error.message)
    );
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("saved settings override environment without exposing secrets and blank secret saves retain them", async () => {
  const folder = await mkdtemp(path.join(os.tmpdir(), "qa-settings-"));
  const file = path.join(folder, "settings.local.json");
  try {
    await saveSettings({ jiraApiKey: "jira-secret-1234", groqApiKey: "groq-secret-9876", jiraEmail: "saved@example.com" }, file);
    await saveSettings({ jiraApiKey: "", groqApiKey: "", jiraEmail: "updated@example.com" }, file);
    const config = await resolveSettings({}, { file, env: { JIRA_EMAIL: "env@example.com" } });
    const output = publicSettings(config);
    assert.equal(config.jiraEmail, "updated@example.com");
    assert.equal(output.jiraApiKeyMasked, "••••••••1234");
    assert.equal(output.groqApiKeyMasked, "••••••••9876");
    assert.equal(JSON.stringify(output).includes("jira-secret-1234"), false);
    assert.equal(JSON.stringify(output).includes("groq-secret-9876"), false);
    const stored = JSON.parse(await readFile(file, "utf8"));
    assert.equal(stored.jiraApiKey, "jira-secret-1234");
    assert.equal(stored.groqApiKey, "groq-secret-9876");
  } finally {
    await rm(folder, { recursive: true, force: true });
  }
});

test("test-plan route retrieves Jira and generates through a mocked LLM", async () => {
  const originalFetch = globalThis.fetch;
  const requested = [];
  let groqRequest;
  globalThis.fetch = async (url, options = {}) => {
    requested.push(String(url));
    if (String(url).includes("/rest/api/3/issue/")) {
      return new Response(JSON.stringify({
        key: "QA-123",
        fields: { summary: "Mock requirement", description: "Mock description" }
      }), { status: 200, headers: { "content-type": "application/json" } });
    }
    if (String(url).endsWith("/rest/api/3/field")) {
      return new Response("[]", { status: 200, headers: { "content-type": "application/json" } });
    }
    if (String(url).includes("api.groq.com")) {
      groqRequest = JSON.parse(options.body);
      return new Response(JSON.stringify({
        choices: [{ message: { content: "# Test Plan — QA-123\n\n## Document Control\n\n> Status: DRAFT" } }]
      }), { status: 200, headers: { "content-type": "application/json" } });
    }
    throw new Error("Unexpected mocked request.");
  };
  const server = app.listen(0, "127.0.0.1");
  try {
    await new Promise((resolve) => server.once("listening", resolve));
    const response = await originalFetch(`http://127.0.0.1:${server.address().port}/api/generate/test-plan`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        issueInput: "https://example.atlassian.net/browse/qa-123",
        jiraUrl: "https://example.atlassian.net",
        jiraEmail: "qa@example.invalid",
        jiraApiKey: "test-jira-secret",
        groqApiKey: "test-groq-secret"
      })
    });
    const result = await response.json();
    assert.equal(response.status, 200);
    assert.equal(result.issueKey, "QA-123");
    assert.match(result.plan, /Status: DRAFT/);
    assert.equal(groqRequest.model, DEFAULT_GROQ_MODEL);
    assert.equal(groqRequest.temperature, 0);
    assert.equal(groqRequest.seed, undefined);
    assert.equal(groqRequest.max_completion_tokens, undefined);
    assert.equal(groqRequest.reasoning_effort, undefined);
    assert.equal(groqRequest.include_reasoning, undefined);
    assert.equal(requested.length, 3);
    assert.equal(JSON.stringify(result).includes("test-jira-secret"), false);
    assert.equal(JSON.stringify(result).includes("test-groq-secret"), false);
  } finally {
    globalThis.fetch = originalFetch;
    await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
  }
});

test("Test Strategy route accepts Jira links and IDs, preserves source references, and retries invalid sections", async () => {
  const originalFetch = globalThis.fetch;
  const requested = [];
  const groqRequests = [];
  globalThis.fetch = async (url, options = {}) => {
    const requestUrl = String(url);
    requested.push(requestUrl);
    if (requestUrl.includes("/rest/api/3/issue/")) {
      const issueKey = decodeURIComponent(new URL(requestUrl).pathname.split("/").pop());
      return new Response(JSON.stringify({
        key: issueKey,
        fields: {
          summary: "Product requirement",
          description: {
            type: "doc",
            content: [
              { type: "heading", attrs: { level: 2 }, content: [{ type: "text", text: "Scope" }] },
              { type: "paragraph", content: [{ type: "text", text: "A user can submit a request." }] }
            ]
          },
          subtasks: [{ key: `${issueKey}-1`, fields: { summary: "Review subtask" } }],
          issuelinks: [{
            type: { name: "Blocks", outward: "blocks" },
            outwardIssue: { key: `${issueKey}-2`, fields: { summary: "Related issue" } }
          }]
        }
      }), { status: 200, headers: { "content-type": "application/json" } });
    }
    if (requestUrl.endsWith("/rest/api/3/field")) {
      return new Response("[]", { status: 200, headers: { "content-type": "application/json" } });
    }
    if (requestUrl.includes("api.groq.com")) {
      const body = JSON.parse(options.body);
      groqRequests.push(body);
      const content = groqRequests.length === 1 ? "## Document Control\n\nIncomplete." : testStrategyMarkdown();
      return new Response(JSON.stringify({
        choices: [{ message: { content } }]
      }), { status: 200, headers: { "content-type": "application/json" } });
    }
    throw new Error("Unexpected mocked request.");
  };
  const server = app.listen(0, "127.0.0.1");
  try {
    await new Promise((resolve) => server.once("listening", resolve));
    const root = `http://127.0.0.1:${server.address().port}`;
    const settings = {
      jiraUrl: "https://example.atlassian.net",
      jiraEmail: "qa@example.invalid",
      jiraApiKey: "test-jira-secret",
      groqApiKey: "test-groq-secret"
    };
    const linked = await originalFetch(`${root}/api/generate/test-strategy`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ ...settings, issueInput: "https://example.atlassian.net/browse/qa-123" })
    });
    const linkedResult = await linked.json();
    assert.equal(linked.status, 200);
    assert.equal(linkedResult.issueKey, "QA-123");
    assert.equal(linkedResult.issueUrl, "https://example.atlassian.net/browse/QA-123");
    assert.equal(validateTestStrategy(linkedResult.strategy), true);
    assert.equal(groqRequests.length, 2);
    assert.equal(groqRequests[0].model, DEFAULT_GROQ_MODEL);
    assert.equal(groqRequests[0].temperature, 0);
    assert.equal(groqRequests[0].seed, 0);
    assert.equal(groqRequests[0].max_completion_tokens, 8192);
    assert.equal(groqRequests[0].reasoning_effort, "low");
    assert.equal(groqRequests[0].include_reasoning, false);
    assert.match(groqRequests[0].messages[0].content, /### R — Role/);
    assert.equal(groqRequests[0].messages[2].role, "user");
    assert.match(groqRequests[0].messages[2].content, /## Scope/);
    assert.match(groqRequests[0].messages[2].content, /A user can submit a request/);
    assert.match(groqRequests[0].messages[2].content, /\| Sub-task \| QA-123-1/);
    assert.match(groqRequests[0].messages[2].content, /\| blocks \| QA-123-2/);
    assert.match(groqRequests[1].messages[1].content, /previous response was incomplete/i);

    const mismatchedHost = await originalFetch(`${root}/api/generate/test-strategy`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ ...settings, issueInput: "https://other.atlassian.net/browse/QA-123" })
    });
    assert.equal(mismatchedHost.status, 400);
    assert.match((await mismatchedHost.json()).error, /host must match/);

    const issueId = await originalFetch(`${root}/api/generate/test-strategy`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ ...settings, issueInput: "qa-124" })
    });
    const issueIdResult = await issueId.json();
    assert.equal(issueId.status, 200);
    assert.equal(issueIdResult.issueKey, "QA-124");
    assert.equal(validateTestStrategy(issueIdResult.strategy), true);
    assert.equal(requested.filter((url) => url.includes("/rest/api/3/issue/")).length, 2);
    assert.equal(requested.filter((url) => url.endsWith("/rest/api/3/field")).length, 2);
    assert.equal(groqRequests.length, 3);
    assert.equal(JSON.stringify(linkedResult).includes("test-jira-secret"), false);
    assert.equal(JSON.stringify(linkedResult).includes("test-groq-secret"), false);
  } finally {
    globalThis.fetch = originalFetch;
    await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
  }
});

test("Test Strategy returns a clear error after its single invalid-section retry", async () => {
  const originalFetch = globalThis.fetch;
  let groqCalls = 0;
  globalThis.fetch = async () => {
    groqCalls += 1;
    return new Response(JSON.stringify({
      choices: [{ message: { content: "## Summary\n\nNo template sections." } }]
    }), { status: 200, headers: { "content-type": "application/json" } });
  };
  try {
    await assert.rejects(
      generateTestStrategy("# QA-300\n\nRequirement: submit form.", "QA-300", {
        groqApiKey: "test-groq-secret",
        groqModel: DEFAULT_GROQ_MODEL
      }),
      (error) => error.status === 502 && /after retrying/i.test(error.message)
    );
    assert.equal(groqCalls, 2);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("Test Strategy returns completed sections when a Groq limit prevents the rest", async () => {
  const originalFetch = globalThis.fetch;
  let groqCalls = 0;
  globalThis.fetch = async (_url, options = {}) => {
    groqCalls += 1;
    JSON.parse(options.body);
    if (groqCalls === 1) {
      return new Response(JSON.stringify({ choices: [{
        finish_reason: "length",
        message: { content: "## Document Control\n\n- Source: Issue fields.\n\n## 1 Introduction and Scope\n\n- Scope is documented." }
      }] }), {
        status: 200,
        headers: { "content-type": "application/json" }
      });
    }
    if (groqCalls === 2 || groqCalls === 4) {
      return new Response(JSON.stringify({
        error: { message: "Tokens per minute limit reached." }
      }), { status: 429, headers: { "content-type": "application/json" } });
    }
    return new Response(JSON.stringify({ choices: [{ message: { content:
      "## 1 Introduction and Scope\n\n- Proposed (needs confirmation).\n\n## 2 Test Approach and Levels\n\n- Proposed (needs confirmation).\n\n## 3 Test Types\n\n- Insufficient information to determine."
    } }] }), {
      status: 200,
      headers: { "content-type": "application/json" }
    });
  };
  try {
    const result = await generateTestStrategy(
      "# QA-302\n\nRequirement: submit form.",
      "QA-302",
      { groqApiKey: "test-groq-secret", groqModel: DEFAULT_GROQ_MODEL }
    );
    assert.equal(groqCalls, 4);
    assert.equal(result.strategyPartial, true);
    assert.equal(result.rateLimited, true);
    assert.equal(result.limitReached, true);
    assert.equal(result.generatedSectionCount, 4);
    assert.deepEqual(result.pendingSections, testStrategyHeadings.slice(4));
    assert.equal(validateTestStrategy(result.strategy), false);
    assert.match(result.strategy, /## 1 Introduction and Scope/);
    assert.match(result.strategy, /## 3 Test Types/);
    assert.doesNotMatch(result.strategy, /## 4 Test Automation Strategy/);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("Test Strategy preserves completed sections when a later Groq request fails", async () => {
  const originalFetch = globalThis.fetch;
  let groqCalls = 0;
  globalThis.fetch = async (_url, options = {}) => {
    groqCalls += 1;
    JSON.parse(options.body);
    if (groqCalls === 1) {
      return new Response(JSON.stringify({ choices: [{
        finish_reason: "stop",
        message: { content: "## Document Control\n\n- Source: Issue fields." }
      }] }), {
        status: 200,
        headers: { "content-type": "application/json" }
      });
    }
    return new Response(JSON.stringify({ error: { message: "Temporary provider failure." } }), {
      status: 500,
      headers: { "content-type": "application/json" }
    });
  };
  try {
    const result = await generateTestStrategy(
      "# QA-303\n\nRequirement: submit form.",
      "QA-303",
      { groqApiKey: "test-groq-secret", groqModel: DEFAULT_GROQ_MODEL }
    );
    assert.equal(groqCalls, 2);
    assert.equal(result.strategyPartial, true);
    assert.equal(result.limitReached, false);
    assert.equal(result.generatedSectionCount, 1);
    assert.deepEqual(result.pendingSections, testStrategyHeadings.slice(1));
    assert.match(result.strategy, /## Document Control/);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("Test Strategy status reports the Groq wait and generation retries after the reset", async () => {
  const originalFetch = globalThis.fetch;
  const requestId = "f2219e5e-0b95-4e78-a06e-df0f9f8a6b55";
  let releaseRateLimit;
  const rateLimitEntered = new Promise((resolve) => { releaseRateLimit = resolve; });
  let groqCalls = 0;
  globalThis.fetch = async (url) => {
    const requestUrl = String(url);
    if (requestUrl.includes("/rest/api/3/issue/")) {
      return new Response(JSON.stringify({
        key: "QA-301",
        fields: { summary: "Mock requirement", description: "Mock description" }
      }), { status: 200, headers: { "content-type": "application/json" } });
    }
    if (requestUrl.endsWith("/rest/api/3/field")) {
      return new Response("[]", { status: 200, headers: { "content-type": "application/json" } });
    }
    if (requestUrl.includes("api.groq.com")) {
      groqCalls += 1;
      if (groqCalls === 1) {
        releaseRateLimit();
        return new Response(JSON.stringify({
          error: { message: "Tokens per minute limit reached." }
        }), {
          status: 429,
          headers: { "content-type": "application/json", "retry-after": "0.5" }
        });
      }
      return new Response(JSON.stringify({
        choices: [{ message: { content: testStrategyMarkdown() } }]
      }), { status: 200, headers: { "content-type": "application/json" } });
    }
    throw new Error("Unexpected mocked request.");
  };
  const server = app.listen(0, "127.0.0.1");
  try {
    await new Promise((resolve) => server.once("listening", resolve));
    const root = `http://127.0.0.1:${server.address().port}`;
    const generation = originalFetch(`${root}/api/generate/test-strategy`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        issueInput: "QA-301",
        requestId,
        jiraUrl: "https://example.atlassian.net",
        jiraEmail: "qa@example.invalid",
        jiraApiKey: "test-jira-secret",
        groqApiKey: "test-groq-secret"
      })
    });
    await rateLimitEntered;

    let status;
    const statusDeadline = Date.now() + 1000;
    while (Date.now() < statusDeadline) {
      const response = await originalFetch(`${root}/api/generate/test-strategy/status/${requestId}`);
      status = await response.json();
      if (status.waiting) break;
      await new Promise((resolve) => setTimeout(resolve, 10));
    }
    assert.equal(status.waiting, true);
    assert.equal(status.retryNumber, 1);
    const response = await generation;
    const result = await response.json();
    assert.equal(response.status, 200);
    assert.equal(result.issueKey, "QA-301");
    assert.equal(groqCalls, 2);
  } finally {
    globalThis.fetch = originalFetch;
    await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
  }
});

test("Test Case route retrieves Jira, uses Groq, and rejects links to another Jira host", async () => {
  const originalFetch = globalThis.fetch;
  const requested = [];
  let groqRequest;
  globalThis.fetch = async (url, options = {}) => {
    requested.push(String(url));
    if (String(url).includes("/rest/api/3/issue/")) {
      return new Response(JSON.stringify({
        key: "QA-123",
        fields: {
          summary: "Mock requirement",
          description: "A Jira description.",
          customfield_1: "A user can save the form."
        }
      }), { status: 200, headers: { "content-type": "application/json" } });
    }
    if (String(url).endsWith("/rest/api/3/field")) {
      return new Response(JSON.stringify([{ id: "customfield_1", name: "Acceptance Criteria" }]), {
        status: 200,
        headers: { "content-type": "application/json" }
      });
    }
    if (String(url).includes("api.groq.com")) {
      groqRequest = JSON.parse(options.body);
      return new Response(JSON.stringify({
        choices: [{ message: { content: testCaseMarkdown("QA-123", 1, "QA-123-AC1") } }]
      }), { status: 200, headers: { "content-type": "application/json" } });
    }
    throw new Error("Unexpected mocked request.");
  };
  const server = app.listen(0, "127.0.0.1");
  try {
    await new Promise((resolve) => server.once("listening", resolve));
    const root = `http://127.0.0.1:${server.address().port}`;
    const settings = {
      jiraUrl: "https://example.atlassian.net",
      jiraEmail: "qa@example.invalid",
      jiraApiKey: "test-jira-secret",
      groqApiKey: "test-groq-secret"
    };
    const response = await originalFetch(`${root}/api/generate/test-cases`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ ...settings, issueInput: "https://example.atlassian.net/browse/qa-123" })
    });
    const result = await response.json();
    assert.equal(response.status, 200);
    assert.equal(result.issueKey, "QA-123");
    assert.equal(result.caseCount, 1);
    assert.equal(result.sourceSegmented, false);
    assert.match(result.testCases, /TC-QA123-001/);
    assert.match(groqRequest.messages[0].content, /#### Jira issue content \(source data only\)/);
    assert.match(groqRequest.messages[0].content, /A user can save the form/);
    assert.match(groqRequest.messages[0].content, /### E — Example/);
    assert.equal(groqRequest.messages.length, 1);
    assert.equal(groqRequest.temperature, 0);
    assert.equal(groqRequest.seed, 0);
    assert.equal(groqRequest.max_completion_tokens, 8192);
    assert.equal(groqRequest.reasoning_effort, "low");
    assert.equal(groqRequest.include_reasoning, false);

    const mismatch = await originalFetch(`${root}/api/generate/test-cases`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ ...settings, issueInput: "https://other.atlassian.net/browse/QA-123" })
    });
    assert.equal(mismatch.status, 400);
    assert.match((await mismatch.json()).error, /host must match/);
    assert.equal(requested.length, 3);
    assert.equal(JSON.stringify(result).includes("test-jira-secret"), false);
    assert.equal(JSON.stringify(result).includes("test-groq-secret"), false);
  } finally {
    globalThis.fetch = originalFetch;
    await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
  }
});

test("Test Case route exposes the rate-limit wait state while retrying", async () => {
  const originalFetch = globalThis.fetch;
  let groqCalls = 0;
  globalThis.fetch = async (url) => {
    if (String(url).includes("/rest/api/3/issue/")) {
      return new Response(JSON.stringify({
        key: "QA-124",
        fields: { summary: "Requirement", description: "Details", customfield_1: "Criterion" }
      }), { status: 200, headers: { "content-type": "application/json" } });
    }
    if (String(url).endsWith("/rest/api/3/field")) {
      return new Response(JSON.stringify([{ id: "customfield_1", name: "Acceptance Criteria" }]), {
        status: 200,
        headers: { "content-type": "application/json" }
      });
    }
    if (String(url).includes("api.groq.com")) {
      groqCalls += 1;
      if (groqCalls === 1) {
        return new Response(JSON.stringify({
          error: { message: "Rate limit reached on tokens per minute (TPM)." }
        }), {
          status: 429,
          headers: { "content-type": "application/json", "retry-after": "2" }
        });
      }
      return new Response(JSON.stringify({
        choices: [{ message: { content: testCaseMarkdown("QA-124", 1, "QA-124-AC1") } }]
      }), { status: 200, headers: { "content-type": "application/json" } });
    }
    throw new Error("Unexpected mocked request.");
  };
  const server = app.listen(0, "127.0.0.1");
  const requestId = "123e4567-e89b-42d3-a456-426614174000";
  try {
    await new Promise((resolve) => server.once("listening", resolve));
    const root = `http://127.0.0.1:${server.address().port}`;
    const settings = {
      jiraUrl: "https://example.atlassian.net",
      jiraEmail: "qa@example.invalid",
      jiraApiKey: "test-jira-secret",
      groqApiKey: "test-groq-secret"
    };
    const pending = originalFetch(`${root}/api/generate/test-cases`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ ...settings, issueInput: "QA-124", requestId })
    }).then(async (response) => ({ status: response.status, body: await response.json() }));
    await new Promise((resolve) => setTimeout(resolve, 30));
    const statusResponse = await originalFetch(`${root}/api/generate/test-cases/status/${requestId}`);
    const status = await statusResponse.json();
    assert.equal(statusResponse.status, 200);
    assert.equal(status.waiting, true);
    assert.equal(status.retryNumber, 1);
    const result = await pending;
    assert.equal(result.status, 200);
    assert.equal(result.body.caseCount, 1);
    assert.equal(groqCalls, 2);
  } finally {
    globalThis.fetch = originalFetch;
    await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
  }
});

test("Test Case generation retries once when the required table structure is invalid", async () => {
  const originalFetch = globalThis.fetch;
  let calls = 0;
  globalThis.fetch = async (_url, options = {}) => {
    calls += 1;
    const request = JSON.parse(options.body);
    return new Response(JSON.stringify({
      choices: [{ message: { content: calls === 1 ? "invalid response" : testCaseMarkdown("QA-234", 1, "QA-234-AC1") } }]
    }), { status: 200, headers: { "content-type": "application/json" } });
  };
  try {
    const result = await generateTestCases(
      "# QA-234\n\n## Acceptance Criteria\n\nA valid requirement.",
      "QA-234",
      { groqApiKey: "test-key", groqModel: DEFAULT_GROQ_MODEL }
    );
    assert.equal(calls, 2);
    assert.match(result.testCases, /TC-QA234-001/);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("A Groq 413 falls back to bounded test-case generation for a small issue", async () => {
  const originalFetch = globalThis.fetch;
  let calls = 0;
  globalThis.fetch = async (_url, options = {}) => {
    calls += 1;
    JSON.parse(options.body);
    if (calls === 1) return new Response("", { status: 413 });
    return new Response(JSON.stringify({
      choices: [{ message: { content: testCaseMarkdown("QA-238", 1, "QA-238-AC1") } }]
    }), { status: 200, headers: { "content-type": "application/json" } });
  };
  try {
    const result = await generateTestCases(
      "Issue key: QA-238\n\nSummary:\nSubmit a form\n\nDescription:\nA user submits the form.",
      "QA-238",
      { groqApiKey: "test-key", groqModel: DEFAULT_GROQ_MODEL }
    );
    assert.equal(calls, 2);
    assert.equal(result.sourceSegmented, true);
    assert.match(result.testCases, /TC-QA238-001/);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("Test Cases fall back to smaller segments after Groq rate limits and return successful partial output", async () => {
  const originalFetch = globalThis.fetch;
  let calls = 0;
  globalThis.fetch = async (_url, options = {}) => {
    calls += 1;
    JSON.parse(options.body);
    if (calls === 1 || calls === 3) {
      return new Response(JSON.stringify({
        error: { message: "Tokens per minute limit reached." }
      }), { status: 429, headers: { "content-type": "application/json" } });
    }
    return new Response(JSON.stringify({
      choices: [{ message: { content: testCaseMarkdown("QA-240", 1, "QA-240-AC1") } }]
    }), { status: 200, headers: { "content-type": "application/json" } });
  };
  try {
    const source = `Issue key: QA-240\n\nDescription:\n${"Check each requirement and boundary. ".repeat(80)}`;
    const result = await generateTestCases(
      source,
      "QA-240",
      { groqApiKey: "test-key", groqModel: DEFAULT_GROQ_MODEL }
    );
    assert.equal(calls, 3);
    assert.equal(result.caseCount, 1);
    assert.equal(result.sourceSegmented, true);
    assert.equal(result.sourcePartial, true);
    assert.equal(result.rateLimited, true);
    assert.equal(result.limitReached, true);
    assert.match(result.testCases, /TC-QA240-001/);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("Large Jira issues show generated cases from bounded segments up to the 25-case cap", async () => {
  const originalFetch = globalThis.fetch;
  const blocks = Array.from({ length: 40 }, (_value, index) => (
    `REQSEG-${String(index).padStart(2, "0")}\n${"Testable behavior and boundary detail. ".repeat(70)}`
  ));
  const source = blocks.join("\n\n");
  let calls = 0;
  let firstRequestSize = 0;
  let secondRequestSize = 0;
  const progress = [];
  globalThis.fetch = async (_url, options = {}) => {
    const request = JSON.parse(options.body);
    calls += 1;
    if (calls === 1) {
      firstRequestSize = options.body.length;
      return new Response("", { status: 413 });
    }
    if (calls === 2) secondRequestSize = options.body.length;
    const prompt = request.messages[0].content;
    const startIndex = Number(prompt.match(/Start TIDs at TC-QA237-(\d+)/)?.[1]);
    const maximumCases = Number(prompt.match(/Generate up to (\d+) high-level cases/)?.[1]);
    return new Response(JSON.stringify({
      choices: [{
        message: { content: manyTestCasesMarkdown("QA-237", maximumCases, "1) Submit", startIndex) }
      }]
    }), { status: 200, headers: { "content-type": "application/json" } });
  };
  try {
    const result = await generateTestCases(
      source,
      "QA-237",
      { groqApiKey: "test-key", groqModel: DEFAULT_GROQ_MODEL },
      { onProgress: (status) => progress.push(status) }
    );
    assert.equal(result.sourceSegmented, true);
    assert.equal(result.caseCount, 25);
    assert.equal(result.sourcePartial, true);
    assert.ok(result.remainingSegments > 0);
    assert.equal(calls, 6);
    assert.ok(secondRequestSize < firstRequestSize);
    assert.ok(progress.some((status) => status.totalSegments > 1));
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("Valid cases from other segments are returned when one segment fails", async () => {
  const originalFetch = globalThis.fetch;
  const source = Array.from({ length: 3 }, (_value, index) => (
    `REQ-${index + 1}\n${"A testable behavior from this requirement. ".repeat(60)}`
  )).join("\n\n");
  let calls = 0;
  globalThis.fetch = async (_url, options = {}) => {
    calls += 1;
    const request = JSON.parse(options.body);
    if (calls === 2 || calls === 3) {
      return new Response(JSON.stringify({
        choices: [{ message: { content: "Invalid response for this segment." } }]
      }), { status: 200, headers: { "content-type": "application/json" } });
    }
    const prompt = request.messages[0].content;
    const startIndex = Number(prompt.match(/Start TIDs at TC-QA239-(\d+)/)?.[1]);
    const maximumCases = Number(prompt.match(/Generate up to (\d+) high-level cases/)?.[1]);
    return new Response(JSON.stringify({
      choices: [{
        message: { content: manyTestCasesMarkdown("QA-239", maximumCases, "1) Submit", startIndex) }
      }]
    }), { status: 200, headers: { "content-type": "application/json" } });
  };
  try {
    const result = await generateTestCases(
      source,
      "QA-239",
      { groqApiKey: "test-key", groqModel: DEFAULT_GROQ_MODEL }
    );
    assert.equal(calls, 4);
    assert.equal(result.caseCount, 10);
    assert.equal(result.sourcePartial, true);
    assert.equal(result.skippedSegments, 1);
    assert.equal(result.remainingSegments, 0);
    assert.match(result.testCases, /TC-QA239-010/);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("Test Case generation retries once when Groq returns an empty response", async () => {
  const originalFetch = globalThis.fetch;
  let calls = 0;
  let retryPrompt = "";
  const completionBudgets = [];
  globalThis.fetch = async (_url, options = {}) => {
    calls += 1;
    const request = JSON.parse(options.body);
    completionBudgets.push(request.max_completion_tokens);
    retryPrompt = request.messages[0].content;
    return new Response(JSON.stringify({
      choices: [{
        finish_reason: calls === 1 ? "length" : "stop",
        message: { content: calls === 1 ? "" : testCaseMarkdown("QA-236", 1, "QA-236-AC1") }
      }]
    }), { status: 200, headers: { "content-type": "application/json" } });
  };
  try {
    const result = await generateTestCases(
      "# QA-236\n\n## Acceptance Criteria\n\nA valid requirement.",
      "QA-236",
      { groqApiKey: "test-key", groqModel: DEFAULT_GROQ_MODEL }
    );
    assert.equal(calls, 2);
    assert.deepEqual(completionBudgets, [8192, 12288]);
    assert.match(retryPrompt, /prior attempt returned no usable result/i);
    assert.match(result.testCases, /TC-QA236-001/);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("Test Case generation accepts the Coverage header with or without its value hint", async () => {
  const originalFetch = globalThis.fetch;
  let calls = 0;
  globalThis.fetch = async (_url, options = {}) => {
    calls += 1;
    JSON.parse(options.body);
    return new Response(JSON.stringify({
      choices: [{
        message: {
          content: testCaseMarkdown("QA-235", 1, "QA-235-AC1")
            .replace("Coverage (Full / Partial / None)", "Coverage")
        }
      }]
    }), { status: 200, headers: { "content-type": "application/json" } });
  };
  try {
    const result = await generateTestCases(
      "# QA-235\n\n## Acceptance Criteria\n\nA valid requirement.",
      "QA-235",
      { groqApiKey: "test-key", groqModel: DEFAULT_GROQ_MODEL }
    );
    assert.equal(calls, 1);
    assert.match(result.testCases, /TC-QA235-001/);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("Test Case generation retries rate limits using the provider's retry time", async () => {
  const originalFetch = globalThis.fetch;
  let calls = 0;
  const waits = [];
  globalThis.fetch = async (_url, options = {}) => {
    calls += 1;
    JSON.parse(options.body);
    if (calls < 4) {
      return new Response(JSON.stringify({
        error: { message: "Rate limit reached on tokens per minute (TPM)." }
      }), {
        status: 429,
        headers: { "content-type": "application/json", "retry-after": "0" }
      });
    }
    return new Response(JSON.stringify({
      choices: [{ message: { content: testCaseMarkdown("QA-777", 1, "QA-777-AC1") } }]
    }), { status: 200, headers: { "content-type": "application/json" } });
  };
  try {
    const result = await generateTestCases(
      "A short source.",
      "QA-777",
      { groqApiKey: "test-key", groqModel: DEFAULT_GROQ_MODEL },
      { onRateLimitWait: (status) => waits.push(status) }
    );
    assert.equal(calls, 4);
    assert.deepEqual(waits.map((status) => status.waiting), [true, false, true, false, true, false]);
    assert.equal(result.caseCount, 1);
    assert.match(result.testCases, /TC-QA777-001/);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("Test Case validation enforces the 25-case and five-step limits", async () => {
  const originalFetch = globalThis.fetch;
  let calls = 0;
  globalThis.fetch = async (_url, options = {}) => {
    calls += 1;
    JSON.parse(options.body);
    return new Response(JSON.stringify({
      choices: [{
        message: {
          content: calls === 1
            ? manyTestCasesMarkdown("QA-778", 26, "1) A 2) B 3) C 4) D 5) E 6) F")
            : manyTestCasesMarkdown("QA-778", 25)
        }
      }]
    }), { status: 200, headers: { "content-type": "application/json" } });
  };
  try {
    const result = await generateTestCases(
      "A short source.",
      "QA-778",
      { groqApiKey: "test-key", groqModel: DEFAULT_GROQ_MODEL }
    );
    assert.equal(calls, 2);
    assert.equal(result.caseCount, 25);
    assert.match(result.testCases, /^Total test cases: 25/);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("Jira issue key extraction accepts IDs and rejects a different configured host", () => {
  assert.equal(extractIssueKeyForJiraHost("QA-456", "https://example.atlassian.net"), "QA-456");
  assert.equal(extractIssueKeyForJiraHost("https://example.atlassian.net/browse/qa-456", "https://example.atlassian.net"), "QA-456");
  assert.throws(
    () => extractIssueKeyForJiraHost("https://other.atlassian.net/browse/QA-456", "https://example.atlassian.net"),
    /host must match/
  );
});
