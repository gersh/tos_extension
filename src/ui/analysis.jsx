import { useState } from "react";
import {
  analysisPrompt,
  chatLink,
  localModels,
  summarizeLocal,
} from "../analysis.js";
import { installed } from "./client.js";

export function ChatLinks({ prompt, action, label, tell }) {
  const [show, setShow] = useState(false),
    [error, setError] = useState("");
  const chats = ["ChatGPT", "Claude"].map((name) => ({
    name,
    ...chatLink(name, prompt),
  }));
  async function copy() {
    try {
      await navigator.clipboard.writeText(prompt);
      setError("");
      tell("Prompt copied.");
    } catch {
      setShow(true);
      setError("Select the prompt below and copy it.");
    }
  }
  return (
    <>
      <p>
        {chats.every((c) => c.prefilled)
          ? "Opening a chat shares this prompt. If the chat opens empty, paste the copied prompt."
          : "This prompt is long. Choose a chat, then paste the copied prompt there."}
      </p>
      <div className="buttons">
        {chats.map((chat) => (
          <a
            key={chat.name}
            className="primary"
            href={chat.href}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => {
              void copy();
            }}
          >
            {action} {chat.name}
          </a>
        ))}
        <button type="button" className="text-action" onClick={copy}>
          Copy prompt
        </button>
        <button
          type="button"
          className="text-action"
          aria-expanded={show}
          onClick={() => setShow(!show)}
        >
          {show ? "Hide prompt" : "Preview prompt"}
        </button>
      </div>
      {show && <textarea aria-label={label} readOnly rows={6} value={prompt} />}
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
    </>
  );
}

export function Analysis({ change, comparison, s, act, tell }) {
  const [list, setList] = useState(null),
    [model, setModel] = useState(""),
    [busy, setBusy] = useState(""),
    [error, setError] = useState("");
  const prompt = analysisPrompt(change.agreement.name, comparison);
  const summary = change.after.summary;
  async function connect() {
    setBusy("Connecting…");
    setError("");
    try {
      const l = await localModels(s.settings.modelPort);
      setList(l);
      setModel(
        l.choices.find((m) => m.id === s.settings.modelId)?.id ||
          l.choices.find((m) => m.loaded)?.id ||
          (l.choices.length === 1 ? l.choices[0].id : ""),
      );
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy("");
    }
  }
  async function generate() {
    setBusy("Summarizing locally…");
    setError("");
    try {
      const result = await summarizeLocal(
        list.origin,
        list.choices.find((m) => m.id === model),
        prompt,
      );
      const index = change.agreement.versions.indexOf(change.after),
        id = change.agreement.id;
      await act(
        "summary",
        { id, index, hash: change.after.hash, summary: result },
        (st) => {
          st.agreements.find((a) => a.id === id).versions[index].summary =
            result;
        },
      );
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy("");
    }
  }
  return (
    <section className="collective analysis">
      <h3>Analyze this change</h3>
      <ChatLinks
        prompt={prompt}
        action="Analyze in"
        label="Analysis prompt"
        tell={tell}
      />
      {summary && (
        <div className="snapshots">
          <strong>Local model summary</strong>
          <p className="pre">{summary.text}</p>
          <small>{summary.model}</small>
        </div>
      )}
      {installed && (
        <details>
          <summary>Use a local model (optional)</summary>
          <p>Summarize these excerpts with LM Studio on this device.</p>
          {list ? (
            <>
              <label>
                Local model
                <select
                  aria-label="Local model"
                  value={model}
                  onChange={(e) => setModel(e.target.value)}
                >
                  <option value="">Select a model</option>
                  {list.choices.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name}
                      {m.loaded ? " (loaded)" : ""}
                    </option>
                  ))}
                </select>
              </label>
              <button
                className="secondary"
                disabled={!!busy || !model}
                onClick={generate}
              >
                {summary
                  ? "Regenerate local summary"
                  : "Generate local summary"}
              </button>
            </>
          ) : (
            <button className="secondary" disabled={!!busy} onClick={connect}>
              Connect to LM Studio
            </button>
          )}
        </details>
      )}
      {busy && <p role="status">{busy}</p>}
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
    </section>
  );
}
