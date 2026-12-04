import { petitionEmailLink, validContactEmail } from "./contact.js";
import config from "../fineprint.config.json" with { type: "json" };

export const CATALOG_PATH = "fineprint/petitions.json";
export const LABEL = "fineprint-petition";
export const defaultRepository =
  typeof __FINEPRINT_DEFAULT_REPO__ === "string"
    ? __FINEPRINT_DEFAULT_REPO__
    : config.defaultRepository;

export function repoName(value) {
  const input = String(value || "")
    .trim()
    .replace(/^https:\/\/github\.com\//i, "")
    .replace(/\/$/, "")
    .replace(/\.git$/, "");
  if (
    !/^[a-z\d](?:[a-z\d-]{0,38})\/[a-z\d._-]{1,100}$/i.test(input) ||
    /\/(?:\.|\.\.)$/.test(input)
  )
    throw new Error("Enter a GitHub repository as owner/name.");
  return input.toLowerCase();
}
export function repoList(value) {
  const values = Array.isArray(value)
    ? value
    : String(value || "").split(/[,\s]+/);
  return [...new Set(values.filter(Boolean).map(repoName))];
}
export function issueRef(value) {
  const m =
    /^https:\/\/github\.com\/([^/]+\/[^/]+)\/issues\/([1-9]\d{0,9})\/?$/i.exec(
      value,
    );
  if (!m) throw new Error("Use a GitHub issue URL for this petition.");
  const repo = repoName(m[1]);
  return {
    repo,
    number: m[2],
    url: "https://github.com/" + repo + "/issues/" + m[2],
  };
}
export function encodeText(s) {
  return btoa(
    Array.from(new TextEncoder().encode(s), (x) => String.fromCharCode(x)).join(
      "",
    ),
  );
}
export function decodeText(s) {
  return new TextDecoder().decode(
    Uint8Array.from(atob(s), (c) => c.charCodeAt(0)),
  );
}
const marker = "<!-- fineprint-petition:v1 ";
function publicFields(p) {
  const fields = {};
  for (const [k, max] of Object.entries({
    id: 80,
    key: 64,
    service: 100,
    source: 2048,
    ask: 2400,
    after: 2400,
  })) {
    if (typeof p[k] !== "string" || !p[k].trim() || p[k].length > max)
      throw new Error("Invalid petition " + k + ".");
    fields[k] = p[k];
  }
  const source = new URL(fields.source);
  if (
    !["http:", "https:"].includes(source.protocol) ||
    source.username ||
    source.password ||
    !/^[a-f\d]{64}$/.test(p.key)
  )
    throw new Error("Invalid petition source or fingerprint.");
  fields.scope = p.scope === "terms" ? "terms" : "change";
  if (p.contactEmail) {
    if (!validContactEmail(p.contactEmail))
      throw new Error("Invalid service contact email.");
    fields.contactEmail = p.contactEmail;
  }
  fields.before =
    fields.scope === "terms" ? "" : String(p.before || "").slice(0, 2400);
  if (fields.scope === "change" && !fields.before)
    throw new Error("Missing previous wording.");
  fields.goal = Number(p.goal);
  if (
    !Number.isSafeInteger(fields.goal) ||
    fields.goal < 1 ||
    fields.goal > 1e7
  )
    throw new Error("Invalid petition goal.");
  if (p.snapshotHash) {
    if (!/^[a-f\d]{64}$/.test(p.snapshotHash))
      throw new Error("Invalid snapshot fingerprint.");
    fields.snapshotHash = p.snapshotHash;
  }
  if (p.snapshotDate) {
    if (!Number.isFinite(Date.parse(p.snapshotDate)))
      throw new Error("Invalid snapshot date.");
    fields.snapshotDate = p.snapshotDate;
  }
  return fields;
}
export function issueBody(p) {
  const fields = publicFields(p),
    quote = (s) =>
      s
        .split("\n")
        .map((line) => "> " + line)
        .join("\n");
  return [
    fields.ask,
    "## Agreement",
    fields.service + " · " + fields.source,
    ...(fields.scope === "change"
      ? ["### Previous wording", quote(fields.before), "### Updated wording"]
      : ["### Wording being challenged"]),
    quote(fields.after),
    fields.snapshotDate ? "Snapshot taken " + fields.snapshotDate : undefined,
    fields.contactEmail &&
      "[Draft email to " +
        fields.contactEmail +
        "](<" +
        petitionEmailLink({ ...fields, title: p.title }) +
        ">)",
    "Add a 👍 reaction to this issue to support the petition. Goal: " +
      fields.goal +
      " supporters.",
    marker + encodeText(JSON.stringify(fields)) + " -->",
  ]
    .filter(Boolean)
    .join("\n\n");
}
export function githubIssueDraft(repo, petition) {
  const body = issueBody(petition);
  const url = new URL("https://github.com/" + repoName(repo) + "/issues/new");
  url.searchParams.set("title", petition.title);
  url.searchParams.set("labels", LABEL);
  url.searchParams.set("body", body);
  const needsPaste = url.href.length > 7000;
  if (needsPaste) url.searchParams.delete("body");
  return { url: url.href, body, needsPaste };
}
export function readIssue(issue) {
  if (issue.pull_request || issue.state !== "open") return null;
  const encoded = issue.body?.match(
    /<!-- fineprint-petition:v1 ([A-Za-z0-9+/=]+) -->\s*$/,
  )?.[1];
  if (!encoded) return null;
  const fields = publicFields(JSON.parse(decodeText(encoded)));
  return {
    ...fields,
    kind: "github",
    url: issueRef(issue.html_url).url,
    title: String(issue.title).slice(0, 150),
    date: issue.created_at,
    count: Number(issue.reactions?.["+1"] || 0),
  };
}
export function parseCatalog(text) {
  const data = JSON.parse(text);
  if (data?.version !== 1 || !Array.isArray(data.issues))
    throw new Error("Unsupported catalog format in " + CATALOG_PATH + ".");
  return {
    ...data,
    issues: [...new Set(data.issues.map((url) => issueRef(url).url))],
  };
}
export function relevantTo(p, a) {
  return [
    a.url,
    a.keyUrl,
    a.entryUrl,
    ...(a.aliases || []),
    ...a.versions.map((v) => v.sourceUrl),
  ].includes(p.source);
}
export function followedPetitions(state) {
  const result = new Map();
  for (const repo of state.settings.followedRepos || []) {
    for (const p of state.catalogs?.[repo]?.items || []) {
      if (!result.has(p.url) && state.agreements.some((a) => relevantTo(p, a)))
        result.set(p.url, { ...p, catalog: repo });
    }
  }
  return [...result.values()].sort((a, b) => b.date.localeCompare(a.date));
}
