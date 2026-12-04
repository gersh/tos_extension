import { emptyState, version, now, changeKey, termsKey } from "./model.js";
import { petitions, sites } from "../docs/inbox-data.js";

export const publicDemo = "https://gersh.github.io/tos_extension/";
export const sampleCampaign = (p) =>
  petitions.find(
    (row) =>
      (p.example && p.id === "sample-" + row.id) ||
      p.url === "https://github.com/gersh/tos_petitions/issues/" + row.issue,
  );
export const campaignPage = (p) => {
  const campaign = sampleCampaign(p);
  return campaign && publicDemo + "#" + campaign.id;
};
export function signPracticePetition(state, id) {
  const item = state.petitions.find((p) => p.id === id);
  if (!item) throw new Error("This practice petition is no longer available.");
  if (!item.signed) {
    item.count++;
    item.signed = true;
  }
  return { ...item };
}
export const examples = [
  ...sites.map((site) => [site.name, site.id]),
  ["Fieldwork", "fieldwork"],
  ["Tandem", "tandem"],
];
function daysAgo(n) {
  const d = new Date();
  d.setDate(d.getDate() - n);
  return d.toISOString();
}
export async function exampleAgreement(index, initial = false) {
  const [name, id] = examples[index],
    site = sites[index];
  const entries = petitions.filter((p) => p.site === id);
  const revision = entries.find((p) => p.previous);
  const clauses = entries.filter((p) => !p.previous).map((p) => p.updated);
  const url = site
    ? new URL(site.terms, publicDemo).href
    : "https://" + id + ".example/terms";
  const added = initial ? daysAgo(22 + index) : now();
  const text = (clause) =>
    [name + " · Sample workspace excerpts", ...clauses, clause]
      .filter(Boolean)
      .join("\n");
  const first = await version(
    text(
      revision?.previous ||
        (clauses.length
          ? ""
          : "You can manage your account and request a copy of your content."),
    ),
    added,
  );
  first.sourceUrl = revision
    ? new URL(revision.previousSource, publicDemo).href
    : url;
  const versions = [first];
  if (initial && revision)
    versions.push({
      ...(await version(
        text(revision.updated),
        daysAgo({ cedar: 1, relay: 2, forma: 3 }[id]),
      )),
      reviewed: id === "forma",
      sourceUrl: url,
    });
  return {
    id,
    name,
    url,
    added,
    checked: daysAgo(0),
    versions,
    mark: index % 7,
  };
}
export async function seed() {
  const state = emptyState();
  state.agreements = await Promise.all(
    sites.map((_, i) => exampleAgreement(i, true)),
  );
  const counts = {
    "cedar-privacy": 17,
    "clarity-refunds": 12,
    "relay-renewal": 9,
    "github-export": 8,
    "forma-arbitration": 14,
    "cedar-export": 6,
  };
  const ordered = [...petitions].sort(
    (a, b) =>
      Number(b.id === "cedar-privacy") - Number(a.id === "cedar-privacy"),
  );
  for (const campaign of ordered) {
    const a = state.agreements.find((site) => site.id === campaign.site);
    const snapshot =
      campaign.id === "cedar-export" ? a.versions[0] : a.versions.at(-1);
    const scope = campaign.previous ? "change" : "terms";
    state.petitions.push({
      id: "sample-" + campaign.id,
      service: a.name,
      scope,
      title: campaign.title,
      ask: campaign.ask,
      before: campaign.previous || "",
      after: campaign.updated,
      proposed: campaign.proposed,
      subject: campaign.subject,
      source: snapshot.sourceUrl,
      snapshotDate: snapshot.date,
      date: snapshot.date,
      key:
        scope === "terms"
          ? await termsKey(a, snapshot)
          : await changeKey({
              agreement: a,
              before: a.versions[0],
              after: snapshot,
            }),
      example: true,
      count: counts[campaign.id],
      goal: campaign.goal,
    });
  }
  return state;
}
