import React, { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import "./styles.css";

const tabs = [
  { id: "case", label: "Test Case", icon: "✓" },
  { id: "strategy", label: "Test Strategy", icon: "♧" },
  { id: "plan", label: "Test Plan", icon: "▤" }
];
const partialLimitMessage = "Due to limit reached this is pending and Generated data for some points";
let deploymentPassword = "";

async function request(path, options = {}) {
  const headers = new Headers(options.headers || {});
  if (deploymentPassword) headers.set("x-app-access-password", deploymentPassword);
  const response = await fetch(path, { ...options, headers });
  const body = await response.text();
  let data;
  try {
    data = body ? JSON.parse(body) : {};
  } catch {
    throw new Error(`The server returned an invalid response (HTTP ${response.status}).`);
  }
  if (!response.ok) {
    const error = new Error(data.error || data.message || `Request failed (HTTP ${response.status}).`);
    error.status = response.status;
    throw error;
  }
  return data;
}

function App() {
  const [page, setPage] = useState("chat");
  const [tab, setTab] = useState("case");
  const [inputs, setInputs] = useState({ case: "", strategy: "", plan: "" });
  const [results, setResults] = useState({});
  const [errors, setErrors] = useState({});
  const [loading, setLoading] = useState({});
  const [rateLimitWait, setRateLimitWait] = useState({});
  const [notice, setNotice] = useState("");
  const [accessRequired, setAccessRequired] = useState(false);
  const [accessInput, setAccessInput] = useState("");
  const [accessError, setAccessError] = useState("");
  const [settings, setSettings] = useState(null);
  const [form, setForm] = useState({
    jiraUrl: "", jiraEmail: "", jiraApiKey: "", groqApiKey: ""
  });
  const [show, setShow] = useState({ jira: false, groq: false });
  const [busy, setBusy] = useState("");

  async function loadSettings() {
    const data = await request("/api/settings");
    setSettings(data);
    setForm({
      jiraUrl: data.jiraUrl || "",
      jiraEmail: data.jiraEmail || "",
      jiraApiKey: "",
      groqApiKey: ""
    });
  }

  useEffect(() => {
    loadSettings().catch((error) => {
      if (error.status === 401) setAccessRequired(true);
      else setNotice(error.message);
    });
  }, []);

  async function unlock(event) {
    event.preventDefault();
    deploymentPassword = accessInput;
    setAccessError("");
    try {
      await loadSettings();
      setAccessRequired(false);
      setAccessInput("");
    } catch (error) {
      deploymentPassword = "";
      setAccessError(error.message);
    }
  }

  function updateForm(key, value) {
    setForm((current) => ({ ...current, [key]: value }));
  }

  async function generate(event) {
    event.preventDefault();
    const selected = tab;
    if (loading[selected]) return;
    setErrors((current) => ({ ...current, [selected]: "" }));
    setResults((current) => ({ ...current, [selected]: null }));
    if (selected === "case") {
      if (!inputs.case.trim()) {
        setErrors((current) => ({ ...current, case: "Enter a Jira issue key or link." }));
        return;
      }
      setLoading((current) => ({ ...current, case: true }));
      const requestId = crypto.randomUUID();
      let generationComplete = false;
      const generation = request("/api/generate/test-cases", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ issueInput: inputs.case, requestId })
      });
      generation.then(
        () => { generationComplete = true; },
        () => { generationComplete = true; }
      );
      const pollRateLimitStatus = async () => {
        while (!generationComplete) {
          await new Promise((resolve) => setTimeout(resolve, 400));
          if (generationComplete) break;
          try {
            const status = await request(`/api/generate/test-cases/status/${requestId}`, {
              signal: AbortSignal.timeout(3000)
            });
            setRateLimitWait((current) => ({
              ...current,
              case: status.waiting
                ? `Waiting for Groq rate limit reset; retrying automatically (${status.retryNumber} of 3).`
                : status.phase === "generating" && status.totalSegments
                  ? `Generating test cases from Jira segment ${status.segment} of ${status.totalSegments}...`
                  : status.phase === "generating"
                    ? "Generating test cases from the Jira requirements..."
                    : ""
            }));
          } catch (error) {
            setRateLimitWait((current) => ({
              ...current,
              case: `Generation continues; progress status unavailable: ${error.message}`
            }));
            return;
          }
        }
      };
      const statusPolling = pollRateLimitStatus();
      try {
        const data = await generation;
        setResults((current) => ({ ...current, case: data }));
      } catch (error) {
        setErrors((current) => ({ ...current, case: error.message }));
      } finally {
        generationComplete = true;
        await statusPolling;
        setRateLimitWait((current) => ({ ...current, case: "" }));
        setLoading((current) => ({ ...current, case: false }));
      }
      return;
    }
    if (selected === "strategy") {
      if (!inputs.strategy.trim()) {
        setErrors((current) => ({ ...current, strategy: "Enter a Jira issue key or link." }));
        return;
      }
      setLoading((current) => ({ ...current, strategy: true }));
      const requestId = crypto.randomUUID();
      let generationComplete = false;
      const generation = request("/api/generate/test-strategy", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ issueInput: inputs.strategy, requestId })
      });
      generation.then(
        () => { generationComplete = true; },
        () => { generationComplete = true; }
      );
      const pollStrategyStatus = async () => {
        while (!generationComplete) {
          await new Promise((resolve) => setTimeout(resolve, 400));
          if (generationComplete) break;
          try {
            const status = await request(`/api/generate/test-strategy/status/${requestId}`, {
              signal: AbortSignal.timeout(3000)
            });
            setRateLimitWait((current) => ({
              ...current,
              strategy: status.waiting
                ? `Waiting for Groq rate limit reset; retrying automatically (${status.retryNumber} of 3).`
                : status.phase === "generating"
                  ? "Generating the Test Strategy from Jira requirements..."
                  : status.phase === "retrieving"
                    ? "Retrieving Jira issue and preparing a Test Strategy..."
                    : ""
            }));
          } catch (error) {
            setRateLimitWait((current) => ({
              ...current,
              strategy: `Generation continues; progress status unavailable: ${error.message}`
            }));
            return;
          }
        }
      };
      const statusPolling = pollStrategyStatus();
      try {
        const data = await generation;
        setResults((current) => ({ ...current, strategy: data }));
      } catch (error) {
        setErrors((current) => ({ ...current, strategy: error.message }));
      } finally {
        generationComplete = true;
        await statusPolling;
        setRateLimitWait((current) => ({ ...current, strategy: "" }));
        setLoading((current) => ({ ...current, strategy: false }));
      }
      return;
    }
    if (!inputs.plan.trim()) {
      setErrors((current) => ({ ...current, plan: "Enter a Jira issue key or link." }));
      return;
    }
    setLoading((current) => ({ ...current, plan: true }));
    try {
      const data = await request("/api/generate/test-plan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ issueInput: inputs.plan })
      });
      setResults((current) => ({ ...current, plan: data }));
    } catch (error) {
      setErrors((current) => ({ ...current, plan: error.message }));
    } finally {
      setLoading((current) => ({ ...current, plan: false }));
    }
  }

  async function save() {
    setBusy("save");
    setNotice("");
    try {
      const data = await request("/api/settings/save", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form)
      });
      setNotice(data.message);
      await loadSettings();
    } catch (error) {
      setNotice(error.message);
    } finally {
      setBusy("");
    }
  }

  async function cancel() {
    setNotice("");
    try {
      await loadSettings();
      setNotice("Unsaved changes discarded.");
    } catch (error) {
      setNotice(error.message);
    }
  }

  async function testConnection(kind) {
    setBusy(kind);
    setNotice("");
    try {
      const data = await request(`/api/settings/test-${kind}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form)
      });
      setNotice(data.message);
    } catch (error) {
      setNotice(error.message);
    } finally {
      setBusy("");
    }
  }

  async function copyPlan() {
    try {
      await navigator.clipboard.writeText(results.plan.plan);
      setNotice("Markdown copied.");
    } catch {
      setNotice("Copy was blocked by the browser. Select and copy the plan text instead.");
    }
  }

  async function copyCases() {
    try {
      await navigator.clipboard.writeText(results.case.testCases);
      setNotice("Markdown copied.");
    } catch {
      setNotice("Copy was blocked by the browser. Select and copy the test cases instead.");
    }
  }

  async function copyStrategy() {
    try {
      await navigator.clipboard.writeText(results.strategy.strategy);
      setNotice("Markdown copied.");
    } catch {
      setNotice("Copy was blocked by the browser. Select and copy the strategy text instead.");
    }
  }

  function downloadPlan() {
    const file = new Blob([results.plan.plan], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(file);
    const link = document.createElement("a");
    link.href = url;
    link.download = `TestPlan_${results.plan.issueKey}.md`;
    link.click();
    URL.revokeObjectURL(url);
  }

  function downloadCases() {
    const file = new Blob([results.case.testCases], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(file);
    const link = document.createElement("a");
    link.href = url;
    link.download = `TestCases_${results.case.issueKey}.md`;
    link.click();
    URL.revokeObjectURL(url);
  }

  function downloadStrategy() {
    const file = new Blob([results.strategy.strategy], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(file);
    const link = document.createElement("a");
    link.href = url;
    link.download = `TestStrategy_${results.strategy.issueKey}.md`;
    link.click();
    URL.revokeObjectURL(url);
  }

  if (accessRequired) {
    return (
      <main className="app-shell access-shell">
        <form className="access-panel" onSubmit={unlock}>
          <div className="brand-mark">R</div>
          <h1>Private deployment</h1>
          <p>Enter the shared access password to use Rahul Automation Hub.</p>
          <label htmlFor="deployment-password">Access password</label>
          <input
            id="deployment-password"
            type="password"
            autoComplete="current-password"
            value={accessInput}
            onChange={(event) => setAccessInput(event.target.value)}
            required
          />
          {accessError && <div className="state error-state" role="alert">{accessError}</div>}
          <button className="primary" type="submit">Unlock</button>
        </form>
      </main>
    );
  }

  const currentResult = results[tab];
  const currentError = errors[tab];
  const jiraConfigured = Boolean(settings?.jiraUrl && settings?.jiraEmail && settings?.jiraApiKeyConfigured);
  const llmConfigured = Boolean(settings?.groqApiKeyConfigured);

  return (
    <main className="app-shell">
      <header className="topbar">
        <div className="brand-mark">R</div>
        <span className="brand-name">Rahul Automation Hub</span>
        <nav className="main-nav" aria-label="Main navigation">
          <button className={page === "chat" ? "selected" : ""} onClick={() => setPage("chat")}><span>●</span> Chat</button>
          <button className={page === "settings" ? "selected" : ""} onClick={() => setPage("settings")}><span>⚙</span> Settings</button>
        </nav>
        <span className="nav-spacer" />
      </header>

      {page === "chat" ? (
        <section className="chat-layout">
          <div className="chat-card">
            <div className="welcome">
              <div className="bot-illustration" aria-hidden="true">
                <div className="orbit orbit-one" /><div className="orbit orbit-two" />
                <div className="robot">
                  <div className="antenna" />
                  <div className="robot-face"><i /><i /><b /></div>
                  <div className="robot-ear left" /><div className="robot-ear right" />
                </div>
                <div className="spark spark-one">✦</div><div className="spark spark-two">✦</div>
                <div className="tiny-card">✓</div>
              </div>
              <h1>Welcome to <strong>Rahul Automation Hub!</strong></h1>
              <p>Generate test cases, test strategy, and test plans from Jira requirements.</p>
              <div className="short-rule" />
            </div>

            <div className="tabs" role="tablist" aria-label="Document type">
              {tabs.map((item) => (
                <button
                  key={item.id}
                  role="tab"
                  aria-selected={tab === item.id}
                  className={tab === item.id ? "active" : ""}
                  onClick={() => setTab(item.id)}
                >
                  <span className="tab-icon">{item.icon}</span>{item.label}
                </button>
              ))}
            </div>

            <form className="ticket-form" onSubmit={generate}>
              <label className="sr-only" htmlFor={`jira-${tab}`}>Jira ticket link or issue ID</label>
              <span className="link-icon" aria-hidden="true">↗</span>
              <input
                id={`jira-${tab}`}
                value={inputs[tab]}
                onChange={(event) => setInputs((current) => ({ ...current, [tab]: event.target.value }))}
                placeholder="Enter your Jira ticket link or ID (e.g. https://jira.com/browse/PROJ-123)"
                disabled={Boolean(loading[tab])}
              />
              <button className="primary generate-button" type="submit" disabled={Boolean(loading[tab])}>
                <span>ϟ</span>{loading[tab] ? "Generating..." : "Generate"}
              </button>
            </form>

            {loading[tab] && <div className="state loading-state">{rateLimitWait[tab] || "Retrieving Jira issue and preparing a draft..."}</div>}
            {currentError && <div className="state error-state" role="alert">{currentError}</div>}
            {currentResult && tab === "plan" && (
              <article className="plan-result">
                <div className="result-toolbar">
                  <div><strong>{currentResult.issueKey}</strong><a href={currentResult.issueUrl} target="_blank" rel="noreferrer">View in Jira ↗</a></div>
                  <div className="result-actions">
                    <button onClick={copyPlan}>Copy</button>
                    <button onClick={downloadPlan}>Download (.md)</button>
                  </div>
                </div>
                <div className="markdown"><ReactMarkdown remarkPlugins={[remarkGfm]}>{currentResult.plan}</ReactMarkdown></div>
              </article>
            )}
            {currentResult && tab === "case" && (
              <article className="plan-result">
                <div className="result-toolbar">
                  <div><strong>{currentResult.issueKey}</strong><span>Total test cases: {currentResult.caseCount}</span><a href={currentResult.issueUrl} target="_blank" rel="noreferrer">View in Jira ↗</a></div>
                  <div className="result-actions">
                    <button onClick={copyCases}>Copy</button>
                    <button onClick={downloadCases}>Download (.md)</button>
                  </div>
                </div>
                {currentResult.sourceSegmented && (
                  <p className="source-summary-note" role="note">
                    {currentResult.sourcePartial
                      ? currentResult.caseCount === 25 && currentResult.remainingSegments > 0
                        ? `Reached the 25-case cap. ${currentResult.remainingSegments} Jira segments remain; review the original issue for uncovered requirements.`
                        : currentResult.limitReached
                          ? partialLimitMessage
                          : `Showing ${currentResult.caseCount} cases from successful Jira segments. ${currentResult.skippedSegments} segment(s) could not be generated${currentResult.remainingSegments ? `; ${currentResult.remainingSegments} remain` : ""}. Review traceability.`
                      : "Large Jira content was processed in segments. Verify traceability against the original issue."}
                  </p>
                )}
                <div className="markdown"><ReactMarkdown remarkPlugins={[remarkGfm]}>{currentResult.testCases}</ReactMarkdown></div>
              </article>
            )}
            {currentResult && tab === "strategy" && (
              <article className="plan-result">
                <div className="result-toolbar">
                  <div><strong>{currentResult.issueKey}</strong><a href={currentResult.issueUrl} target="_blank" rel="noreferrer">View in Jira ↗</a></div>
                  <div className="result-actions">
                    <button onClick={copyStrategy}>Copy</button>
                    <button onClick={downloadStrategy}>Download (.md)</button>
                  </div>
                </div>
                {currentResult.strategyPartial && (
                  <p className="source-summary-note" role="note">
                    {currentResult.limitReached ? partialLimitMessage : "Some Test Strategy sections could not be generated."}
                    {currentResult.pendingSections?.length
                      ? ` Pending sections: ${currentResult.pendingSections.join("; ")}.`
                      : ""}
                  </p>
                )}
                <div className="markdown"><ReactMarkdown remarkPlugins={[remarkGfm]}>{currentResult.strategy}</ReactMarkdown></div>
              </article>
            )}
          </div>
          <aside className="side-note">
            <div className="note-icon">✦</div>
            <h2>AI-powered QA</h2>
            <p>Turn Jira requirements into structured, review-ready QA documents.</p>
            <div className="note-check"><span>✓</span> Traceable to your Jira issue</div>
            <div className="note-check"><span>✓</span> Draft for human review</div>
          </aside>
        </section>
      ) : (
        <section className="settings-view">
          <div className="settings-heading">
            <div className="settings-gear">⚙</div>
            <h1>Settings</h1>
            <p>Manage your Jira and AI model connections</p>
            <div className="short-rule" />
          </div>
          <div className="settings-panel">
            <div className="panel-title"><span className="jira-glyph">◆</span><div><h2>JIRA Connection</h2><p>Connect your Jira workspace to fetch PRD/BRD details</p></div></div>
            <div className="field-grid jira-fields">
              <label>Jira URL<input value={form.jiraUrl} onChange={(e) => updateForm("jiraUrl", e.target.value)} placeholder="https://your-company.atlassian.net" /></label>
              <label>Email<input type="email" value={form.jiraEmail} onChange={(e) => updateForm("jiraEmail", e.target.value)} placeholder="you@company.com" /></label>
              <label>API Token<div className="secret-field"><input type={show.jira ? "text" : "password"} value={form.jiraApiKey} onChange={(e) => updateForm("jiraApiKey", e.target.value)} placeholder={settings?.jiraApiKeyMasked || "Enter Jira API token"} /><button type="button" aria-label="Show or hide Jira API token" onClick={() => setShow((s) => ({ ...s, jira: !s.jira }))}>◉</button></div></label>
            </div>
            <div className="panel-actions"><button className="primary" onClick={() => testConnection("jira")} disabled={Boolean(busy)}>✓ &nbsp; Test Connection</button><span className="saved-badge">{jiraConfigured ? "● Configured" : "○ Not configured"}</span></div>
          </div>

          <div className="settings-panel llm-panel">
            <div className="panel-title"><span className="chip-glyph">▣</span><div><h2>Groq Configuration</h2><p>Groq is used automatically for test case and test plan generation; model settings are managed by the app</p>{settings?.settingsManaged && <p>Settings are managed through environment variables on this deployment. Ollama is not available on this deployment.</p>}</div></div>
            <div className="field-grid groq-fields">
              <label>Groq API Key<div className="secret-field"><input type={show.groq ? "text" : "password"} value={form.groqApiKey} onChange={(e) => updateForm("groqApiKey", e.target.value)} placeholder={settings?.groqApiKeyMasked || "Enter Groq API key"} /><button type="button" aria-label="Show or hide Groq API key" onClick={() => setShow((s) => ({ ...s, groq: !s.groq }))}>◉</button></div></label>
              <a className="api-link" href="https://console.groq.com/keys" target="_blank" rel="noreferrer">↗ Get API Key</a>
            </div>
            <div className="panel-actions">
              <button className="primary" onClick={() => testConnection("groq")} disabled={Boolean(busy)}>✓ &nbsp; Test Groq Connection</button>
              <span className={`saved-badge ${llmConfigured ? "configured" : ""}`}>{llmConfigured ? "● Configured" : "○ Not configured"}</span>
            </div>
          </div>
          <div className="settings-footer">
            {notice && <span className="notice" role="status">{notice}</span>}
            <div className="settings-buttons"><button className="primary save-button" onClick={save} disabled={Boolean(busy)}>{busy === "save" ? "Saving..." : "▣  Save Settings"}</button><button className="cancel-button" onClick={cancel} disabled={Boolean(busy)}>× &nbsp; Cancel</button></div>
            <p className="privacy-note">{settings?.settingsManaged ? "Secrets stay in deployment environment variables; this page receives masked values only." : "Secrets stay on this server. Saved settings are stored locally and are git-ignored."}</p>
          </div>
        </section>
      )}
      {page === "chat" && notice && <div className="toast" role="status">{notice}</div>}
      <footer>Rahul Automation Hub <span>•</span> AI-assisted QA planning</footer>
    </main>
  );
}

createRoot(document.getElementById("root")).render(<App />);
