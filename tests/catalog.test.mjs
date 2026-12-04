import test from "node:test";
import assert from "node:assert/strict";
import { github } from "../src/github.js";
import {
  repoList,
  issueRef,
  parseCatalog,
  readIssue,
  issueBody,
  encodeText,
  githubIssueDraft,
  followedPetitions,
} from "../src/catalog.js";
import { termsKey, version } from "../src/model.js";

const p = {
  id: "stable-id",
  key: "a".repeat(64),
  title: "Remove this clause",
  scope: "terms",
  service: "Acme",
  source: "https://acme.test/terms",
  ask: "Change the policy — please.",
  after: "A clause to challenge.",
  goal: 20,
};
const native = {
  number: 1,
  state: "open",
  body: issueBody(p),
  title: p.title,
  created_at: "2026-01-01T12:00:00.000Z",
  html_url: "https://github.com/mine/petitions/issues/1",
  reactions: { "+1": 7 },
};
const json = (value, status = 200) =>
  new Response(JSON.stringify(value), {
    status,
    headers: { "Content-Type": "application/json" },
  });
function fake(handler) {
  return github(async (url, opts) => {
    const u = new URL(url);
    assert.equal(u.origin, "https://api.github.com");
    assert.equal(opts.redirect, "error");
    assert.equal(opts.headers.Authorization, undefined);
    assert.equal(opts.method, "GET");
    return handler(
      u.pathname,
      u.searchParams,
      opts.method,
      opts.body && JSON.parse(opts.body),
    );
  });
}

test("catalog input only accepts GitHub repositories and issue links", () => {
  assert.deepEqual(
    repoList("https://github.com/Mine/Petitions.git\nmine/petitions"),
    ["mine/petitions"],
  );
  for (const v of [
    "https://bad.test/org/r",
    "owner/..",
    "org/repo?ref=hostile",
    "org/r/../../secrets",
  ])
    assert.throws(() => repoList(v));
  assert.throws(() => issueRef("https://github.com.evil.test/x/y/issues/1"));
  assert.throws(() => parseCatalog('{"version":2,"issues":[]}'));
  assert.equal(readIssue({ ...native, state: "closed" }), null);
});
test("first snapshot is a valid petition subject, with its own versioned key", async () => {
  const v = await version("An existing clause.");
  assert.equal(
    await termsKey({ url: p.source, versions: [v] }),
    await termsKey({ url: p.source }, v),
  );
  assert.notEqual(
    await termsKey({ url: p.source }, v),
    await termsKey({ url: p.source }, await version("Changed clause.")),
  );
  const read = readIssue(native);
  assert.equal(read.scope, "terms");
  assert.equal(read.before, "");
  assert.equal(read.after, p.after);
  assert.equal(read.ask, p.ask);
});
test("GitHub issue drafts open a prefilled page or preserve a long body for copying", () => {
  const draft = githubIssueDraft("mine/petitions", p);
  const url = new URL(draft.url);
  assert.equal(url.pathname, "/mine/petitions/issues/new");
  assert.equal(url.searchParams.get("body"), issueBody(p));
  assert.equal(url.searchParams.get("title"), p.title);
  assert.equal(url.searchParams.get("labels"), "fineprint-petition");
  const long = githubIssueDraft("mine/petitions", {
    ...p,
    ask: "日".repeat(2200),
  });
  assert.equal(long.needsPaste, true);
  assert.equal(new URL(long.url).searchParams.has("body"), false);
  assert(long.body.includes("日".repeat(2200)));
});
test("a curated reference resolves to the canonical campaign and matches aliases locally", async () => {
  const other = {
    ...native,
    html_url: "https://github.com/other/catalog/issues/2",
    body: issueBody({ ...p, source: "https://different.test/terms" }),
  };
  const g = fake((path) => {
    if (path.endsWith("/contents/fineprint/petitions.json"))
      return json({
        type: "file",
        encoding: "base64",
        content: encodeText(
          JSON.stringify({
            version: 1,
            issues: [native.html_url, native.html_url],
          }),
        ),
      });
    if (path.endsWith("/issues/1")) return json(native);
    return json([other]);
  });
  const cache = await g.feed("other/catalog");
  assert.equal(cache.items.length, 2);
  const result = followedPetitions({
    settings: { followedRepos: ["other/catalog", "mine/petitions"] },
    agreements: [
      { url: "https://current.test/terms", aliases: [p.source], versions: [] },
    ],
    catalogs: { "other/catalog": cache, "mine/petitions": cache },
  });
  assert.deepEqual(
    result.map((x) => x.url),
    [native.html_url],
  );
});
test("GitHub editor proposal preserves the target branch and existing catalog entries", async () => {
  const original = {
    version: 1,
    issues: ["https://github.com/example/petitions/issues/2"],
    description: "Preserve other fields",
  };
  const g = fake((path) => {
    if (path === "/repos/curator/list")
      return json({ default_branch: "trunk" });
    if (path.endsWith("/contents/fineprint/petitions.json"))
      return json({
        sha: "file-sha",
        encoding: "base64",
        type: "file",
        content: encodeText(JSON.stringify(original)),
      });
    assert.fail(path);
  });
  const draft = await g.webProposal("curator/list", readIssue(native));
  assert.deepEqual(JSON.parse(draft.text), {
    ...original,
    issues: [...original.issues, native.html_url],
  });
  assert.match(draft.url, /\/edit\/trunk\/fineprint\/petitions.json$/);
});
