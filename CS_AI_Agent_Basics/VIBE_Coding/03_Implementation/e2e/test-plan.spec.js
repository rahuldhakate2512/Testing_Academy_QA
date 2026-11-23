import { test, expect } from "@playwright/test";

const settings = {
  jiraUrl: "https://example.atlassian.net",
  jiraEmail: "qa@example.invalid",
  jiraApiKeyConfigured: true,
  jiraApiKeyMasked: "••••••••1234",
  groqApiKeyConfigured: true,
  groqApiKeyMasked: "••••••••9876"
};

test.beforeEach(async ({ page }) => {
  await page.route("**/api/settings", (route) => route.fulfill({ json: settings }));
});

test("test plan renders as Markdown and supports copy and download", async ({ page }) => {
  await page.route("**/api/generate/test-plan", (route) => route.fulfill({
    json: {
      issueKey: "QA-321",
      issueUrl: "https://example.atlassian.net/browse/QA-321",
      plan: "# Test Plan — QA-321\n\n## 1. Introduction\n\nA draft plan.\n\n| Priority | Scenario |\n| --- | --- |\n| P0 | Proposed check |"
    }
  }));
  await page.context().grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.goto("/");
  await page.getByRole("tab", { name: /Test Plan/ }).click();
  await page.getByLabel("Jira ticket link or issue ID").fill("https://example.atlassian.net/browse/QA-321");
  await page.getByRole("button", { name: /Generate/ }).click();
  await expect(page.getByRole("heading", { name: "Test Plan — QA-321" })).toBeVisible();
  await expect(page.locator(".markdown table")).toBeVisible();

  await page.getByRole("button", { name: "Copy" }).click();
  await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toContain("Test Plan — QA-321");

  const downloadWait = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download (.md)" }).click();
  const download = await downloadWait;
  expect(download.suggestedFilename()).toBe("TestPlan_QA-321.md");
});

test("Jira authentication errors stay readable and keep the typed input", async ({ page }) => {
  await page.route("**/api/generate/test-plan", (route) => route.fulfill({
    status: 401,
    json: { error: "Jira authentication failed. Check the email and API token." }
  }));
  await page.goto("/");
  await page.getByRole("tab", { name: /Test Plan/ }).click();
  const issueInput = page.getByLabel("Jira ticket link or issue ID");
  await issueInput.fill("QA-401");
  await page.getByRole("button", { name: /Generate/ }).click();
  await expect(page.getByRole("alert")).toContainText("Jira authentication failed");
  await expect(issueInput).toHaveValue("QA-401");
});
