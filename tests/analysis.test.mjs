import test from "node:test";
import assert from "node:assert/strict";
import { analysisPrompt, chatLink } from "../src/analysis.js";
test("both chat links carry the same correctly encoded policy excerpts", () => {
  const prompt = analysisPrompt("A&B", {
    added: ["New? #5 & 6 + 日本語"],
    removed: ["Earlier wording"],
  });
  for (const name of ["ChatGPT", "Claude"]) {
    const link = chatLink(name, prompt);
    assert.equal(link.prefilled, true);
    assert.equal(new URL(link.href).searchParams.get("q"), prompt);
  }
});
test("long source excerpts have explicit truncation and a clean new-chat URL", () => {
  const prompt = analysisPrompt("Example", {
    added: ["文".repeat(10000)],
    removed: [],
  });
  assert.match(prompt, /Excerpt truncated/);
  assert.match(prompt, /No wording on this side/);
  assert.deepEqual(chatLink("Claude", prompt), {
    href: "https://claude.ai/new",
    prefilled: false,
  });
});
