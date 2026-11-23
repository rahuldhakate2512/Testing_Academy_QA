export const MISSING = "Insufficient information to determine.";

export function extractIssueKey(value) {
  const input = typeof value === "string" ? value.trim() : "";
  const match = input.match(/(?:\/browse\/|^)([A-Z][A-Z0-9]*-\d+)(?:[/?#]|$)/i);
  if (!match) {
    throw Object.assign(new Error("Enter a Jira issue key or a Jira link containing one."), { status: 400 });
  }
  return match[1].toUpperCase();
}

function escapeCell(value) {
  return value.replace(/\|/g, "\\|").replace(/\r?\n/g, "<br>");
}

function inline(nodes = []) {
  return nodes.map((node) => {
    if (node.type === "text") {
      let value = node.text || "";
      for (const mark of node.marks || []) {
        if (mark.type === "strong") value = `**${value}**`;
        else if (mark.type === "em") value = `*${value}*`;
        else if (mark.type === "strike") value = `~~${value}~~`;
        else if (mark.type === "code") value = `\`${value}\``;
        else if (mark.type === "underline") value = `<u>${value}</u>`;
        else if (mark.type === "link") value = `[${value}](${mark.attrs?.href || ""})`;
      }
      return value;
    }
    if (node.type === "hardBreak") return "  \n";
    if (node.type === "mention") return `@${node.attrs?.text || node.attrs?.id || ""}`;
    if (node.type === "inlineCard") return node.attrs?.url || "";
    if (node.type === "media") return node.attrs?.alt || node.attrs?.url || "";
    if (node.content?.length) return renderNode(node).trim();
    return node.attrs?.text || node.attrs?.alt || node.attrs?.url || "";
  }).join("");
}

function listItem(node, prefix, indent) {
  const content = node.content || [];
  let first = "";
  const rest = [];
  for (const child of content) {
    if (!first && ["paragraph", "heading"].includes(child.type)) {
      first = inline(child.content || []);
    } else {
      const rendered = renderNode(child, indent + 1).trim();
      if (rendered) rest.push(rendered);
    }
  }
  const pad = "  ".repeat(indent);
  return `${pad}${prefix}${first}${rest.length ? `\n${rest.map((line) => `${pad}  ${line}`).join("\n")}` : ""}`;
}

function renderTable(node) {
  const rows = (node.content || []).map((row) =>
    (row.content || []).map((cell) => escapeCell(inline(cell.content || []).trim()))
  );
  if (!rows.length) return "";
  const width = Math.max(...rows.map((row) => row.length));
  const first = node.content?.[0]?.content || [];
  const header = first.some((cell) => cell.type === "tableHeader")
    ? rows.shift()
    : Array.from({ length: width }, (_, index) => `Column ${index + 1}`);
  const formatRow = (row) => `| ${Array.from({ length: width }, (_, index) => row[index] || "").join(" | ")} |`;
  return `${formatRow(header)}\n| ${Array(width).fill("---").join(" | ")} |\n${rows.map(formatRow).join("\n")}`;
}

function renderNode(node, depth = 0) {
  const children = node.content || [];
  if (["doc", "blockquote"].includes(node.type)) {
    const body = children.map((child) => renderNode(child, depth)).join("").trim();
    return node.type === "blockquote" ? `${body.split("\n").map((line) => `> ${line}`).join("\n")}\n\n` : `${body}\n`;
  }
  if (node.type === "paragraph") return `${inline(children)}\n\n`;
  if (node.type === "heading") {
    const level = Math.min(6, Math.max(1, node.attrs?.level || 1));
    return `${"#".repeat(level)} ${inline(children)}\n\n`;
  }
  if (node.type === "bulletList") {
    return `${children.map((item) => listItem(item, "- ", depth)).join("\n")}\n\n`;
  }
  if (node.type === "orderedList") {
    const start = Number(node.attrs?.order) || 1;
    return `${children.map((item, index) => listItem(item, `${start + index}. `, depth)).join("\n")}\n\n`;
  }
  if (node.type === "listItem") return children.map((child) => renderNode(child, depth + 1)).join("");
  if (node.type === "table") return `${renderTable(node)}\n\n`;
  if (node.type === "codeBlock") {
    const language = node.attrs?.language || "";
    return `\`\`\`${language}\n${inline(children)}\n\`\`\`\n\n`;
  }
  if (node.type === "rule") return "---\n\n";
  if (node.type === "mediaSingle" || node.type === "mediaGroup") {
    return children.map((child) => renderNode(child, depth)).join("");
  }
  return children.length ? children.map((child) => renderNode(child, depth)).join("") : inline([node]);
}

export function adfToMarkdown(value) {
  if (!value) return "";
  if (typeof value === "string") return value.trim();
  return renderNode(value).replace(/\n{3,}/g, "\n\n").trim();
}

export function getAcceptanceCriteria(fields, fieldNames = {}) {
  for (const [id, value] of Object.entries(fields)) {
    const name = fieldNames[id] || id;
    if (/acceptance\s*criteria/i.test(name) && value) return adfToMarkdown(value);
  }
  return "";
}

export function issueSource(issue, fieldNames = {}) {
  const fields = issue.fields || {};
  const description = adfToMarkdown(fields.description) || MISSING;
  const criteria = getAcceptanceCriteria(fields, fieldNames) || MISSING;
  return [
    `# ${issue.key}: ${adfToMarkdown(fields.summary) || MISSING}`,
    "",
    `- **Issue:** ${issue.key}`,
    `- **Type:** ${fields.issuetype?.name || MISSING}`,
    `- **Status:** ${fields.status?.name || MISSING}`,
    `- **Priority:** ${fields.priority?.name || MISSING}`,
    "",
    "## Description",
    "",
    description,
    "",
    "## Acceptance Criteria",
    "",
    criteria
  ].join("\n");
}

export async function fetchIssue(issueInput, config) {
  const key = extractIssueKey(issueInput);
  if (!config.jiraEmail || !config.jiraApiKey || !config.jiraUrl) {
    throw Object.assign(new Error("Jira is not configured. Add the Jira URL, email, and API token in Settings."), { status: 503 });
  }
  let base;
  try {
    const parsed = new URL(config.jiraUrl);
    if (parsed.protocol !== "https:" || !parsed.hostname.endsWith(".atlassian.net")) throw new Error();
    base = parsed.origin;
  } catch {
    throw Object.assign(new Error("Use a valid HTTPS Jira Cloud URL ending in atlassian.net."), { status: 400 });
  }
  const auth = Buffer.from(`${config.jiraEmail}:${config.jiraApiKey}`).toString("base64");
  const headers = { Authorization: `Basic ${auth}`, Accept: "application/json" };
  const response = await fetch(`${base}/rest/api/3/issue/${encodeURIComponent(key)}?fields=*all`, {
    headers,
    signal: AbortSignal.timeout(20000)
  });
  if (response.status === 401) throw Object.assign(new Error("Jira authentication failed. Check the email and API token."), { status: 401 });
  if (response.status === 403) throw Object.assign(new Error("Your Jira account does not have permission to view this issue."), { status: 403 });
  if (response.status === 404) throw Object.assign(new Error("Jira issue not found or not visible to this account."), { status: 404 });
  if (!response.ok) throw Object.assign(new Error(`Jira could not retrieve the issue (HTTP ${response.status}).`), { status: 502 });
  const issue = await response.json();

  const fieldResponse = await fetch(`${base}/rest/api/3/field`, {
    headers,
    signal: AbortSignal.timeout(10000)
  });
  if (!fieldResponse.ok) {
    throw Object.assign(new Error(`Jira returned the issue but could not list field names (HTTP ${fieldResponse.status}).`), { status: 502 });
  }
  const fields = await fieldResponse.json();
  const fieldNames = Object.fromEntries(fields.map((field) => [field.id, field.name]));
  return {
    issue,
    source: issueSource(issue, fieldNames),
    acceptanceCriteria: getAcceptanceCriteria(issue.fields || {}, fieldNames),
    url: `${base}/browse/${key}`
  };
}
