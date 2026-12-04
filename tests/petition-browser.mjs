import assert from "node:assert/strict";
import { defaultRepository, repoName } from "../src/catalog.js";

// Keep publication and PR tests in a disposable Chrome profile without writing to GitHub.
export async function checkPetitionWorkflow({ worker, dash, clause }) {
  await worker.evaluate(() => {
    const original = globalThis.fetch;
    globalThis.fetch = async (input, opts = {}) => {
      const url = new URL(input instanceof Request ? input.url : input);
      if (url.origin !== "https://api.github.com") return original(input, opts);
      if (opts.method !== "GET" || opts.headers.Authorization)
        throw Error("Unexpected GitHub write or credentials");
      const path = url.pathname;
      const json = (obj, status = 200) =>
        new Response(JSON.stringify(obj), {
          status,
          headers: { "Content-Type": "application/json" },
        });
      if (path === "/repos/test-curator/catalog")
        return json({ default_branch: "main" });
      if (
        path === "/repos/test-owner/petitions/issues/1" &&
        globalThis.sampleIssue
      )
        return json(globalThis.sampleIssue);
      if (path.endsWith("/issues")) return json([]);
      if (
        path.endsWith("/contents/fineprint/petitions.json") &&
        globalThis.curated &&
        path.includes("test-curator")
      )
        return json({
          type: "file",
          sha: "new",
          encoding: "base64",
          content: btoa(globalThis.curated),
        });
      return json({}, 404);
    };
  });
  await dash.getByRole("button", { name: "Petitions", exact: true }).click();
  await dash.getByRole("button", { name: "Manage repositories" }).click();
  const defaultRepo = repoName(
    process.env.FINEPRINT_DEFAULT_REPOSITORY || defaultRepository,
  );
  assert.equal(
    await dash.getByLabel("Repositories to follow").inputValue(),
    defaultRepo,
  );
  assert.equal(
    await dash.getByLabel("Your publishing repository").inputValue(),
    defaultRepo,
  );
  await dash.getByLabel("Repositories to follow").fill("test-curator/catalog");
  await dash
    .getByLabel("Your publishing repository")
    .fill("test-owner/petitions");
  assert.equal(await dash.getByLabel("GitHub access token").count(), 0);
  await dash.getByRole("button", { name: "Save repositories" }).click();
  await dash.getByRole("dialog").waitFor({ state: "hidden" });
  await dash.getByRole("button", { name: "Agreements", exact: true }).click();
  await dash.locator(".agreement-row").first().click();
  await dash
    .getByRole("button", { name: "Start a petition about these terms" })
    .click();
  await dash
    .getByLabel("Clause to challenge")
    .fill("This clause is not present.");
  await dash.getByLabel("Petition title").fill("Improve our current terms");
  await dash
    .getByLabel("Requested action")
    .fill("Clarify how account information is protected.");
  await dash.getByRole("button", { name: "Prepare GitHub issue" }).click();
  await dash
    .getByText("Quote the clause exactly as it appears in this saved snapshot.")
    .waitFor();
  await dash.getByLabel("Clause to challenge").fill(clause);
  await dash.getByRole("button", { name: "Preview prompt" }).click();
  const prompt = await dash.getByLabel("Petition writing prompt").inputValue();
  assert(
    prompt.includes(clause) && prompt.includes("Improve our current terms"),
  );
  for (const [provider, key] of [
    ["ChatGPT", "prompt"],
    ["Claude", "q"],
  ]) {
    const href = await dash
      .getByRole("link", { name: "Draft with " + provider })
      .getAttribute("href");
    assert.equal(new URL(href).searchParams.get(key), prompt);
  }
  assert(!prompt.includes("fixture-token"));
  const recipient = dash.getByLabel("Service contact email");
  assert.equal(await recipient.inputValue(), "terms+requests@example.test");
  await recipient.fill("");
  assert.equal(
    await dash.getByRole("link", { name: /Draft email to/ }).count(),
    0,
  );
  await recipient.fill("legal@example.test");
  const draftEmail = new URL(
    await dash
      .getByRole("link", { name: "Draft email to legal@example.test" })
      .getAttribute("href"),
  );
  assert.equal(
    draftEmail.searchParams.get("subject"),
    "Improve our current terms",
  );
  assert(draftEmail.searchParams.get("body").includes(clause));
  await dash.getByRole("button", { name: "Prepare GitHub issue" }).click();
  const link = new URL(
    await dash
      .getByRole("link", { name: "Open issue on GitHub" })
      .getAttribute("href"),
  );
  assert.equal(link.pathname, "/test-owner/petitions/issues/new");
  assert.equal(link.searchParams.get("title"), "Improve our current terms");
  const body = link.searchParams.get("body");
  assert(body.includes(clause) && body.includes("fineprint-petition:v1"));
  const published = "https://github.com/test-owner/petitions/issues/1";
  await worker.evaluate(
    ({ body, published, title }) => {
      globalThis.sampleIssue = {
        body,
        title,
        number: 1,
        state: "open",
        created_at: new Date().toISOString(),
        html_url: published,
        reactions: { "+1": 0 },
      };
    },
    { body, published, title: link.searchParams.get("title") },
  );
  await dash.getByLabel("Published issue URL").fill(published);
  await dash.getByRole("button", { name: "Save published petition" }).click();
  await dash.getByText("Clause being challenged", { exact: true }).waitFor();
  const supporterEmail = new URL(
    await dash
      .getByRole("link", { name: "Draft email to legal@example.test" })
      .getAttribute("href"),
  );
  assert(
    supporterEmail.searchParams
      .get("body")
      .includes("https://github.com/test-owner/petitions/issues/1"),
  );
  assert.match(
    await dash
      .getByRole("link", { name: "Support on GitHub" })
      .getAttribute("href"),
    /test-owner\/petitions\/issues\/1$/,
  );
  await dash
    .getByText("Propose inclusion in another repository", { exact: true })
    .click();
  await dash
    .getByLabel("Target GitHub repository")
    .fill("test-curator/catalog");
  await dash.getByRole("button", { name: "Prepare GitHub proposal" }).click();
  const editor = dash.getByRole("link", { name: "Open GitHub editor" });
  assert.match(
    await editor.getAttribute("href"),
    /github.com\/test-curator\/catalog\/new\/main/,
  );
  const catalog = await dash.getByLabel("Proposed catalog").inputValue();
  assert.deepEqual(JSON.parse(catalog).issues, [published]);
  await worker.evaluate((text) => {
    globalThis.curated = text;
  }, catalog);
  await dash.getByRole("button", { name: "Close dialog" }).click();
  await dash.getByRole("button", { name: "Petitions", exact: true }).click();
  await dash.getByRole("button", { name: "Refresh", exact: true }).click();
  await dash
    .getByRole("button", {
      name: /Improve our current terms.*test-curator\/catalog/,
    })
    .waitFor();
  console.log(
    "First-snapshot citation, token-free GitHub issue and proposal links, and relevant catalog UI passed with a simulated GitHub API.",
  );
}
