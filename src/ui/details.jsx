import { useState, useEffect, useMemo } from "react";
import {
  Check,
  ArrowRight,
  FileText,
  Plus,
  RefreshCw,
  Megaphone,
  ExternalLink,
  Minus,
  Copy,
  ShieldCheck,
} from "lucide-react";
import { Modal, Mark, Tag, Progress, dateText } from "./shared.jsx";
import {
  changesOf,
  changeKey,
  termsKey,
  edits,
  termsUrl,
  serverOrigin,
} from "../model.js";
import { installed, grant, api, rpc } from "./client.js";
import {
  campaignPage,
  examples,
  exampleAgreement,
  signPracticePetition,
} from "../demo.js";
import { RepositorySettings, Proposal } from "./catalog.jsx";
import { ComposePetition, EmailContact, PetitionEvidence } from "./compose.jsx";
import { followedPetitions, relevantTo } from "../catalog.js";
import { Analysis } from "./analysis.jsx";
import { ActivityLog } from "./logs.jsx";
import { ChangeRow } from "./overview.jsx";

export function Detail({ m, s, example, open, close, act, tell, switchSpace }) {
  const [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [found, setFound] = useState(null);
  const [name, setName] = useState(m.candidate?.name || ""),
    [url, setUrl] = useState(m.candidate?.url || "");
  const [server, setServer] = useState(s.settings.server),
    [autoTrack, setAutoTrack] = useState(s.settings.autoTrack ?? true),
    [notifications, setNotifications] = useState(
      s.settings.notifications ?? true,
    ),
    [modelPort, setModelPort] = useState(s.settings.modelPort || ""),
    [modelId, setModelId] = useState(s.settings.modelId || "");
  const [p, setP] = useState(m.p),
    [email, setEmail] = useState(""),
    [signed, setSigned] = useState(
      !!(
        m.p?.signed ||
        (m.p?.url && s.petitions.find((x) => x.url === m.p.url)?.signed)
      ),
    );
  const options = examples
    .map((_, i) => i)
    .filter((i) => !s.agreements.some((a) => a.id === examples[i][1]));
  const [selected, setSelected] = useState(options[0] ?? "");
  const changes = useMemo(() => changesOf(s), [s]);
  const c = changes.find((c) => c.id === m.id);
  const comparison = useMemo(
    () => (c ? edits(c.before.text, c.after.text) : null),
    [c],
  );

  const a = s.agreements.find((a) => a.id === m.id);
  const execute = async (fn) => {
    setError("");
    setBusy(true);
    try {
      await fn();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };
  const finish = (msg) => {
    close();
    tell(msg);
  };
  const footer = (
    <>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      {busy && (
        <p className="working" role="status">
          Working…
        </p>
      )}
    </>
  );
  const shell = (title, content, wide = false) => (
    <Modal title={title} onClose={close} wide={wide}>
      {content}
      {footer}
    </Modal>
  );
  const permission = async () => {
    if (!example) await grant(s.settings.server);
  };
  const save = async (p) =>
    act("savePetition", { petition: p }, (st) => {
      const i = st.petitions.findIndex((item) => item.id === p.id);
      if (i < 0) st.petitions.unshift(p);
      else st.petitions[i] = p;
    });
  useEffect(() => {
    if (m.kind !== "petition" || example || !m.p?.url || m.p.kind === "github")
      return;
    let alive = true;
    api(new URL(m.p.url).origin, "/api/petitions/" + m.p.id)
      .then(async (fresh) => {
        if (!alive) return;
        const saved = s.petitions.find((item) => item.url === m.p.url);
        const next = { ...saved, ...m.p, ...fresh };
        setP(next);
        if (saved && fresh.count !== saved.count) await save(next);
      })
      .catch((e) => {
        if (alive) setError(e.message);
      });
    return () => {
      alive = false;
    };
  }, [m.kind, m.p, example]);

  async function findFor(subject, change) {
    setError("");
    setBusy(true);
    setFound(null);
    try {
      const key = change ? await changeKey(change) : await termsKey(subject);
      const matches = (p) =>
        change ? p.key === key : p.scope === "terms" && relevantTo(p, subject);
      const results = new Map(
        s.petitions.filter(matches).map((p) => [p.url || p.id, p]),
      );
      if (!example) {
        await rpc("refreshCatalogs");
        const fresh = await rpc("read");
        for (const p of followedPetitions(fresh).filter(matches))
          results.set(p.url, p);
        const warnings = Object.entries(fresh.catalogs || {})
          .filter(
            ([repo, c]) =>
              fresh.settings.followedRepos.includes(repo) && c.error,
          )
          .map(([repo, c]) => repo + ": " + c.error);
        try {
          await permission();
          for (const p of await api(
            s.settings.server,
            "/api/petitions?change=" + key,
          )) {
            p.url = s.settings.server + "/p/" + p.id;
            results.set(p.url, p);
          }
        } catch {
          warnings.push(
            "Petition server unavailable. Showing saved and repository results.",
          );
        }
        if (warnings.length) setError(warnings.join(" "));
      }
      setFound([...results.values()]);
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  const results = found && (
    <div className="found">
      {!found.length ? (
        <p>No matching petitions found.</p>
      ) : (
        found.map((p) => (
          <button
            key={p.url || p.id}
            className="found-row"
            onClick={() => open({ kind: "petition", p })}
          >
            {p.title}
            <ArrowRight size={15} />
          </button>
        ))
      )}
    </div>
  );
  if (m.kind === "repositories" && !example)
    return <RepositorySettings s={s} close={close} tell={tell} />;
  if (m.kind === "create" && (a || c))
    return (
      <ComposePetition
        agreement={a}
        change={c}
        s={s}
        example={example}
        save={save}
        open={open}
        close={close}
        tell={tell}
      />
    );
  if (m.kind === "add")
    return shell(
      example ? "Track an example agreement" : "Track an agreement",
      <form
        onSubmit={(e) => {
          e.preventDefault();
          execute(async () => {
            if (example) {
              await act("track", {}, async (st) => {
                const item = await exampleAgreement(Number(selected));
                if (!st.agreements.some((a) => a.id === item.id))
                  st.agreements.unshift(item);
              });
            } else {
              await grant(termsUrl(url));
              await act("track", {
                name,
                url,
                candidate: m.candidate?.id,
                site: m.candidate?.site,
              });
            }
            finish("Agreement added to your watchlist.");
          });
        }}
      >
        <p className="description">
          {example
            ? "Choose a sample service to add to the example workspace."
            : "Fineprint saves the current public terms and checks them daily in this browser."}
        </p>
        {example ? (
          <label>
            Service
            <select
              value={selected}
              required
              onChange={(e) => setSelected(e.target.value)}
            >
              {options.map((i) => (
                <option key={i} value={i}>
                  {examples[i][0]}
                </option>
              ))}
            </select>
          </label>
        ) : (
          <>
            <label>
              Service name
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
                maxLength={100}
                placeholder="e.g. Orbit Drive"
              />
            </label>
            <label>
              Terms URL
              <input
                type="url"
                required
                value={url}
                onChange={(e) => setUrl(e.target.value)}
                placeholder="https://service.com/terms"
              />
            </label>
          </>
        )}
        <div className="actions">
          <button type="button" className="secondary" onClick={close}>
            Cancel
          </button>
          <button
            className="primary"
            disabled={busy || (example && !options.length)}
          >
            <Plus size={16} />
            Track agreement
          </button>
        </div>
      </form>,
    );

  if (m.kind === "agreement" && a)
    return shell(
      a.name,
      <>
        <div className="detail-meta">
          <Mark a={a} />
          <div>
            <b>Terms of service</b>
            <div className="small muted">{new URL(a.url).hostname}</div>
          </div>
        </div>
        <dl>
          <div>
            <dt>Tracking since</dt>
            <dd>{dateText(a.added, true)}</dd>
          </div>
          {a.signup && (
            <div>
              <dt>Signup detected</dt>
              <dd>{dateText(a.signup, true)}</dd>
            </div>
          )}
          <div>
            <dt>Last successful check</dt>
            <dd>{dateText(a.checked, true)}</dd>
          </div>
          <div>
            <dt>Saved versions</dt>
            <dd>{a.versions.length}</dd>
          </div>
        </dl>
        {a.error && <p className="error">{a.error}</p>}
        {!example && (
          <a
            className="text-action"
            href={a.url}
            target="_blank"
            rel="noreferrer"
          >
            Open original terms <ExternalLink size={14} />
          </a>
        )}
        <section className="collective">
          <h3>Petitions about these terms</h3>
          <p>
            Challenge a clause in the current snapshot or find an existing
            campaign.
          </p>
          <div className="buttons">
            <button
              className="secondary"
              disabled={busy}
              onClick={() => findFor(a)}
            >
              Find petitions
            </button>
            <button
              className="primary"
              onClick={() => open({ kind: "create", id: a.id })}
            >
              Start a petition about these terms
            </button>
          </div>
          {results}
        </section>
        <h3>Saved snapshots</h3>
        <div className="snapshots">
          {a.versions
            .map((v, i) => (
              <details key={i}>
                <summary>
                  {i === 0 ? "Initial snapshot" : "Version " + (i + 1)} ·{" "}
                  {dateText(v.date)}
                </summary>
                <p className="pre">{v.text}</p>
              </details>
            ))
            .reverse()}
        </div>
        {changes.some((c) => c.agreement.id === a.id) && (
          <>
            <h3>Change history</h3>
            {changes
              .filter((c) => c.agreement.id === a.id)
              .map((c) => (
                <ChangeRow key={c.id} change={c} open={open} />
              ))}
          </>
        )}
        <div className="actions split">
          <button
            className="danger-link"
            onClick={() => open({ kind: "remove", id: a.id })}
          >
            Stop tracking
          </button>
          <button
            className="secondary"
            disabled={busy}
            onClick={() =>
              execute(async () => {
                if (!example) await grant(a.url);
                await act("check", { id: a.id }, (st) => {
                  st.agreements.find((x) => x.id === a.id).checked =
                    new Date().toISOString();
                });
                tell(example ? "Sample check complete." : "Agreement checked.");
              })
            }
          >
            <RefreshCw size={15} />
            Check now
          </button>
        </div>
      </>,
      true,
    );
  if (m.kind === "remove" && a)
    return shell(
      "Stop tracking " + a.name + "?",
      <>
        <p className="description">
          This removes the agreement and its saved versions from this workspace.
          Published petitions keep their own copies of the excerpts you shared.
        </p>
        <div className="actions">
          <button className="secondary" onClick={close}>
            Cancel
          </button>
          <button
            className="danger-button"
            disabled={busy}
            onClick={() =>
              execute(async () => {
                await act("remove", { id: a.id }, (st) => {
                  st.agreements = st.agreements.filter((x) => x.id !== a.id);
                });
                finish("Agreement removed.");
              })
            }
          >
            Remove agreement
          </button>
        </div>
      </>,
    );
  if ((m.kind === "change" || m.kind === "create") && c) {
    const delta = comparison;
    const before =
        delta.removed.join("\n") || "(No prior wording in this excerpt.)",
      after = delta.added.join("\n") || "(This wording was removed.)";
    return shell(
      "Review change",
      <>
        <div className="detail-meta">
          <Mark a={c.agreement} />
          <div>
            <strong>{c.agreement.name}</strong>
            <div className="small muted">
              {dateText(c.before.date)} → {dateText(c.after.date, true)}
            </div>
          </div>
          <Tag color={c.topic.color}>{c.topic.label}</Tag>
        </div>
        <Quotes before={before} after={after} />
        <div className="review-line">
          {!example && (
            <a
              className="text-action"
              href={c.agreement.url}
              target="_blank"
              rel="noreferrer"
            >
              View source agreement <ExternalLink size={14} />
            </a>
          )}
          <button
            className="secondary"
            disabled={busy || c.after.reviewed}
            onClick={() =>
              execute(async () => {
                await act(
                  "review",
                  {
                    id: c.agreement.id,
                    index: c.agreement.versions.indexOf(c.after),
                  },
                  (st) => {
                    st.agreements.find((a) => a.id === c.agreement.id).versions[
                      c.agreement.versions.indexOf(c.after)
                    ].reviewed = true;
                  },
                );
                tell("Change marked as reviewed.");
              })
            }
          >
            <Check size={15} />
            {c.after.reviewed ? "Reviewed" : "Mark as reviewed"}
          </button>
        </div>
        <Analysis
          change={c}
          comparison={comparison}
          s={s}
          act={act}
          tell={tell}
        />
        <section className="collective">
          <h3>
            <Megaphone size={18} />
            Petitions for this change
          </h3>
          <p>
            Join an existing request or explain what you want the service to
            change.
          </p>
          <div className="buttons">
            <button
              className="secondary"
              disabled={busy}
              onClick={() => findFor(c.agreement, c)}
            >
              Find petitions
            </button>
            <button
              className="primary"
              onClick={() => open({ kind: "create", id: c.id })}
            >
              <Plus size={15} />
              Start petition
            </button>
          </div>
          {results}
        </section>
      </>,
      true,
    );
  }
  if (m.kind === "petition" && p?.kind === "github")
    return shell(
      "GitHub petition",
      <>
        <Tag color="green">
          {p.scope === "terms" ? "Existing terms" : "Terms change"}
        </Tag>
        <h2 className="petition-title">{p.title}</h2>
        <p className="muted">{p.service}</p>
        <p className="pre">{p.ask}</p>
        <p>
          {p.count} GitHub supporters · Goal {p.goal}
        </p>
        <PetitionEvidence p={p} />
        <div className="buttons">
          <a href={p.source} target="_blank" rel="noreferrer">
            Open source agreement ↗
          </a>
          <EmailContact petition={p} />
        </div>
        <div className="buttons extra">
          {campaignPage(p) && (
            <a
              className="primary"
              href={campaignPage(p)}
              target="_blank"
              rel="noreferrer"
            >
              Sign petition ↗
            </a>
          )}
          <a
            className={campaignPage(p) ? "secondary" : "primary"}
            href={p.url}
            target="_blank"
            rel="noreferrer"
          >
            Support on GitHub ↗
          </a>
          <button
            className="secondary"
            disabled={busy}
            onClick={() =>
              execute(async () => {
                const fresh = await rpc("githubIssue", { url: p.url });
                if (!fresh)
                  throw new Error("This petition is closed or unavailable.");
                setP(fresh);
                await save(fresh);
                tell("Petition saved.");
              })
            }
          >
            Refresh and save
          </button>
        </div>
        <p className="small muted">
          Add a 👍 on the original issue to register your support.
        </p>
        <Proposal p={p} />
      </>,
    );
  if (m.kind === "petition" && p)
    return shell(
      example ? "Example petition" : "Petition",
      <>
        <Tag color="green">
          {example ? "Practice petition" : "Active petition"}
        </Tag>
        <h2 className="petition-title">{p.title}</h2>
        <p className="muted">{p.service}</p>
        <p className="pre">{p.ask}</p>
        <Progress p={p} />
        <EmailContact petition={p} />
        <details open={example || undefined}>
          <summary>See the wording behind this petition</summary>
          <PetitionEvidence p={p} />
          {!example && (
            <a href={p.source} target="_blank" rel="noreferrer">
              Source agreement ↗
            </a>
          )}
        </details>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            execute(async () => {
              let updated;
              if (example) {
                await act("savePetition", {}, (st) => {
                  updated = signPracticePetition(st, p.id);
                });
              } else {
                await grant(p.url);
                updated = {
                  ...p,
                  ...(await api(
                    new URL(p.url).origin,
                    "/api/petitions/" + p.id + "/sign",
                    { email },
                  )),
                  signed: true,
                };
                await save(updated);
              }
              setSigned(true);
              setP(updated);
              tell(
                example
                  ? "Sample signature added."
                  : "Your signature is recorded.",
              );
            });
          }}
        >
          {!example && !signed && (
            <EmailField email={email} setEmail={setEmail} />
          )}
          <div className="buttons">
            <button disabled={busy || signed} className="primary">
              {signed ? <Check size={15} /> : <Megaphone size={15} />}{" "}
              {signed
                ? "Signed"
                : example
                  ? "Sign sample petition"
                  : "Sign petition"}
            </button>
            {!example && (
              <button
                type="button"
                className="secondary"
                onClick={() =>
                  execute(async () => {
                    await navigator.clipboard.writeText(p.url);
                    tell("Petition link copied.");
                  })
                }
              >
                <Copy size={15} />
                Copy link
              </button>
            )}
          </div>
        </form>
        {!example && (
          <a
            className="text-action extra"
            href={p.url}
            target="_blank"
            rel="noreferrer"
          >
            Open shareable page <ExternalLink size={14} />
          </a>
        )}
      </>,
    );
  if (m.kind === "settings")
    return shell(
      "Workspace settings",
      <form
        onSubmit={(e) => {
          e.preventDefault();
          execute(async () => {
            const base = serverOrigin(server);
            const settings = {
              server: base,
              autoTrack,
              notifications,
              modelPort: Number(modelPort) || 0,
              modelId,
            };
            await act("settings", settings, (st) => {
              Object.assign(st.settings, settings);
            });
            finish("Settings saved.");
          });
        }}
      >
        {example && (
          <p className="info">You are editing example workspace settings.</p>
        )}
        <label className="check-label">
          <input
            type="checkbox"
            checked={autoTrack}
            onChange={(e) => setAutoTrack(e.target.checked)}
          />
          <span>
            <strong>Auto-add visited sites</strong>
            <small>
              Find and track public terms on each site you visit. Sites with
              missing links appear in Agreements.
            </small>
          </span>
        </label>
        <label className="check-label">
          <input
            type="checkbox"
            checked={notifications}
            onChange={(e) => setNotifications(e.target.checked)}
          />
          <span>
            <strong>Notify me when terms change</strong>
            <small>
              Open a desktop notification to review the exact revision.
            </small>
          </span>
        </label>
        <details>
          <summary>Local model settings (optional)</summary>
          <label>
            LM Studio port
            <input
              type="number"
              min="1"
              max="65535"
              value={modelPort}
              onChange={(e) => setModelPort(e.target.value)}
              placeholder="Auto-detect 1234 or 1235"
            />
          </label>
          <label>
            Preferred local model ID
            <input
              value={modelId}
              onChange={(e) => setModelId(e.target.value)}
              placeholder="Choose a model when reviewing a change"
            />
          </label>
        </details>
        {!example && installed && <ActivityLog />}
        {!example && (
          <button
            type="button"
            className="secondary"
            onClick={() => open({ kind: "repositories" })}
          >
            Manage GitHub repositories
          </button>
        )}
        <label>
          Petition server
          <input
            type="url"
            required
            value={server}
            onChange={(e) => setServer(e.target.value)}
          />
          <small>
            Use the same server as the people you want to organize with.
          </small>
        </label>
        <div className="actions">
          <button className="primary" disabled={busy}>
            Save settings
          </button>
        </div>
      </form>,
    );
  if (m.kind === "workspace")
    return shell(
      "Choose workspace",
      <div className="workspace-choices">
        <button
          onClick={() =>
            installed ? switchSpace(false) : open({ kind: "guide" })
          }
        >
          <ShieldCheck />
          <span>
            <b>Personal workspace</b>
            <small>
              {installed
                ? "Your browser’s locally saved agreements"
                : "Install the extension to track your agreements"}
            </small>
          </span>
          <ArrowRight size={17} />
        </button>
        <button onClick={() => switchSpace(true)}>
          <FileText />
          <span>
            <b>Example workspace</b>
            <small>Explore fictional services and practice petitions</small>
          </span>
          <ArrowRight size={17} />
        </button>
      </div>,
    );
  if (m.kind === "guide")
    return shell(
      "Quick guide",
      <>
        <ol className="guide">
          {!installed && (
            <li>
              <b>Install Fineprint in Chrome</b>
              <p>
                Download and unzip the extension. Open{" "}
                <code>chrome://extensions</code>, enable Developer mode, choose
                Load unpacked, and select the unzipped folder.
              </p>
              <a className="text-action" href="/fineprint.zip" download>
                Download extension <ArrowRight size={14} />
              </a>
            </li>
          )}
          <li>
            <b>Save your first agreement</b>
            <p>
              Visit a site. Fineprint finds its published terms and saves the
              first version. Open Agreements to supply any missing links.
            </p>
          </li>
          <li>
            <b>Review policy changes</b>
            <p>
              Fineprint checks public terms daily while Chrome is running. Open
              Change inbox to compare the old and new wording.
            </p>
          </li>
          <li>
            <b>Organize a petition</b>
            <p>
              Open any agreement or revision to publish a petition in a GitHub
              repository. To collect signatures by email, start the included
              petition server with <code>npm start</code>. For signatures across
              devices, configure a shared HTTPS server in Settings.
            </p>
          </li>
        </ol>
      </>,
    );
  return shell(
    "Item unavailable",
    <p>This item has been removed from the workspace.</p>,
  );
}
export function Quotes({ before, after }) {
  return (
    <div className="quotes">
      <section>
        <h4>
          <Minus size={14} />
          Previous wording
        </h4>
        <p>{before}</p>
      </section>
      <section>
        <h4>
          <Plus size={14} />
          Updated wording
        </h4>
        <p>{after}</p>
      </section>
    </div>
  );
}
export function EmailField({ email, setEmail }) {
  return (
    <label>
      Email address
      <input
        type="email"
        maxLength={254}
        autoComplete="email"
        required
        value={email}
        onChange={(e) => setEmail(e.target.value)}
        placeholder="you@example.com"
      />
      <small>
        Your address is hashed to count one signature per email on this
        petition.
      </small>
    </label>
  );
}
