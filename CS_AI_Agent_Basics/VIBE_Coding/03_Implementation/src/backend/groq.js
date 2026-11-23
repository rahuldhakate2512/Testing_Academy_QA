const MAX_RATE_LIMIT_RETRIES = 3;

function parseRetryDelay(value) {
  if (value === null || value === undefined || value === "") return null;
  const seconds = Number(value);
  if (Number.isFinite(seconds) && seconds >= 0) return seconds * 1000;
  const date = Date.parse(value);
  if (!Number.isNaN(date)) return Math.max(0, date - Date.now());
  const parts = [...value.matchAll(/(\d+(?:\.\d+)?)\s*(ms|s|m|h)/gi)];
  if (!parts.length) return null;
  return parts.reduce((total, [, amount, unit]) => {
    const multiplier = unit.toLowerCase() === "ms" ? 1
      : unit.toLowerCase() === "s" ? 1000
        : unit.toLowerCase() === "m" ? 60000 : 3600000;
    return total + Number(amount) * multiplier;
  }, 0);
}

export async function completeWithGroq(messages, config, type, options = {}) {
  const body = {
    model: config.groqModel,
    temperature: 0,
    messages
  };
  if (options.seed !== undefined) body.seed = options.seed;
  if (options.maxCompletionTokens !== undefined) body.max_completion_tokens = options.maxCompletionTokens;
  if (options.reasoningEffort !== undefined) body.reasoning_effort = options.reasoningEffort;
  if (options.includeReasoning !== undefined) body.include_reasoning = options.includeReasoning;
  const response = await fetch("https://api.groq.com/openai/v1/chat/completions", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${config.groqApiKey}`,
      "Content-Type": "application/json"
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(60000)
  });
  if (response.status === 401) {
    throw Object.assign(new Error("Groq authentication failed. Check the API key in Settings."), { status: 401 });
  }
  if (response.status === 429) {
    let providerMessage = "";
    try {
      const errorBody = await response.json();
      providerMessage = errorBody?.error?.message || "";
    } catch {
      providerMessage = "";
    }
    const category = /tokens per minute|\bTPM\b/i.test(providerMessage)
      ? "token-per-minute"
      : /requests per minute|\bRPM\b/i.test(providerMessage)
        ? "request-per-minute"
        : /tokens per day|\bTPD\b/i.test(providerMessage)
          ? "token-per-day"
          : /requests per day|\bRPD\b/i.test(providerMessage)
            ? "request-per-day"
            : "";
    const retryAfterMs = parseRetryDelay(response.headers.get("retry-after"))
      ?? parseRetryDelay(response.headers.get("x-ratelimit-reset-tokens"))
      ?? parseRetryDelay(response.headers.get("x-ratelimit-reset-requests"));
    const wait = retryAfterMs === null
      ? " Check your Groq usage limits before retrying."
      : ` Retry in ${Math.ceil(retryAfterMs / 1000)} seconds.`;
    const limit = category ? ` ${category} rate limit reached.` : " rate limit reached.";
    throw Object.assign(new Error(`Groq${limit}${wait}`), { status: 429, retryAfterMs });
  }
  if (response.status === 413) {
    const message = type === "test-case"
      ? "Groq rejected the Test Case request as too large. Jira content is processed in segments; check the configured Groq model's request limits and try again."
      : type === "test-strategy"
        ? "Groq rejected the Test Strategy request as too large. Reduce the Jira source content and try again."
      : "The request is too large for Groq to process. Reduce the source content and try again.";
    throw Object.assign(new Error(message), { status: 413 });
  }
  if (!response.ok) {
    const documentType = type === "plan" ? "the plan"
      : type === "test-strategy" ? "the Test Strategy"
        : "test cases";
    throw Object.assign(new Error(`Groq could not generate ${documentType} (HTTP ${response.status}).`), { status: 502 });
  }
  const data = await response.json();
  const choice = data.choices?.[0];
  options.onFinishReason?.(choice?.finish_reason);
  const content = typeof choice?.message?.content === "string" ? choice.message.content.trim() : "";
  if (!content) {
    const documentType = type === "plan" ? "test plan"
      : type === "test-strategy" ? "Test Strategy response"
        : "test-case response";
    const finishReason = choice?.finish_reason === "length"
      ? " Groq exhausted the completion token budget before returning content."
      : "";
    throw Object.assign(new Error(`Groq returned an empty ${documentType}.${finishReason}`), {
      status: 502,
      code: "empty_completion",
      finishReason: choice?.finish_reason || null
    });
  }
  return content;
}

function sleep(milliseconds) {
  return new Promise((resolve) => setTimeout(resolve, milliseconds));
}

export async function completeWithRateLimitRetry(
  messages,
  config,
  type,
  options = {},
  onRateLimitWait,
  maxRetries = MAX_RATE_LIMIT_RETRIES
) {
  for (let retry = 0; ; retry += 1) {
    try {
      return await completeWithGroq(messages, config, type, options);
    } catch (error) {
      if (error.status !== 429 || retry >= maxRetries || !Number.isFinite(error.retryAfterMs)) {
        throw error;
      }
      onRateLimitWait?.({ waiting: true, retryAfterMs: error.retryAfterMs, retryNumber: retry + 1 });
      await sleep(error.retryAfterMs);
      onRateLimitWait?.({ waiting: false, retryAfterMs: 0, retryNumber: retry + 1 });
    }
  }
}
