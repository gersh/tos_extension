import { defaultRepository } from "./catalog.js";
import { diffArrays } from "diff";

export const defaultSettings = {
  repositoryDefaultsVersion: 1,
  followedRepos: [defaultRepository],
  publishRepo: defaultRepository,
  autoTrack: true,
  notifications: true,
  modelPort: 0,
  modelId: "",
  server: "http://127.0.0.1:4173",
};
export function restoreSettings(saved = {}) {
  const settings = { ...defaultSettings, ...saved };
  // Earlier builds saved their private catalog as an ordinary preference.
  if (
    saved.repositoryDefaultsVersion === undefined &&
    defaultRepository === "gersh/tos_petitions" &&
    saved.followedRepos?.length === 1 &&
    saved.followedRepos[0] === "gersh/tos_extension"
  ) {
    settings.followedRepos = [defaultRepository];
    if (!saved.publishRepo) settings.publishRepo = defaultRepository;
  }
  return settings;
}
export const emptyState = () => ({
  agreements: [],
  candidates: [],
  petitions: [],
  settings: { ...defaultSettings },
});
export const now = () => new Date().toISOString();

export function termsUrl(input) {
  let url;
  try {
    url = new URL(input);
  } catch {
    throw new Error(
      "Enter a full terms URL starting with https:// or http://.",
    );
  }
  if (
    !["http:", "https:"].includes(url.protocol) ||
    url.username ||
    url.password
  )
    throw new Error("Use a public HTTP or HTTPS link without login details.");
  url.hash = "";
  return url.href;
}
export function serverOrigin(value) {
  const url = new URL(termsUrl(value));
  if (
    url.protocol !== "https:" &&
    !["localhost", "127.0.0.1", "[::1]"].includes(url.hostname)
  )
    throw new Error("Use HTTPS for a remote petition server.");
  return url.origin;
}
export function hostPattern(input) {
  const url = new URL(termsUrl(input));
  return url.protocol + "//" + url.hostname + "/*";
}
export async function hash(text) {
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(text),
  );
  return Array.from(new Uint8Array(digest), (n) =>
    n.toString(16).padStart(2, "0"),
  ).join("");
}
export async function version(text, date = now()) {
  return { text, date, hash: await hash(text), reviewed: false };
}
export function edits(before, after) {
  const oldLines = before.split("\n"),
    newLines = after.split("\n");
  const parts = diffArrays(oldLines, newLines, { timeout: 200 });
  if (!parts) return { removed: oldLines, added: newLines };
  return {
    removed: parts.filter((p) => p.removed).flatMap((p) => p.value),
    added: parts.filter((p) => p.added).flatMap((p) => p.value),
  };
}
export function topic(before, after) {
  const { added, removed } = edits(before, after);
  const sample = [...added, ...removed].join(" ");
  const topics = [
    [/arbitrat|class.action|dispute/i, "Dispute resolution", "coral"],
    [
      /data|privacy|third.part(y|ies)|personal information/i,
      "Data privacy",
      "violet",
    ],
    [/billing|payment|renew|refund|fee/i, "Billing", "amber"],
    [/license|ownership|your content/i, "Content rights", "blue"],
  ];
  const match = topics.find(([re]) => re.test(sample));
  return {
    label: match?.[1] || "General terms",
    color: match?.[2] || "slate",
    excerpt: (
      added.find((line) => line.length > 28) ||
      removed.find((line) => line.length > 28) ||
      added[0] ||
      removed[0] ||
      ""
    ).slice(0, 180),
  };
}
export function changesOf(state) {
  return state.agreements
    .flatMap((a) =>
      a.versions.slice(1).map((v, i) => ({
        id: a.id + ":" + (i + 1),
        agreement: a,
        before: a.versions[i],
        after: v,
        topic: topic(a.versions[i].text, v.text),
      })),
    )
    .sort((a, b) => b.after.date.localeCompare(a.after.date));
}
export const changeKey = (c) =>
  hash(
    [
      c.after.sourceUrl || c.agreement.keyUrl || c.agreement.url,
      c.before.hash,
      c.after.hash,
    ].join("\n"),
  );

export const termsKey = (a, v = a.versions.at(-1)) =>
  hash(["terms", v.sourceUrl || a.url, v.hash].join("\n"));
