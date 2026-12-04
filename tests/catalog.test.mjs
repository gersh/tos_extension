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
  decodeText,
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
  return github("session-only", async (url, opts) => {
    const u = new URL(url);
    assert.equal(u.origin, "https://api.github.com");
    assert.equal(opts.redirect, "error");
    assert.equal(opts.headers.Authorization, "Bearer session-only");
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
test("publishing creates one labeled issue and reuses it on retry", async () => {
  const rows = [];
  let label = false;
  const g = fake((path, params, method, body) => {
    if (path === "/repos/mine/petitions")
      return json({ has_issues: true, permissions: { push: true } });
    if (path.endsWith("/labels/fineprint-petition"))
      return json({}, label ? 200 : 404);
    if (path.endsWith("/labels")) {
      label = true;
      return json({}, 201);
    }
    if (path.endsWith("/issues") && method === "GET") return json(rows);
    if (path.endsWith("/issues") && method === "POST") {
      assert.deepEqual(body.labels, ["fineprint-petition"]);
      rows.push({ ...native, ...body });
      return json(rows[0], 201);
    }
    assert.fail(path);
  });
  assert.equal((await g.publish("mine/petitions", p)).url, native.html_url);
  assert.equal((await g.publish("mine/petitions", p)).count, 7);
  assert.equal(rows.length, 1);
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
test("a cross-owner inclusion PR changes only the catalog in a fork and retries reuse the PR", async () => {
  let branch, content, pr;
  const original = {
    version: 1,
    issues: ["https://github.com/example/petitions/issues/2"],
    description: "Preserve other fields",
  };
  const g = fake((path, params, method, b) => {
    if (path === "/user") return json({ login: "me" });
    if (path === "/repos/curator/list")
      return json({
        name: "list",
        default_branch: "trunk",
        permissions: { push: false },
      });
    if (path === "/repos/me/list")
      return json({ fork: true, parent: { full_name: "curator/list" } });
    if (path.endsWith("/commits/trunk")) return json({ sha: "base" });
    if (path === "/repos/curator/list/contents/fineprint/petitions.json")
      return json({
        sha: "file-sha",
        encoding: "base64",
        type: "file",
        content: encodeText(JSON.stringify(original)),
      });
    if (path.endsWith("/pulls") && method === "GET")
      return json(pr ? [pr] : []);
    if (path.includes("/git/ref/heads/"))
      return branch ? json(branch) : json({}, 404);
    if (path === "/repos/me/list/git/refs") {
      assert.equal(b.sha, "base");
      branch = { object: { sha: "base" } };
      return json(branch, 201);
    }
    if (path === "/repos/me/list/contents/fineprint/petitions.json") {
      assert(b.branch.startsWith("fineprint/include-"));
      assert.equal(b.sha, "file-sha");
      content = JSON.parse(decodeText(b.content));
      return json({}, 201);
    }
    if (path === "/repos/curator/list/pulls" && method === "POST") {
      assert(b.head.startsWith("me:fineprint/"));
      assert.equal(b.base, "trunk");
      pr = { html_url: "https://github.com/curator/list/pull/3" };
      return json(pr, 201);
    }
    assert.fail(method + " " + path);
  });
  const originalPetition = readIssue(native);
  const a = await g.propose("curator/list", originalPetition);
  const b = await g.propose("curator/list", originalPetition);
  assert.deepEqual(a, b);
  assert.deepEqual(content, {
    ...original,
    issues: [...original.issues, native.html_url],
  });
  const manual = await g.webProposal("curator/list", originalPetition);
  assert.deepEqual(JSON.parse(manual.text), content);
  assert.match(manual.url, /\/edit\/trunk\/fineprint\/petitions.json$/);
});
