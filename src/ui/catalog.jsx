import { useEffect, useState } from "react";
import { rpc } from "./client.js";
import { defaultRepository } from "../catalog.js";
import { Modal } from "./shared.jsx";

export function RepositorySettings({ s, close, tell }) {
  const [follow, setFollow] = useState(
      (s.settings.followedRepos || [defaultRepository]).join("\n"),
    ),
    [publish, setPublish] = useState(s.settings.publishRepo || ""),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  return (
    <Modal title="GitHub repositories" onClose={close}>
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          setError("");
          try {
            await rpc("repositories", {
              followedRepos: follow,
              publishRepo: publish,
            });
            tell("Repository settings saved.");
            close();
          } catch (e) {
            setError(e.message);
          } finally {
            setBusy(false);
          }
        }}
      >
        <label>
          Repositories to follow
          <textarea
            rows={3}
            value={follow}
            onChange={(e) => setFollow(e.target.value)}
            placeholder="owner/repository"
          />
          <small>
            One repository per line. Fineprint matches its petitions to your
            saved agreements on this device.
          </small>
        </label>
        <label>
          Your publishing repository
          <input
            value={publish}
            onChange={(e) => setPublish(e.target.value)}
            placeholder="your-account/petitions"
          />
          <small>Choose a public repository with Issues enabled.</small>
        </label>
        <a
          href={"https://github.com/" + defaultRepository}
          target="_blank"
          rel="noreferrer"
        >
          View the default petition repository ↗
        </a>
        <div className="actions">
          <button className="primary" disabled={busy}>
            {busy ? "Refreshing catalogs…" : "Save repositories"}
          </button>
        </div>
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
      </form>
    </Modal>
  );
}
export function RepositoryFeed({ s, petitions, open }) {
  const [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  async function refresh(force) {
    setBusy(true);
    setError("");
    try {
      await rpc("refreshCatalogs", { force });
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  useEffect(() => {
    void refresh(false);
  }, []);
  return (
    <section className="panel spaced">
      <div className="panel-head wrap">
        <h2>From followed repositories</h2>
        <div className="buttons">
          <button
            className="secondary"
            disabled={busy}
            onClick={() => refresh(true)}
          >
            {busy ? "Refreshing…" : "Refresh"}
          </button>
          <button
            className="secondary"
            onClick={() => open({ kind: "repositories" })}
          >
            Manage repositories
          </button>
        </div>
      </div>
      <div className="catalog-body">
        {(s.settings.followedRepos || []).map((repo) => {
          const status = s.catalogs?.[repo];
          return (
            <p key={repo} className="small">
              <a
                href={"https://github.com/" + repo}
                target="_blank"
                rel="noreferrer"
              >
                <b>{repo}</b>
              </a>
              {status?.date
                ? " · Last synced " + new Date(status.date).toLocaleString()
                : ""}
              {status?.error && <span className="error"> {status.error}</span>}
              {status?.warnings?.length > 0 && (
                <span> · {status.warnings.join(" · ")}</span>
              )}
            </p>
          );
        })}
        {!petitions.length && (
          <div>
            <p className="muted">
              Petitions appear here when they match a service in your
              agreements.
            </p>
            {s.settings.followedRepos?.includes("gersh/tos_petitions") && (
              <div className="buttons">
                <a
                  className="secondary"
                  href="https://gersh.github.io/tos_extension/"
                  target="_blank"
                  rel="noreferrer"
                >
                  Explore the sample petition inbox ↗
                </a>
                <a
                  className="text-action"
                  href="https://github.com/gersh/tos_petitions/issues?q=is%3Aissue+is%3Aopen+label%3Ademo"
                  target="_blank"
                  rel="noreferrer"
                >
                  Browse sample petitions ↗
                </a>
              </div>
            )}
          </div>
        )}
        {petitions.map((p) => (
          <button
            className="found-row"
            key={p.url}
            onClick={() => open({ kind: "petition", p })}
          >
            <span>
              <strong>{p.title}</strong>
              <small>
                {p.service} · {p.catalog} · {p.count} supporters
              </small>
            </span>
            View →
          </button>
        ))}
        {error && <p className="error">{error}</p>}
      </div>
    </section>
  );
}
export function Proposal({ p }) {
  const [editor, setEditor] = useState(null);
  const [repo, setRepo] = useState(""),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [result, setResult] = useState(null);
  return (
    <details>
      <summary>Propose inclusion in another repository</summary>
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          setError("");
          setResult(null);
          setEditor(null);
          setBusy(true);
          try {
            const draft = await rpc("githubWebProposal", {
              repo,
              petition: { url: p.url },
            });
            if (draft.already) setResult(draft);
            else setEditor(draft);
          } catch (e) {
            setError(e.message);
          } finally {
            setBusy(false);
          }
        }}
      >
        <label>
          Target GitHub repository
          <input
            required
            value={repo}
            onChange={(e) => {
              setRepo(e.target.value);
              setResult(null);
              setEditor(null);
            }}
            placeholder="organization/petitions"
          />
        </label>
        <p className="small muted">
          Prepare the catalog change here, then open GitHub to propose it to the
          maintainers.
        </p>
        <button className="secondary" disabled={busy}>
          {busy ? "Preparing…" : "Prepare GitHub proposal"}
        </button>
        {editor && (
          <>
            <label>
              Proposed catalog
              <textarea readOnly rows={4} value={editor.text} />
            </label>
            <p className="small">
              Copy the catalog into the editor, commit to a new branch, and open
              a pull request.
            </p>
            <a href={editor.url} target="_blank" rel="noreferrer">
              Open GitHub editor ↗
            </a>
          </>
        )}
        {result && (
          <p>
            <a href={result.url} target="_blank" rel="noreferrer">
              {result.already
                ? "Already included — view catalog"
                : "Open pull request on GitHub"}{" "}
              ↗
            </a>
          </p>
        )}
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
      </form>
    </details>
  );
}
