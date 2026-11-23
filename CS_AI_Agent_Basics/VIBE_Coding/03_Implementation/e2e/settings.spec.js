import { test, expect } from "@playwright/test";

const safeSettings = {
  jiraUrl: "https://example.atlassian.net",
  jiraEmail: "qa@example.invalid",
  jiraApiKeyConfigured: true,
  jiraApiKeyMasked: "••••••••1234",
  groqApiKeyConfigured: true,
  groqApiKeyMasked: "••••••••9876"
};

test("settings mask saved secrets, save typed values, and cancel unsaved edits", async ({ page }) => {
  let savedPayload;
  await page.route("**/api/settings", (route) => route.fulfill({ json: safeSettings }));
  await page.route("**/api/settings/save", async (route) => {
    savedPayload = route.request().postDataJSON();
    await route.fulfill({ json: { message: "Settings saved on this server.", settings: safeSettings } });
  });
  await page.goto("/");
  await page.getByRole("button", { name: /Settings/ }).click();

  const jiraSecret = page.getByLabel("Show or hide Jira API token").locator("..").locator("input");
  await expect(jiraSecret).toHaveAttribute("placeholder", "••••••••1234");
  await expect(jiraSecret).toHaveValue("");
  await page.getByLabel("Email", { exact: true }).fill("saved@example.invalid");
  await jiraSecret.fill("new-secret-5678");
  await page.getByRole("button", { name: /Save Settings/ }).click();
  await expect(page.getByRole("status")).toContainText("Settings saved");
  expect(savedPayload.jiraApiKey).toBe("new-secret-5678");
  await expect(jiraSecret).toHaveValue("");
  await expect(jiraSecret).toHaveAttribute("placeholder", "••••••••1234");

  await page.getByLabel("Email", { exact: true }).fill("discard@example.invalid");
  await page.getByRole("button", { name: /Cancel/ }).click();
  await expect(page.getByLabel("Email", { exact: true })).toHaveValue("qa@example.invalid");
});
