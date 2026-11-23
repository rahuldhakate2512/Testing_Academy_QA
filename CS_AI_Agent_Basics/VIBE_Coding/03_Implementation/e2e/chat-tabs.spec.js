import { test, expect } from "@playwright/test";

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

function testCaseResult(issueKey, caseCount = 1) {
  const tids = Array.from({ length: caseCount }, (_value, index) => (
    `TC-${issueKey.replace(/-/g, "")}-${String(index + 1).padStart(3, "0")}`
  ));
  const reqId = `${issueKey}-AC1`;
  return {
    issueKey,
    issueUrl: `https://example.atlassian.net/browse/${issueKey}`,
    caseCount,
    sourceSegmented: false,
    sourcePartial: false,
    skippedSegments: 0,
    remainingSegments: 0,
    testCases: `Total test cases: ${caseCount}

## Test Cases
| TID | Req ID | Category | Description | Pre-conditions | Test Data | Steps | Expected Result | Priority |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
${tids.map((tid) => `| ${tid} | ${reqId} | Functional | Verify the requirement | None | None | 1) Submit | Succeeds | P1 |`).join("\n")}

## Traceability Matrix
| Req ID | Requirement summary | Test case IDs | Coverage (Full / Partial / None) | Note |
| --- | --- | --- | --- | --- |
| ${reqId} | Requirement | ${tids.join(", ")} | Full | Covered |

## Gaps and Questions
| # | Req ID | Gap | Question for author |
| --- | --- | --- | --- |`
  };
}

function testStrategyResult(issueKey) {
  return {
    issueKey,
    issueUrl: `https://example.atlassian.net/browse/${issueKey}`,
    strategy: [
      `# Test Strategy — ${issueKey}`,
      ...testStrategyHeadings.flatMap((heading, index) => [
        `## ${heading}`,
        "",
        index === 0
          ? "| Attribute | Value |\n| --- | --- |\n| Status | Draft |"
          : "- Insufficient information to determine.",
        ""
      ])
    ].join("\n")
  };
}

async function mockSettings(page) {
  await page.route("**/api/settings", (route) => route.fulfill({
    json: {
      jiraUrl: "", jiraEmail: "", jiraApiKeyConfigured: false, jiraApiKeyMasked: "",
      groqApiKeyConfigured: false, groqApiKeyMasked: ""
    }
  }));
}

