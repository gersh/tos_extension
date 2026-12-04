import test from "node:test";
import assert from "node:assert/strict";
import {
  emptyState,
  restoreSettings,
  termsUrl,
  hostPattern,
  serverOrigin,
  version,
  changesOf,
  changeKey,
  edits,
} from "../src/model.js";
import { defaultRepository } from "../src/catalog.js";

test("a fresh workspace follows and publishes to the configured catalog", () => {
  const { settings } = emptyState();
  assert.deepEqual(settings.followedRepos, [defaultRepository]);
  assert.equal(settings.publishRepo, defaultRepository);
});

test(
  "upgrading the official catalog preserves user-selected repositories",
  {
    skip: defaultRepository !== "gersh/tos_petitions",
  },
  () => {
    const old = { followedRepos: ["gersh/tos_extension"], publishRepo: "" };
    assert.deepEqual(restoreSettings(old), emptyState().settings);
    assert.equal(
      restoreSettings({ ...old, publishRepo: "my/petitions" }).publishRepo,
      "my/petitions",
    );
    for (const chosen of [
      [],
      ["my/petitions"],
      ["my/petitions", ...old.followedRepos],
    ]) {
      const settings = restoreSettings({ ...old, followedRepos: chosen });
      assert.deepEqual(settings.followedRepos, chosen);
      assert.equal(settings.publishRepo, "");
    }
    const reselected = { ...restoreSettings(old), ...old };
    assert.deepEqual(restoreSettings(reselected), reselected);
  },
);

test("terms links retain the policy locale and remove page fragments", () => {
  assert.equal(
    termsUrl("https://Example.org/legal?locale=fr#fees"),
    "https://example.org/legal?locale=fr",
  );
  assert.equal(
    hostPattern("http://localhost:4173/terms"),
    "http://localhost/*",
  );
  assert.throws(() => termsUrl("data:text/plain,Terms"));
  assert.throws(() => termsUrl("https://a:b@example.org/terms"));
  assert.throws(() => serverOrigin("http://remote.example"));
});
test("a rollback is a separate reviewable change with an ordered petition key", async () => {
  const text = "We keep activity data private.";
  const a = await version(text, "2026-01-01"),
    b = await version("We share activity data.", "2026-02-01"),
    c = await version(text, "2026-03-01");
  const agreement = {
    id: "a",
    name: "Example",
    url: "https://local.example/terms",
    versions: [a, b, c],
  };
  const changes = changesOf({ agreements: [agreement] });
  assert.deepEqual(
    changes.map((c) => c.id),
    ["a:2", "a:1"],
  );
  assert.equal(changes[0].topic.label, "Data privacy");
  assert.equal(a.hash, c.hash);
  assert.notEqual(await changeKey(changes[0]), await changeKey(changes[1]));
});
test("a repeated clause removed once remains visible in the comparison", () => {
  assert.deepEqual(edits("heading\nclause\nclause", "heading\nclause"), {
    added: [],
    removed: ["clause"],
  });
});
