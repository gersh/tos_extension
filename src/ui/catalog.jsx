import { useEffect, useState } from "react";
import { rpc } from "./client.js";
import { defaultRepository } from "../catalog.js";
import { Modal } from "./shared.jsx";

export function RepositorySettings({ s, close, tell }) {
  const [follow, setFollow] = useState(
      (s.settings.followedRepos || [defaultRepository]).join("\n"),
    ),
    [publish, setPublish] = useState(s.settings.publishRepo || ""),
    [token, setToken] = useState(""),
    [connected, setConnected] = useState(false),
    [forget, setForget] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  useEffect(() => {
    rpc("githubStatus")
      .then(setConnected)
      .catch((e) => setError(e.message));
  }, []);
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
              token,
              disconnect: forget,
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
          <small>
            Choose an existing repository where you can create and label issues.
          </small>
        </label>
        <label>
          GitHub access token
          <input
            type="password"
            autoComplete="off"
            spellCheck={false}
            value={token}
            onChange={(e) => setToken(e.target.value)}
            placeholder={
              connected
                ? "Token available for this browser session"
                : "Optional for public catalogs"
            }
          />
          <small>
            Used only with api.github.com and kept for this browser session.
            Private repositories require read access. Publishing uses Issues
            write access.
          </small>
        </label>
        {connected && (
          <label className="check-label">
            <input
              type="checkbox"
              checked={forget}
              onChange={(e) => setForget(e.target.checked)}
            />
            Disconnect the saved token
          </label>
        )}
        <a
          href="https://github.com/settings/personal-access-tokens"
          target="_blank"
          rel="noreferrer"
        >
          Manage tokens on GitHub ↗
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
                  Try the Cedar Notes demo ↗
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
            setResult(
              await rpc("githubPropose", { repo, petition: { url: p.url } }),
            );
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
          The pull request adds the original issue link to the target catalog.
          Fineprint creates a branch and, when needed, a fork under your
          account. People need access to the original issue to support it.
        </p>
        <button className="secondary" disabled={busy}>
          {busy ? "Preparing proposal…" : "Create inclusion pull request"}
        </button>
        <button
          className="text-action"
          disabled={busy || !repo.trim()}
          type="button"
          onClick={async () => {
            setError("");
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
          Prepare in GitHub’s editor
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
