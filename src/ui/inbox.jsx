import { useState } from "react";
import {
  ArrowRight,
  FileStack,
  Megaphone,
  GitCompareArrows,
} from "lucide-react";
import { followedPetitions, relevantTo } from "../catalog.js";
import { campaignPage } from "../demo.js";
import { Mark } from "./shared.jsx";
import { PetitionEvidence } from "./compose.jsx";

export function InboxCampaigns({
  s,
  example,
  open,
  tryExample,
  signPractice,
  siteId,
  setSiteId,
}) {
  const [selected, setSelected] = useState("");
  const all = [
    ...new Map(
      [...s.petitions, ...followedPetitions(s)].map((p) => [p.url || p.id, p]),
    ).values(),
  ];
  const tracked = s.agreements.filter((a) => !siteId || a.id === siteId);
  const matches = all.filter((p) => tracked.some((a) => relevantTo(p, a)));
  const petition =
    matches.find((p) => (p.url || p.id) === selected) || matches[0];
  return (
    <section className="panel inbox-campaigns">
      <div className="panel-head wrap">
        <h2>
          <FileStack size={18} /> Tracked websites{" "}
          <span className="count-label">{s.agreements.length}</span>
        </h2>
        {!example && (
          <button className="text-action" onClick={tryExample}>
            Open demo inbox <ArrowRight size={15} />
          </button>
        )}
      </div>
      <div className="watch-chips" aria-label="Filter inbox by website">
        <button aria-pressed={!siteId} onClick={() => setSiteId("")}>
          All sites
        </button>
        {s.agreements.map((a) => (
          <button
            key={a.id}
            aria-pressed={a.id === siteId}
            onClick={() => setSiteId(a.id)}
          >
            <Mark a={a} />
            {a.name}
          </button>
        ))}
      </div>
      <div className="campaign-board">
        <div className="campaign-list">
          <h3>
            Matching petitions{" "}
            <span className="count-label">{matches.length}</span>
          </h3>
          <div className="campaign-list-items">
            {matches.map((p) => (
              <button
                key={p.url || p.id}
                aria-pressed={p === petition}
                onClick={() => setSelected(p.url || p.id)}
              >
                <small>{p.service}</small>
                <strong>{p.title}</strong>
              </button>
            ))}
          </div>
          {!matches.length && <p className="muted">No matching petitions.</p>}
        </div>
        {petition ? (
          <div className="campaign-feature">
            <span className="campaign-service">
              <Megaphone size={16} />
              {petition.service}{" "}
              <span>
                ·{" "}
                {petition.scope === "terms"
                  ? "Existing clause"
                  : "Terms change"}
              </span>
            </span>
            <h3>{petition.title}</h3>
            <p>{petition.ask}</p>
            <div className="buttons">
              {example ? (
                <>
                  <button
                    className="primary"
                    disabled={petition.signed}
                    onClick={() => signPractice(petition.id)}
                  >
                    {petition.signed ? "✓ Signed" : "Sign sample petition"}
                  </button>
                  <small aria-live="polite">
                    {petition.count} practice signatures
                  </small>
                  {campaignPage(petition) && (
                    <a
                      className="text-action"
                      href={campaignPage(petition)}
                      target="_blank"
                      rel="noreferrer"
                    >
                      Open public petition ↗
                    </a>
                  )}
                </>
              ) : (
                <>
                  {petition.kind === "github" && (
                    <a
                      className="primary"
                      href={campaignPage(petition) || petition.url}
                      target="_blank"
                      rel="noreferrer"
                    >
                      {campaignPage(petition)
                        ? "Sign petition"
                        : "Support on GitHub"}{" "}
                      ↗
                    </a>
                  )}
                  <button
                    className={
                      petition.kind === "github" ? "text-action" : "primary"
                    }
                    onClick={() => open({ kind: "petition", p: petition })}
                  >
                    {petition.kind === "github"
                      ? "Petition details"
                      : petition.signed
                        ? "View signed petition"
                        : "Review and sign"}{" "}
                    <ArrowRight size={15} />
                  </button>
                </>
              )}
            </div>
            <div className="evidence-label">
              <GitCompareArrows size={15} />
              {petition.scope === "terms"
                ? "Requested amendment"
                : "What changed"}
            </div>
            <PetitionEvidence p={petition} />
          </div>
        ) : (
          <div className="campaign-feature no-campaign">
            <Megaphone size={23} />
            <h3>
              {siteId
                ? "No petition for this website yet"
                : "Find petitions for your watchlist"}
            </h3>
            <p>
              Follow a public petition repository or start a petition from a
              tracked agreement.
            </p>
            {tracked.length === 1 && (
              <button
                className="text-action"
                onClick={() => open({ kind: "agreement", id: tracked[0].id })}
              >
                Open agreement <ArrowRight size={15} />
              </button>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
