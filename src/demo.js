import { emptyState, version, now, changeKey, changesOf } from "./model.js";

export const examples = [
  [
    "Orbit Drive",
    "orbitdrive",
    "Storage and backup",
    "You decide who has access to files in your account.",
    "We may share account activity data with advertising partners.",
  ],
  [
    "Forma Studio",
    "formastudio",
    "Design tools",
    "You may bring a dispute in your local court.",
    "Disputes must be resolved through individual binding arbitration.",
  ],
  [
    "Relay Music",
    "relaymusic",
    "Music streaming",
    "Your subscription renews monthly at the listed price.",
    "We will give you 30 days of notice before changing your renewal fee.",
  ],
  ["Notefield", "notefield", "Productivity"],
  ["Prism Mail", "prismmail", "Email"],
  ["Gather", "gather", "Community"],
  ["Fieldwork", "fieldwork", "Project management"],
  ["Canvas Bay", "canvasbay", "Creative tools"],
  ["Tandem", "tandem", "Collaboration"],
];
const base =
  "These terms describe how you can use the service, manage your account, and contact support with questions about this agreement.";
function daysAgo(n) {
  const d = new Date();
  d.setDate(d.getDate() - n);
  return d.toISOString();
}
export async function exampleAgreement(index, initial = false) {
  const [name, slug, category, before, after] = examples[index],
    added = initial ? daysAgo(20 + index) : now();
  const versions = [
    await version(
      base +
        "\n" +
        (before ||
          "You may close your account and request a copy of your content at any time."),
      added,
    ),
  ];
  if (initial && after)
    versions.push({
      ...(await version(base + "\n" + after, daysAgo(index + 1))),
      reviewed: index === 2,
    });
  return {
    id: slug,
    name,
    category,
    url: "https://" + slug + ".example/terms",
    added,
    checked: daysAgo(0),
    versions,
    mark: index,
  };
}
export async function seed() {
  const state = emptyState();
  state.agreements = await Promise.all(
    examples.slice(0, 6).map((_, i) => exampleAgreement(i, true)),
  );
  const changes = changesOf(state);
  for (const [i, title, ask, count, goal] of [
    [
      0,
      "Keep personal files out of ad targeting",
      "Ask Orbit Drive to make advertising data sharing opt-in and give users a way to withdraw consent.",
      342,
      500,
    ],
    [
      1,
      "Restore a choice in dispute resolution",
      "Ask Forma Studio to offer an accessible opt-out from mandatory arbitration.",
      126,
      250,
    ],
  ]) {
    const c = changes[i];
    state.petitions.push({
      id: "example-" + i,
      key: await changeKey(c),
      service: c.agreement.name,
      source: c.agreement.url,
      title,
      ask,
      count,
      goal,
      before: c.before.text.split("\n").at(-1),
      after: c.after.text.split("\n").at(-1),
      date: daysAgo(i + 1),
      example: true,
    });
  }
  return state;
}
