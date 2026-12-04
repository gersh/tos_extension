import test from "node:test";
import assert from "node:assert/strict";
import { analysisPrompt, chatLink, petitionPrompt } from "../src/analysis.js";
test("both chat links carry the same correctly encoded policy excerpts", () => {
  const prompt = analysisPrompt("A&B", {
    added: ["New? #5 & 6 + 日本語"],
    removed: ["Earlier wording"],
  });
  for (const name of ["ChatGPT", "Claude"]) {
    const link = chatLink(name, prompt);
    assert.equal(link.prefilled, true);
    assert.equal(
      new URL(link.href).searchParams.get(name === "Claude" ? "q" : "prompt"),
      prompt,
    );
  }
});
test("petition drafting uses the selected snapshot and centers a clause even near the end of long terms", () => {
  const clause = "Account content may be archived after 60 days.";
  const snapshot = {
    date: "2026-01-31",
    text: "Intro ".repeat(4500) + clause + " Contact us.",
  };
  const options = {
    service: "Example",
    source: "https://example.test/terms",
    snapshot,
    quote: "",
    title: "",
    ask: "",
  };
  const initial = petitionPrompt(options);
  assert.match(initial, /Excerpt truncated/);
  assert.equal(chatLink("ChatGPT", initial).prefilled, false);
  const evidence = (opts) =>
    JSON.parse(
      petitionPrompt({ ...options, ...opts })
        .split("\n\n")
        .at(-1),
    );
  const focused = evidence({ quote: clause, ask: "Give notice first." });
  assert.equal(focused.selectedClause, clause);
  assert(focused.context.endsWith(clause + " Contact us."));
  assert.equal(focused.draftRequest, "Give notice first.");
  assert.equal(focused.snapshotDate, snapshot.date);
  assert.equal(focused.source, options.source);
  assert.equal(evidence({ quote: "Missing clause" }).selectedClause, undefined);
  const change = evidence({
    delta: { removed: ["Previous"], added: ["Updated"] },
  });
  assert.equal(change.previous, "Previous");
  assert.equal(change.updated, "Updated");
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