test("chat tabs retain separate inputs and results without mixing requests", async ({ page }) => {
  const requests = [];
  await mockSettings(page);
  page.on("request", (request) => {
    if (request.url().includes("/api/") && !request.url().endsWith("/api/settings")) requests.push(request.url());
  });
  await page.route("**/api/generate/test-cases", (route) => route.fulfill({ json: testCaseResult("QA-101") }));
  await page.route("**/api/generate/test-strategy", (route) => route.fulfill({ json: testStrategyResult("QA-202") }));
  await page.goto("/");

  const caseTab = page.getByRole("tab", { name: /Test Case/ });
  await caseTab.click();
  await page.getByLabel("Jira ticket link or issue ID").fill("QA-101");
  await page.getByRole("button", { name: /Generate/ }).click();
  await expect(page.getByRole("heading", { name: "Test Cases" })).toBeVisible();
  await expect(page.locator(".markdown table")).toHaveCount(3);

  await page.getByRole("tab", { name: /Test Strategy/ }).click();
  const issueInput = page.getByLabel("Jira ticket link or issue ID");
  await expect(issueInput).toHaveValue("");
  await issueInput.fill("QA-202");
  await page.getByRole("button", { name: /Generate/ }).click();
  await expect(page.getByRole("heading", { name: "Document Control" })).toBeVisible();
  await expect(page.locator(".markdown h2")).toHaveCount(testStrategyHeadings.length);

  await caseTab.click();
  await expect(page.getByLabel("Jira ticket link or issue ID")).toHaveValue("QA-101");
  await expect(page.getByRole("heading", { name: "Test Cases" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Document Control" })).toHaveCount(0);
  expect(requests).toHaveLength(2);
  expect(requests[0]).toContain("/api/generate/test-cases");
  expect(requests[1]).toContain("/api/generate/test-strategy");
});

test("Test Strategy result shows its Jira source, renders sections, and supports copy and download", async ({ page }) => {
  await mockSettings(page);
  await page.route("**/api/generate/test-strategy", (route) => route.fulfill({ json: testStrategyResult("QA-204") }));
  await page.context().grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.goto("/");
  await page.getByRole("tab", { name: /Test Strategy/ }).click();
  await page.getByLabel("Jira ticket link or issue ID").fill("https://example.atlassian.net/browse/QA-204");
  await page.getByRole("button", { name: /Generate/ }).click();

  await expect(page.getByRole("link", { name: /View in Jira/ })).toHaveAttribute("href", "https://example.atlassian.net/browse/QA-204");
  await expect(page.getByRole("heading", { name: "10 Tools, Deliverables and Approval" })).toBeVisible();
  await expect(page.locator(".markdown h2")).toHaveCount(testStrategyHeadings.length);
  await expect(page.locator(".markdown table")).toBeVisible();

  await page.getByRole("button", { name: "Copy" }).click();
  await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toContain("Test Strategy — QA-204");
  const downloadWait = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download (.md)" }).click();
  expect((await downloadWait).suggestedFilename()).toBe("TestStrategy_QA-204.md");
});

test("Test Strategy prevents duplicate submissions while its request is running", async ({ page }) => {
  let requests = 0;
  let finishResponse;
  const pendingResponse = new Promise((resolve) => { finishResponse = resolve; });
  await mockSettings(page);
  await page.route("**/api/generate/test-strategy/status/**", (route) => route.fulfill({
    json: { waiting: false, retryNumber: 0, phase: "generating" }
  }));
  await page.route("**/api/generate/test-strategy", async (route) => {
    requests += 1;
    await pendingResponse;
    await route.fulfill({ json: testStrategyResult("QA-205") });
  });
  await page.goto("/");
  await page.getByRole("tab", { name: /Test Strategy/ }).click();
  const input = page.getByLabel("Jira ticket link or issue ID");
  const generate = page.getByRole("button", { name: /Generate/ });
  await input.fill("QA-205");
  await generate.click();
  await expect(input).toHaveAttribute("id", "jira-strategy");
  await expect(input).toHaveValue("QA-205");
  await expect(page.getByRole("button", { name: /Generating/ })).toBeDisabled();
  await expect(input).toBeDisabled();
  finishResponse();
  await expect(page.getByRole("heading", { name: "Document Control" })).toBeVisible();
  expect(requests).toBe(1);
});

test("Test Strategy shows a waiting state while retrying a mocked Groq 429", async ({ page }) => {
  await mockSettings(page);
  await page.route("**/api/generate/test-strategy/status/**", (route) => route.fulfill({
    json: { waiting: true, retryAfterMs: 1000, retryNumber: 1, phase: "generating" }
  }));
  await page.route("**/api/generate/test-strategy", async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 1200));
    await route.fulfill({ json: testStrategyResult("QA-206") });
  });
  await page.goto("/");
  await page.getByRole("tab", { name: /Test Strategy/ }).click();
  await page.getByLabel("Jira ticket link or issue ID").fill("QA-206");
  await page.getByRole("button", { name: /Generate/ }).click();
  await expect(page.getByText(/Waiting for Groq rate limit reset; retrying automatically/)).toBeVisible();
  await expect(page.getByRole("heading", { name: "Document Control" })).toBeVisible();
});

test("Test Strategy displays generated sections and pending notice after a mocked limit", async ({ page }) => {
  const generatedSections = testStrategyHeadings.slice(0, 4);
  await mockSettings(page);
  await page.route("**/api/generate/test-strategy", (route) => route.fulfill({
    json: {
      ...testStrategyResult("QA-207"),
      strategy: generatedSections.map((heading) => `## ${heading}\n\n- Source-backed strategy point.`).join("\n\n"),
      strategyPartial: true,
      generatedSectionCount: generatedSections.length,
      pendingSections: testStrategyHeadings.slice(generatedSections.length),
      rateLimited: true,
      limitReached: true
    }
  }));
  await page.goto("/");
  await page.getByRole("tab", { name: /Test Strategy/ }).click();
  await page.getByLabel("Jira ticket link or issue ID").fill("QA-207");
  await page.getByRole("button", { name: /Generate/ }).click();
  await expect(page.getByRole("note")).toContainText("Due to limit reached this is pending and Generated data for some points");
  await expect(page.getByRole("note")).toContainText("Pending sections:");
  await expect(page.locator(".markdown h2")).toHaveCount(generatedSections.length);
});

