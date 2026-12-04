import test from "node:test";
import assert from "node:assert/strict";
import {
  termsUrl,
  hostPattern,
  serverOrigin,
  version,
  changesOf,
  changeKey,
  edits,
} from "../src/model.js";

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
