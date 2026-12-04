import { useState, useEffect } from "react";
import { Modal, dateText } from "./shared.jsx";
import { changeKey, termsKey, edits } from "../model.js";
import { rpc, grant, api } from "./client.js";
import { repoName } from "../catalog.js";
import { petitionPrompt } from "../analysis.js";
import {
  contactEmails,
  petitionEmailLink,
  validContactEmail,
} from "../contact.js";
import { ChatLinks } from "./analysis.jsx";

export function EmailContact({ petition }) {
  const href = petitionEmailLink(petition);
  if (!href) return null;
  return (
    <a className="text-action" href={href}>
      Draft email to {petition.contactEmail}
    </a>
  );
}

export function PetitionEvidence({ p }) {
  if (p.scope === "terms")
    return (
      <div className="quotes standing">
        <section>
          <h4>Clause being challenged</h4>
          <p>{p.after}</p>
          {p.snapshotDate && (
            <small>Snapshot from {dateText(p.snapshotDate, true)}</small>
          )}
        </section>
      </div>
    );
  return (
    <div className="quotes">
      <section>
        <h4>Previous wording</h4>
        <p>{p.before}</p>
      </section>
      <section>
        <h4>Updated wording</h4>
        <p>{p.after}</p>
      </section>
    </div>
  );
}
export function ComposePetition({
  agreement,
  change,
  s,
  example,
  save,
  open,
  close,
  tell,
}) {
  // Preserve the exact source version throughout composition, even while the monitor runs.
  const [subject] = useState(() => ({
    a: agreement || change.agreement,
    v: change?.after || agreement.versions.at(-1),
    change,
  }));
  const { a, v } = subject,
    isTerms = !subject.change;
  const [delta] = useState(() =>
    isTerms ? null : edits(subject.change.before.text, v.text),
  );
  const [contacts] = useState(() => v.contactEmails ?? contactEmails(v.text));
  const [recipient, setRecipient] = useState(contacts[0] || "");
  const [id] = useState(() => crypto.randomUUID()),
    [title, setTitle] = useState(""),
    [ask, setAsk] = useState(""),
    [goal, setGoal] = useState(500),
    [quote, setQuote] = useState(""),
    [mode, setMode] = useState("github"),
    [repo, setRepo] = useState(s.settings.publishRepo || ""),
    [token, setToken] = useState(""),
    [connected, setConnected] = useState(null),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  useEffect(() => {
    if (!example)
      rpc("githubStatus")
        .then(setConnected)
        .catch((e) => setError(e.message));
  }, [example]);
  const source = v.sourceUrl || a.url;
  const prompt = petitionPrompt({
    service: a.name,
    source,
    snapshot: v,
    delta,
    quote,
    title,
    ask,
  });
  const contactEmail = recipient.trim();
  const evidence = {
    scope: isTerms ? "terms" : "change",
    before: isTerms
      ? ""
      : (
          delta.removed.join("\n") || "(No prior wording in this excerpt.)"
        ).slice(0, 2400),
    after: isTerms
      ? quote.trim()
      : (delta.added.join("\n") || "(This wording was removed.)").slice(
          0,
          2400,
        ),
    snapshotHash: v.hash,
    snapshotDate: v.date,
  };
  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      if (isTerms && (!evidence.after || !v.text.includes(evidence.after)))
        throw new Error(
          "Quote the clause exactly as it appears in this saved snapshot.",
        );
      const key = isTerms
        ? await termsKey(a, v)
        : await changeKey(subject.change);
      const data = {
        ...evidence,
        id,
        requestId: id,
        key,
        title: title.trim(),
        ask: ask.trim(),
        goal: Number(goal),
        service: a.name,
        source,
        ...(contactEmail && { contactEmail }),
      };
      if (contactEmail && !validContactEmail(contactEmail))
        throw new Error(
          "Enter a single service contact email or clear the field.",
        );
      if (!data.title || !data.ask)
        throw new Error("Enter a title and a requested action.");
      let p;
      if (example)
        p = {
          ...data,
          example: true,
          count: 0,
          date: new Date().toISOString(),
        };
      else if (mode === "github") {
        const target = repoName(repo);
        if (token.trim()) await rpc("githubConnect", { token: token.trim() });
        p = await rpc("githubPublish", { repo: target, petition: data });
      } else {
        await grant(s.settings.server);
        p = await api(s.settings.server, "/api/petitions", data);
        p.url = s.settings.server + "/p/" + p.id;
      }
      await save(p);
      open({ kind: "petition", p });
      tell(example ? "Example petition created." : "Petition published.");
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <Modal
      title={isTerms ? "Petition about existing terms" : "Start a petition"}
      onClose={close}
    >
      <form onSubmit={submit}>
        <p className="description">
          {a.name} · Snapshot from {dateText(v.date, true)}
        </p>
        {isTerms && (
          <>
            <details>
              <summary>Read the saved terms</summary>
              <p className="pre">{v.text}</p>
            </details>
            <label>
              Clause to challenge
              <textarea
                required
                maxLength={2400}
                rows={3}
                value={quote}
                onChange={(e) => setQuote(e.target.value)}
                placeholder="Paste the exact wording from the snapshot above."
              />
            </label>
          </>
        )}
        <section className="collective analysis">
          <h3>Get help writing your petition</h3>
          <p>
            Ask for a plain-English explanation, a petition title, and a
            specific remedy. Bring the draft back here to edit.
          </p>
          <ChatLinks
            prompt={prompt}
            action="Draft with"
            label="Petition writing prompt"
            tell={tell}
          />
        </section>
        <label>
          Petition title
          <input
            required
            maxLength={150}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="What should the service change?"
          />
        </label>
        <label>
          Requested action
          <textarea
            required
            maxLength={2400}
            rows={3}
            value={ask}
            onChange={(e) => setAsk(e.target.value)}
            placeholder="Describe the remedy you want and why it matters."
          />
        </label>
        <label>
          Service contact email (optional)
          <input
            type="email"
            maxLength={254}
            list="service-contact-options"
            placeholder="Enter the service’s published contact"
            value={recipient}
            onChange={(e) => setRecipient(e.target.value)}
          />
          <small>
            {contacts.length
              ? "Suggested from the saved terms. "
              : "No contact email found in the saved terms. "}
            This address will appear on the petition. You can change or clear
            it.
          </small>
        </label>
        <datalist id="service-contact-options">
          {contacts.map((address) => (
            <option key={address} value={address} />
          ))}
        </datalist>
        <div className="buttons">
          <EmailContact
            petition={{
              contactEmail,
              service: a.name,
              source,
              title,
              ask,
              before: evidence.before,
              after: evidence.after,
            }}
          />
          <a
            className="text-action"
            href={source}
            target="_blank"
            rel="noopener noreferrer"
          >
            Find a contact in the original terms ↗
          </a>
        </div>
        <label>
          Supporter goal
          <input
            type="number"
            required
            min={1}
            max={10000000}
            value={goal}
            onChange={(e) => setGoal(e.target.value)}
          />
        </label>
        {!example && (
          <>
            <label>
              Publish to
              <select value={mode} onChange={(e) => setMode(e.target.value)}>
                <option value="github">GitHub repository</option>
                <option value="server">Fineprint petition server</option>
              </select>
            </label>
            {mode === "github" ? (
              <>
                <label>
                  Publishing repository
                  <input
                    required
                    value={repo}
                    onChange={(e) => setRepo(e.target.value)}
                    placeholder="your-account/petitions"
                  />
                </label>
                {connected === false && (
                  <label>
                    GitHub access token
                    <input
                      type="password"
                      required
                      autoComplete="off"
                      value={token}
                      onChange={(e) => setToken(e.target.value)}
                    />
                    <small>
                      Kept for this browser session. Publishing requires Issues
                      write access.
                    </small>
                  </label>
                )}
                <p className="small muted">
                  Publishing creates a labeled issue visible to people with
                  access to this repository. Supporters add a 👍 reaction to
                  that issue.
                </p>
              </>
            ) : (
              <p className="small muted">Publishing to {s.settings.server}</p>
            )}
          </>
        )}
        <details>
          <summary>Review the source and excerpts to publish</summary>
          <p>{source}</p>
          <PetitionEvidence p={evidence} />
        </details>
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
        <div className="actions">
          <button type="button" className="secondary" onClick={close}>
            Cancel
          </button>
          <button className="primary" disabled={busy}>
            {busy
              ? "Publishing…"
              : example
                ? "Create example petition"
                : "Publish petition"}
          </button>
        </div>
      </form>
    </Modal>
  );
}
