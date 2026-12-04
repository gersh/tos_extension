import {
  ArrowRight,
  ChevronRight,
  FileStack,
  GitCompareArrows,
  Megaphone,
  Radar,
  ShieldCheck,
  Inbox,
  ArrowUpRight,
} from "lucide-react";
import { Mark, Tag, Progress, dateText } from "./shared.jsx";

export function ChangeRow({ change: c, open }) {
  return (
    <button
      className="change-row"
      onClick={() => open({ kind: "change", id: c.id })}
    >
      <Mark a={c.agreement} />
      <span className="row-copy">
        <strong>
          {c.agreement.name} · {c.topic.label}
        </strong>
        <span className="change-excerpt">{c.topic.excerpt}</span>
      </span>
      <span className="row-end">
        <span>{dateText(c.after.date)}</span>
        <span className={c.after.reviewed ? "reviewed" : "unread"}>
          {c.after.reviewed ? "Reviewed" : "Unread"}
        </span>
      </span>
      <ChevronRight size={16} className="muted" />
    </button>
  );
}
export function Empty({ icon: Icon = Inbox, title, children, action }) {
  return (
    <div className="empty">
      <span className="empty-symbol">
        <Icon size={24} />
      </span>
      <h3>{title}</h3>
      {children && <p>{children}</p>}
      {action}
    </div>
  );
}
export function PetitionCard({ p, open }) {
  return (
    <div className="petition-summary">
      <span className="campaign-label">
        <span className="green-dot" />
        Active petition
      </span>
      <h3>{p.title}</h3>
      <p className="petition-source">{p.service}</p>
      {p.kind === "github" ? (
        <p className="small muted">
          {p.count} GitHub supporters · Goal {p.goal}
        </p>
      ) : (
        <Progress p={p} />
      )}
      <button
        className="text-action"
        onClick={() => open({ kind: "petition", p })}
      >
        View petition <ArrowRight size={15} />
      </button>
    </div>
  );
}
function Stat({ value, label, hint, icon: Icon, tone, action }) {
  return (
    <button className={"stat " + tone} onClick={action}>
      <span className="stat-top">
        <span className="stat-icon">
          <Icon size={19} />
        </span>
        <span>{label}</span>
        <ArrowUpRight size={15} className="stat-more" />
      </span>
      <strong>{value}</strong>
      <small>{hint}</small>
    </button>
  );
}
export function Overview({ s, changes, open, go }) {
  const unread = changes.filter((c) => !c.after.reviewed).length,
    first = !s.agreements.length;
  const affected = new Set(
    changes.filter((c) => !c.after.reviewed).map((c) => c.agreement.id),
  ).size;
  const briefing = first
    ? "Start your agreement watch"
    : unread === 1
      ? "1 change needs your review"
      : unread
        ? unread + " changes need your review"
        : "You’re all caught up";
  return (
    <>
      <section className="briefing">
        <div className="brief-copy">
          <div className="kicker">
            <span className="brief-signal">
              <Radar size={15} />
            </span>
            MONITOR BRIEFING
          </div>
          <h2>{briefing}</h2>
          <p>
            {first
              ? "Visit a site to start tracking its published terms, or add an agreement here."
              : unread
                ? "Compare the latest terms with the versions you saved."
                : "Your next detected update will appear in the change inbox."}
          </p>
          <button
            className="brief-button"
            onClick={() => (first ? open({ kind: "add" }) : go("Change inbox"))}
          >
            {first ? "Track an agreement" : "Open change inbox"}
            <ArrowRight size={15} />
          </button>
          {first && s.settings.autoTrack === false && (
            <button
              className="setup-detection text-action"
              onClick={() => open({ kind: "settings" })}
            >
              Enable automatic tracking
            </button>
          )}
        </div>
        <div className="hero-art" aria-hidden="true">
          <img src="/assets/briefing.webp" alt="" />
        </div>
      </section>
      <div className="stats">
        <Stat
          value={s.agreements.length}
          label="Tracked agreements"
          hint="Checked daily in Chrome"
          icon={FileStack}
          tone="lilac"
          action={() => go("Agreements")}
        />
        <Stat
          value={unread}
          label="Unread changes"
          hint={
            unread
              ? "Across " +
                affected +
                " tracked " +
                (affected === 1 ? "service" : "services")
              : "Inbox up to date"
          }
          icon={GitCompareArrows}
          tone="peach"
          action={() => go("Change inbox")}
        />
        <Stat
          value={s.petitions.length}
          label="Saved petitions"
          hint={
            s.petitions
              .reduce((total, p) => total + p.count, 0)
              .toLocaleString() + " total supporters"
          }
          icon={Megaphone}
          tone="mint"
          action={() => go("Petitions")}
        />
      </div>
      <div className="overview-panels">
        <section className="panel">
          <div className="panel-head">
            <h2>Recent changes</h2>
            <button className="text-action" onClick={() => go("Change inbox")}>
              View all <ArrowRight size={14} />
            </button>
          </div>
          {changes.length ? (
            <div>
              {changes.slice(0, 3).map((c) => (
                <ChangeRow key={c.id} change={c} open={open} />
              ))}
            </div>
          ) : (
            <Empty icon={ShieldCheck} title="No changes yet">
              Updates will appear here after a tracked agreement changes.
            </Empty>
          )}
        </section>
        <section className="panel">
          <div className="panel-head">
            <h2>Petition spotlight</h2>
            <Megaphone size={17} className="muted" />
          </div>
          {s.petitions[0] ? (
            <PetitionCard p={s.petitions[0]} open={open} />
          ) : (
            <Empty icon={Megaphone} title="No saved petitions">
              Open an agreement or revision to find or start a petition.
            </Empty>
          )}
        </section>
      </div>
    </>
  );
}
export function AgreementRow({ a, open }) {
  const unread = a.versions.slice(1).some((v) => !v.reviewed);
  return (
    <button
      className="agreement-row"
      onClick={() => open({ kind: "agreement", id: a.id })}
    >
      <Mark a={a} />
      <span className="row-copy">
        <strong>{a.name}</strong>
        <span>{new URL(a.url).hostname}</span>
      </span>
      <span className="row-status">
        <Tag color={a.error ? "coral" : unread ? "amber" : "green"}>
          {a.error ? "Check failed" : unread ? "Needs review" : "Up to date"}
        </Tag>
      </span>
      <span className="checked-date">{dateText(a.checked)}</span>
      <ChevronRight size={16} />
    </button>
  );
}
