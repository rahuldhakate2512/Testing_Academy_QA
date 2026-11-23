import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
export const settingsFile = path.join(here, "config", "settings.local.json");

export const DEFAULT_GROQ_MODEL = "openai/gpt-oss-120b";

const secretKeys = ["jiraApiKey", "groqApiKey"];
const allowedKeys = ["jiraUrl", "jiraEmail", "jiraApiKey", "groqApiKey"];

export function environmentSettings(env = process.env) {
  return {
    jiraUrl: env.JIRA_URL || "",
    jiraEmail: env.JIRA_EMAIL || "",
    jiraApiKey: env.JIRA_API_KEY || "",
    groqApiKey: env.GROQ_API_KEY || "",
    groqModel: env.GROQ_MODEL || DEFAULT_GROQ_MODEL
  };
}

export function isProductionEnvironment(env = process.env) {
  return env.VERCEL === "1" || env.NODE_ENV === "production";
}

export async function readSavedSettings(file = settingsFile) {
  try {
    const parsed = JSON.parse(await readFile(file, "utf8"));
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      throw new Error("Saved settings must be a JSON object.");
    }
    return parsed;
  } catch (error) {
    if (error.code === "ENOENT") return {};
    throw new Error("Saved settings could not be read. Check the local settings file.");
  }
}

export async function resolveSettings(input = {}, options = {}) {
  const runtimeEnv = options.env || process.env;
  const env = environmentSettings(runtimeEnv);
  if (options.production ?? isProductionEnvironment(runtimeEnv)) {
    env.jiraUrl = (env.jiraUrl || "").replace(/\/+$/, "");
    return env;
  }

  const saved = await readSavedSettings(options.file || settingsFile);
  const resolved = { ...env };
  for (const [key, value] of Object.entries(saved)) {
    if (secretKeys.includes(key) && typeof value === "string" && !value.trim()) continue;
    resolved[key] = value;
  }
  for (const key of allowedKeys) {
    if (typeof input[key] === "string" && input[key].trim()) {
      resolved[key] = input[key].trim();
    }
  }
  resolved.jiraUrl = (resolved.jiraUrl || "").replace(/\/+$/, "");
  resolved.groqModel = DEFAULT_GROQ_MODEL;
  return resolved;
}

export async function saveSettings(input = {}, file = settingsFile) {
  const saved = await readSavedSettings(file);
  const updated = { ...saved };
  for (const key of allowedKeys) {
    const value = input[key];
    if (typeof value !== "string") continue;
    if (secretKeys.includes(key) && !value.trim()) continue;
    updated[key] = value.trim();
  }
  await mkdir(path.dirname(file), { recursive: true });
  await writeFile(file, `${JSON.stringify(updated, null, 2)}\n`, { encoding: "utf8", mode: 0o600 });
  return resolveSettings({}, { file });
}

function masked(secret) {
  return secret ? `••••••••${secret.slice(-4)}` : "";
}

export function publicSettings(config) {
  return {
    jiraUrl: config.jiraUrl,
    jiraEmail: config.jiraEmail,
    jiraApiKeyConfigured: Boolean(config.jiraApiKey),
    jiraApiKeyMasked: masked(config.jiraApiKey),
    groqApiKeyConfigured: Boolean(config.groqApiKey),
    groqApiKeyMasked: masked(config.groqApiKey)
  };
}