test("Test Case results show their Jira source, count, copy, and download", async ({ page }) => {
  await mockSettings(page);
  await page.route("**/api/generate/test-cases", (route) => route.fulfill({ json: testCaseResult("QA-102") }));
  await page.context().grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.goto("/");
  await page.getByLabel("Jira ticket link or issue ID").fill("QA-102");
  await page.getByRole("button", { name: /Generate/ }).click();
  await expect(page.getByRole("link", { name: /View in Jira/ })).toHaveAttribute("href", "https://example.atlassian.net/browse/QA-102");
  await expect(page.locator(".result-toolbar").getByText("Total test cases: 1")).toBeVisible();
  await expect(page.locator(".markdown table")).toHaveCount(3);

  await page.getByRole("button", { name: "Copy" }).click();
  await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toContain("Total test cases: 1");
  const downloadWait = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download (.md)" }).click();
  expect((await downloadWait).suggestedFilename()).toBe("TestCases_QA-102.md");
});

test("Test Case results explain when large Jira content was processed in segments", async ({ page }) => {
  await mockSettings(page);
  await page.route("**/api/generate/test-cases", (route) => route.fulfill({
    json: { ...testCaseResult("QA-104"), sourceSegmented: true }
  }));
  await page.goto("/");
  await page.getByLabel("Jira ticket link or issue ID").fill("QA-104");
  await page.getByRole("button", { name: /Generate/ }).click();
  await expect(page.getByRole("note")).toContainText(/Large Jira content was processed in segments/);
});

test("Test Case displays successful partial output when a Jira segment fails", async ({ page }) => {
  await mockSettings(page);
  await page.route("**/api/generate/test-cases", (route) => route.fulfill({
    json: {
      ...testCaseResult("QA-105", 5),
      sourceSegmented: true,
      sourcePartial: true,
      rateLimited: true,
      limitReached: true,
      skippedSegments: 1
    }
  }));
  await page.goto("/");
  await page.getByLabel("Jira ticket link or issue ID").fill("QA-105");
  await page.getByRole("button", { name: /Generate/ }).click();
  await expect(page.locator(".result-toolbar").getByText("Total test cases: 5")).toBeVisible();
  await expect(page.locator(".markdown table")).toHaveCount(3);
  await expect(page.getByRole("note")).toContainText("Due to limit reached this is pending and Generated data for some points");
});

test("Test Case shows a waiting state while the backend retries a mocked Groq 429", async ({ page }) => {
  await mockSettings(page);
  await page.route("**/api/generate/test-cases/status/**", (route) => route.fulfill({
    json: { waiting: true, retryAfterMs: 1000, retryNumber: 1 }
  }));
  await page.route("**/api/generate/test-cases", async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 1200));
    await route.fulfill({ json: testCaseResult("QA-103") });
  });
  await page.goto("/");
  await page.getByLabel("Jira ticket link or issue ID").fill("QA-103");
  await page.getByRole("button", { name: /Generate/ }).click();
  await expect(page.getByText(/Waiting for Groq rate limit reset; retrying automatically/)).toBeVisible();
  await expect(page.locator(".result-toolbar").getByText("Total test cases: 1")).toBeVisible();
});

test("deployment access gate requires a password and sends it only in API headers", async ({ page }) => {
  const submittedPasswords = [];
  await page.route("**/api/settings", async (route) => {
    const password = route.request().headers()["x-app-access-password"] || "";
    submittedPasswords.push(password);
    if (password !== "test-access-password") {
      return route.fulfill({ status: 401, json: { error: "A valid deployment access password is required." } });
    }
    return route.fulfill({
      json: {
        jiraUrl: "", jiraEmail: "", jiraApiKeyConfigured: false, jiraApiKeyMasked: "",
        groqApiKeyConfigured: false, groqApiKeyMasked: "", settingsManaged: true
      }
    });
  });
  await page.goto("/");
  await expect(page.getByLabel("Access password")).toBeVisible();

  await page.getByLabel("Access password").fill("wrong-password");
  await page.getByRole("button", { name: "Unlock" }).click();
  await expect(page.getByRole("alert")).toBeVisible();

  await page.getByLabel("Access password").fill("test-access-password");
  await page.getByRole("button", { name: "Unlock" }).click();
  await expect(page.getByRole("tab", { name: /Test Case/ })).toBeVisible();
  expect(submittedPasswords).toEqual(["", "wrong-password", "test-access-password"]);
  expect(await page.evaluate(() => localStorage.length + sessionStorage.length)).toBe(0);
});
