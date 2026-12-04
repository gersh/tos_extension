import { useState, useEffect, useMemo } from "react";
import { createRoot } from "react-dom/client";
import {
  LayoutDashboard,
  FileStack,
  GitCompareArrows,
  Megaphone,
  Settings2,
  ChevronsUpDown,
  ChevronRight,
  Plus,
  CircleHelp,
  Menu,
  X,
  Search,
  ArrowRight,
  Check,
  CalendarDays,
  Layers,
} from "lucide-react";
import { Brand, Tag, Progress } from "./shared.jsx";
import {
  Overview,
  AgreementRow,
  ChangeRow,
  PetitionCard,
  Empty,
} from "./overview.jsx";
import { signPracticePetition } from "../demo.js";
import { InboxCampaigns } from "./inbox.jsx";
import { RepositoryFeed } from "./catalog.jsx";
import { EmailContact, PetitionEvidence } from "./compose.jsx";
import { followedPetitions } from "../catalog.js";
import { Detail, EmailField } from "./details.jsx";
import { installed, rpc, loadState, editExample, api } from "./client.js";
import { changesOf } from "../model.js";

const pages = {
  Overview: LayoutDashboard,
  Agreements: FileStack,
  "Change inbox": GitCompareArrows,
  Petitions: Megaphone,
};
const subtitles = {
  Overview:
    "Your agreements, recent changes, and collective action at a glance.",
  Agreements:
    "A watchlist of the terms you’ve saved and when they were last checked.",
  "Change inbox":
    "See which changes affect your websites and sign petitions for better terms.",
  Petitions: "Follow the collective response to changes in your agreements.",
};
const getPage = () =>
  Object.keys(pages).find(
    (name) => encodeURIComponent(name) === location.hash.slice(1),
  ) || "Overview";
