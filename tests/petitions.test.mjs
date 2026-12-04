import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { makeServer } from "../server/service.mjs";

test("petitions survive restarts, deduplicate retries and count signatures per petition", async (t) => {
  const dir = await mkdtemp(join(tmpdir(), "fineprint-test-"));
  let server, base;
  async function start() {
    server = makeServer({ database: join(dir, "test.sqlite"), root: dir });
    await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
    base = "http://127.0.0.1:" + server.address().port;
  }
  const stop = () => new Promise((resolve) => server.close(resolve));
  t.after(async () => {
    await stop();
    await rm(dir, { recursive: true, force: true });
  });
  await start();
  const post = (path, body) =>
    fetch(base + path, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
  const data = {
    requestId: randomUUID(),
    key: "a".repeat(64),
    service: "Fixture",
    title: "Restore the original clause",
    ask: "Keep the opt-in requirement.",
    source: "https://service.example/terms",
    goal: 10,
    before: "Original text",
    after: "Revised text",
  };
  const path = "/api/petitions",
    first = await post(path, data);
  assert.equal(first.status, 201);
  const p = await first.json();
  assert.equal(p.count, 0);
  assert.equal((await post(path, data)).status, 200);
  assert.equal(
    (await post(path, { ...data, ask: "A different demand" })).status,
    409,
  );
  const route = path + "/" + p.id + "/sign";
  assert.equal((await post(route, { email: "invalid" })).status, 400);
  await Promise.all(
    ["person@example.test", "PERSON@example.test", "second@example.test"].map(
      (email) => post(route, { email }),
    ),
  );
  const stored = await (await fetch(base + path + "/" + p.id)).json();
  assert.equal(stored.count, 2);
  assert(!JSON.stringify(stored).includes("@"));
  await stop();
  await start();
  assert.equal(
    (await (await post(route, { email: "person@example.test" })).json()).count,
    2,
  );
  const list = await (await fetch(base + path + "?change=" + data.key)).json();
  assert.equal(list.length, 1);
  assert.equal(list[0].id, p.id);
  const standingData = {
    ...data,
    requestId: randomUUID(),
    key: "c".repeat(64),
    scope: "terms",
    contactEmail: "legal@example.test",
    before: "",
    after: "A clause from the first saved agreement.",
    snapshotHash: "d".repeat(64),
    snapshotDate: "2026-12-01T00:00:00.000Z",
  };
  const standingResponse = await post(path, standingData);
  assert.equal(standingResponse.status, 201);
  const standing = await standingResponse.json();
  assert.equal(standing.scope, "terms");
  assert.equal(standing.contactEmail, standingData.contactEmail);
  assert.equal(
    (await post(path, { ...standingData, contactEmail: "" })).status,
    409,
  );
  assert.equal(
    (
      await post(path, {
        ...standingData,
        contactEmail: "A@b.test?cc=evil@b.test",
      })
    ).status,
    400,
  );
  assert.equal(standing.before, "");
  assert.equal(standing.snapshotHash, standingData.snapshotHash);
  assert.equal(
    (
      await (
        await post(path + "/" + standing.id + "/sign", {
          email: "reader@example.test",
        })
      ).json()
    ).count,
    1,
  );
  assert.equal(
    (await (await fetch(base + path + "?change=" + standing.key)).json())[0]
      .after,
    standingData.after,
  );
  const another = await (
    await post(path, {
      ...data,
      requestId: randomUUID(),
      title: "Another proposed remedy",
    })
  ).json();
  assert.equal(
    (
      await (
        await post(path + "/" + another.id + "/sign", {
          email: "person@example.test",
        })
      ).json()
    ).count,
    1,
  );
  assert.equal(
    (await post(path, { ...data, source: "file:///private" })).status,
    400,
  );
  assert.equal(
    (
      await fetch(base + route, {
        method: "POST",
        headers: {
          Origin: "https://unrelated.example",
          "Content-Type": "application/json",
        },
        body: "{}",
      })
    ).status,
    403,
  );
});