function Dashboard() {
  const revision = installed
    ? new URLSearchParams(location.search).get("revision")
    : null;
  const [page, setPage] = useState(getPage),
    [example, setExample] = useState(
      !installed ||
        (!revision &&
          (new URLSearchParams(location.search).has("demo") ||
            localStorage.getItem("fineprint.space") === "example")),
    ),
    [s, setS] = useState(null);
  const [m, open] = useState(
      revision ? { kind: "change", id: revision } : null,
    ),
    [msg, tell] = useState(""),
    [loadError, setLoadError] = useState(""),
    [mobile, setMobile] = useState(false),
    [search, setSearch] = useState(""),
    [siteId, setSiteId] = useState(""),
    [filter, setFilter] = useState("All");
  useEffect(() => {
    const listen = () => {
      setPage(getPage());
      setFilter("All");
      setSearch("");
      setMobile(false);
    };
    window.addEventListener("hashchange", listen);
    return () => window.removeEventListener("hashchange", listen);
  }, []);
  const go = (p) => {
    location.hash = encodeURIComponent(p);
    setPage(p);
    setSearch("");
    setFilter("All");
    setMobile(false);
    open(null);
  };
  useEffect(() => {
    let live = true,
      n = 0;
    async function reload() {
      const ticket = ++n;
      try {
        const data = await loadState(example);
        if (live && ticket === n) {
          setS(data);
          setLoadError("");
        }
      } catch (e) {
        if (live) setLoadError(e.message);
      }
    }
    reload();
    const saved = (changes, area) => {
      if (area === "local" && changes["workspace.v1"]) reload();
    };
    if (installed && !example) chrome.storage.onChanged.addListener(saved);
    if (example) window.addEventListener("storage", reload);
    return () => {
      live = false;
      if (installed && !example) chrome.storage.onChanged.removeListener(saved);
      window.removeEventListener("storage", reload);
    };
  }, [example]);
  useEffect(() => {
    if (msg) {
      const id = setTimeout(() => tell(""), 3500);
      return () => clearTimeout(id);
    }
  }, [msg]);
  useEffect(() => {
    if (installed && !example && page === "Change inbox")
      rpc("refreshCatalogs").catch((e) => tell(e.message));
  }, [example, page]);
  const act = async (type, payload, fn) => {
    if (example) setS(await editExample(fn));
    else {
      await rpc(type, payload);
      setS(await loadState(false));
    }
  };
  const changes = useMemo(() => (s ? changesOf(s) : []), [s]);
  const unread = changes.filter((c) => !c.after.reviewed).length;
  function switchSpace(v, destination = "Overview") {
    setSiteId("");
    if (location.search)
      history.replaceState(null, "", location.pathname + location.hash);
    if (v !== example) setS(null);
    setExample(v);
    localStorage.setItem("fineprint.space", v ? "example" : "personal");
    go(destination);
  }
  if (loadError)
    return (
      <main className="standalone">
        <Brand />
        <h1>Workspace unavailable</h1>
        <p>{loadError}</p>
        <button className="primary" onClick={() => location.reload()}>
          Try again
        </button>
      </main>
    );
  if (!s)
    return (
      <main className="standalone">
        <Brand />
        <p>Loading workspace…</p>
      </main>
    );
  const matches = (text) =>
    text.toLowerCase().includes(search.trim().toLowerCase());
  const visibleChanges = changes.filter(
    (c) =>
      (!siteId || c.agreement.id === siteId) &&
      (filter === "All" ||
        (filter === "Unread" ? !c.after.reviewed : c.after.reviewed)) &&
      matches(c.agreement.name + " " + c.topic.label + " " + c.topic.excerpt),
  );
  const visibleAgreements = s.agreements.filter((a) =>
    matches(a.name + " " + a.url),
  );
  const visiblePetitions = s.petitions.filter((p) =>
    matches(p.title + " " + p.service),
  );
  const searchBox = (placeholder) => (
    <label className="search-box">
      <Search size={15} />
      <input
        type="search"
        aria-label={placeholder}
        placeholder={placeholder}
        value={search}
        onChange={(e) => setSearch(e.target.value)}
      />
    </label>
  );
  return (
    <div className="layout">
      {mobile && (
        <button
          className="scrim"
          aria-label="Close navigation"
          onClick={() => setMobile(false)}
        />
      )}
      <aside className={"sidebar" + (mobile ? " shown" : "")}>
        <div className="brand-area">
          <Brand />
          <button
            className="mobile-close icon-btn"
            onClick={() => setMobile(false)}
            aria-label="Close navigation"
          >
            <X size={18} />
          </button>
        </div>
        <div className="nav-label">WORKSPACE</div>
        <nav aria-label="Workspace">
          {Object.entries(pages).map(([name, Icon]) => (
            <button
              key={name}
              className={page === name ? "nav-item active" : "nav-item"}
              aria-current={page === name ? "page" : undefined}
              onClick={() => go(name)}
            >
              <Icon size={18} />
              <span>{name}</span>
              {name === "Change inbox" && unread > 0 && <em>{unread}</em>}
            </button>
          ))}
        </nav>
        <div className="sidebar-lower">
          <div className="nav-label">PREFERENCES</div>
          <button
            className="nav-item"
            onClick={() => {
              setMobile(false);
              open({ kind: "settings" });
            }}
          >
            <Settings2 size={18} />
            Settings
          </button>
          <button
            className="nav-item"
            onClick={() => {
              setMobile(false);
              open({ kind: "guide" });
            }}
          >
            <CircleHelp size={18} />
            Quick guide
          </button>
          <button
            className="workspace-button"
            onClick={() => {
              setMobile(false);
              open({ kind: "workspace" });
            }}
          >
            <span className="workspace-icon">
              <Layers size={18} />
            </span>
            <span>
              <strong>
                {example ? "Example workspace" : "Personal workspace"}
              </strong>
              <small>{example ? "Sample data" : "Saved on this device"}</small>
            </span>
            <ChevronsUpDown size={15} />
          </button>
        </div>
      </aside>
      <div className="main">
        <header className="topbar">
          <div className="crumb">
            <button
              className="hamburger icon-btn"
              onClick={() => setMobile(true)}
              aria-label="Open navigation"
            >
              <Menu size={19} />
            </button>
            <span>Workspace</span>
            <ChevronRight size={13} />
            <b>{page}</b>
          </div>
          <div className="top-right">
            <span className="top-status">
              <i className={example ? "violet-dot" : "green-dot"} />
              {example ? "Example mode" : "Local workspace"}
            </span>
            <span className="top-divider" />
            <span className="date">
              <CalendarDays size={14} />
              {new Date().toLocaleDateString(undefined, {
                month: "short",
                day: "numeric",
                year: "numeric",
              })}
            </span>
          </div>
        </header>
        <main className="content">
          <div className="page-head">
            <div>
              <h1>{page === "Overview" ? "Workspace overview" : page}</h1>
              <p>{subtitles[page]}</p>
            </div>
            <button className="primary" onClick={() => open({ kind: "add" })}>
              <Plus size={17} />
              Track agreement
            </button>
          </div>
          {page === "Overview" && s.candidates.length > 0 && (
            <div className="signup-notice">
              <span>
                <FileStack size={17} />
                {s.candidates.length}{" "}
                {s.candidates.length === 1 ? "site needs" : "sites need"} a
                terms link
              </span>
              <button className="text-action" onClick={() => go("Agreements")}>
                Review <ArrowRight size={14} />
              </button>
            </div>
          )}
          {page === "Overview" && (
            <Overview s={s} changes={changes} open={open} go={go} />
          )}
          {page === "Agreements" && (
            <>
              {s.candidates.length > 0 && (
                <section className="panel spaced">
                  <div className="panel-head">
                    <h2>Sites awaiting terms</h2>
                    <Tag color="violet">{s.candidates.length}</Tag>
                  </div>
                  {s.candidates.map((c) => (
                    <div className="candidate" key={c.id}>
                      <span className="row-copy">
                        <strong>{c.name}</strong>
                        <small>
                          {c.site}
                          {c.error ? " · " + c.error : ""}
                        </small>
                      </span>
                      <button
                        className="secondary"
                        onClick={() =>
                          act("dismiss", { id: c.id }, () => {}).catch((e) =>
                            tell(e.message),
                          )
                        }
                      >
                        Dismiss
                      </button>
                      <button
                        className="primary"
                        onClick={() => open({ kind: "add", candidate: c })}
                      >
                        Set terms link
                      </button>
                    </div>
                  ))}
                </section>
              )}
              <section className="panel">
                <div className="panel-head wrap">
                  <h2>
                    Your watchlist{" "}
                    <span className="count-label">{s.agreements.length}</span>
                  </h2>
                  {searchBox("Search agreements")}
                </div>
                {visibleAgreements.length ? (
                  <>
                    <div className="table-label">
                      <span>Service</span>
                      <span>Status</span>
                      <span>Last checked</span>
                    </div>
                    {visibleAgreements.map((a) => (
                      <AgreementRow a={a} key={a.id} open={open} />
                    ))}
                  </>
                ) : (
                  <Empty
                    icon={FileStack}
                    title={
                      search
                        ? "No matching agreements"
                        : "Your watchlist is empty"
                    }
                  >
                    {search
                      ? "Try another service name."
                      : "Track an agreement to save its first snapshot."}
                  </Empty>
                )}
              </section>
            </>
          )}
          {page === "Change inbox" && (
            <>
              <InboxCampaigns
                s={s}
                example={example}
                open={open}
                signPractice={(id) =>
                  act("savePetition", {}, (st) =>
                    signPracticePetition(st, id),
                  ).catch((e) => tell(e.message))
                }
                tryExample={() => switchSpace(true, "Change inbox")}
                siteId={siteId}
                setSiteId={setSiteId}
              />
              <section className="panel">
                <div className="panel-head">
                  <h2>Recent terms changes</h2>
                </div>
                <div className="panel-head wrap">
                  <div className="tabs" aria-label="Filter changes">
                    {["All", "Unread", "Reviewed"].map((f) => (
                      <button
                        aria-pressed={filter === f}
                        className={filter === f ? "selected" : ""}
                        onClick={() => setFilter(f)}
                        key={f}
                      >
                        {f}
                      </button>
                    ))}
                  </div>
                  {searchBox("Search changes")}
                </div>
                {visibleChanges.length ? (
                  visibleChanges.map((c) => (
                    <ChangeRow key={c.id} change={c} open={open} />
                  ))
                ) : (
                  <Empty title="No changes here">
                    {search
                      ? "Try another search."
                      : "Detected updates matching this filter will appear here."}
                  </Empty>
                )}
              </section>
            </>
          )}
          {page === "Petitions" && (
            <>
              {!example && (
                <RepositoryFeed
                  s={s}
                  open={open}
                  petitions={followedPetitions(s).filter((p) =>
                    matches(p.title + " " + p.service),
                  )}
                />
              )}
              <div className="section-tools">
                <h2>
                  Saved petitions{" "}
                  <span className="count-label">{s.petitions.length}</span>
                </h2>
                {searchBox("Search petitions")}
              </div>
              {visiblePetitions.length ? (
                <div className="petition-grid">
                  {visiblePetitions.map((p) => (
                    <section className="panel" key={p.url || p.id}>
                      <PetitionCard p={p} open={open} />
                    </section>
                  ))}
                </div>
              ) : (
                <section className="panel">
                  <Empty
                    icon={Megaphone}
                    title={
                      search
                        ? "No matching petitions"
                        : "No saved petitions yet"
                    }
                    action={
                      !search && (
                        <button
                          className="text-action"
                          onClick={() => go("Agreements")}
                        >
                          Choose an agreement <ArrowRight size={14} />
                        </button>
                      )
                    }
                  >
                    {search
                      ? "Try another title or service name."
                      : "Open an agreement or a revision to find or start a petition."}
                  </Empty>
                </section>
              )}
            </>
          )}
        </main>
      </div>
      {m && (
        <Detail
          key={[m.kind, m.id, m.p?.id, m.candidate?.id].join("-")}
          m={m}
          s={s}
          example={example}
          open={open}
          act={act}
          go={go}
          tell={tell}
          close={() => open(null)}
          switchSpace={switchSpace}
        />
      )}
      {msg && (
        <div className="toast" role="status">
          <Check size={16} />
          {msg}
        </div>
      )}
    </div>
  );
}
function PublicPetition() {
  const id = location.pathname.split("/")[2],
    [p, setP] = useState(null),
    [email, setEmail] = useState(""),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [signed, setSigned] = useState(false);
  useEffect(() => {
    api("", "/api/petitions/" + id)
      .then(setP)
      .catch((e) => setError(e.message));
  }, [id]);
  return (
    <main className="public">
      <header>
        <Brand />
      </header>
      <div className="public-sheet">
        {p ? (
          <>
            <div className="kicker">
              <Megaphone size={16} />
              COMMUNITY PETITION
            </div>
            <h1>{p.title}</h1>
            <p className="muted">{p.service}</p>
            <p className="pre">{p.ask}</p>
            <Progress p={p} />
            <EmailContact
              petition={{ ...p, url: location.origin + "/p/" + id }}
            />
            <details>
              <summary>
                {p.scope === "terms"
                  ? "Read the cited clause"
                  : "Compare the terms"}
              </summary>
              <PetitionEvidence p={p} />
              <a href={p.source} target="_blank" rel="noreferrer">
                Open source agreement ↗
              </a>
            </details>
            {signed ? (
              <div className="success" role="status">
                <Check size={17} />
                Your signature is recorded.
              </div>
            ) : (
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  setBusy(true);
                  setError("");
                  try {
                    setP(
                      await api("", "/api/petitions/" + id + "/sign", {
                        email,
                      }),
                    );
                    setEmail("");
                    setSigned(true);
                  } catch (e) {
                    setError(e.message);
                  } finally {
                    setBusy(false);
                  }
                }}
              >
                <EmailField email={email} setEmail={setEmail} />
                <button className="primary" disabled={busy}>
                  {busy ? "Saving…" : "Sign petition"}
                  <ArrowRight size={16} />
                </button>
              </form>
            )}
          </>
        ) : (
          <h2>{error ? "Petition unavailable" : "Loading petition…"}</h2>
        )}
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
      </div>
    </main>
  );
}
createRoot(document.getElementById("root")).render(
  location.pathname.startsWith("/p/") ? <PublicPetition /> : <Dashboard />,
);
