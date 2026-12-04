import assert from "node:assert/strict";

// Keep publication and PR tests in a disposable Chrome profile without writing to GitHub.
export async function checkPetitionWorkflow({ worker, dash, clause }) {
  await worker.evaluate(() => {
    const original = globalThis.fetch,
      issues = [];
    let imported = false;
    globalThis.fetch = async (input, opts = {}) => {
      const url = new URL(input instanceof Request ? input.url : input);
      if (url.origin !== "https://api.github.com") return original(input, opts);
      const path = url.pathname,
        method = opts.method || "GET",
        data = opts.body ? JSON.parse(opts.body) : null;
      const json = (obj, status = 200) =>
        new Response(JSON.stringify(obj), {
          status,
          headers: { "Content-Type": "application/json" },
        });
      if (path === "/repos/test-owner/petitions")
        return json({ has_issues: true, permissions: { push: true } });
      if (path === "/repos/test-curator/catalog")
        return json({
          name: "catalog",
          default_branch: "main",
          permissions: { push: true },
        });
      if (path.endsWith("/issues") && method === "GET")
        return json(path.startsWith("/repos/test-owner/") ? issues : []);
      if (path.endsWith("/issues") && method === "POST") {
        if (data.labels[0] !== "fineprint-petition") return json({}, 400);
        const issue = {
          ...data,
          number: 1,
          html_url: "https://github.com/test-owner/petitions/issues/1",
          state: "open",
          created_at: new Date().toISOString(),
          reactions: { "+1": 0 },
        };
        issues.push(issue);
        return json(issue, 201);
      }
      if (path === "/repos/test-owner/petitions/issues/1")
        return json(issues[0]);
      if (path.endsWith("/labels/fineprint-petition"))
        return json({ name: "fineprint-petition" });
      if (path.endsWith("/commits/main")) return json({ sha: "target-base" });
      if (path.includes("/git/ref/heads/")) return json({}, 404);
      if (path.endsWith("/git/refs") && method === "POST")
        return json({ object: { sha: "target-base" } }, 201);
      if (path.endsWith("/contents/fineprint/petitions.json")) {
        if (method === "PUT") {
          imported = JSON.parse(atob(data.content)).issues.includes(
            issues[0].html_url,
          );
          return json({}, 201);
        }
        if (!imported || !path.includes("test-curator")) return json({}, 404);
        return json({
          type: "file",
          sha: "new",
          encoding: "base64",
          content: btoa(
            JSON.stringify({ version: 1, issues: [issues[0].html_url] }),
          ),
        });
      }
      if (path.endsWith("/pulls"))
        return method === "POST" && imported
          ? json(
              { html_url: "https://github.com/test-curator/catalog/pull/1" },
              201,
            )
          : json([]);
      return json({ message: "Unmatched fixture endpoint " + path }, 404);
    };
  });
  await dash.getByRole("button", { name: "Petitions", exact: true }).click();
  await dash.getByRole("button", { name: "Manage repositories" }).click();
  await dash.getByLabel("Repositories to follow").fill("test-curator/catalog");
  await dash
    .getByLabel("Your publishing repository")
    .fill("test-owner/petitions");
  await dash.getByLabel("GitHub access token").fill("fixture-token");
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
  await dash.getByRole("button", { name: "Publish petition" }).click();
  await dash
    .getByText("Quote the clause exactly as it appears in this saved snapshot.")
    .waitFor();
  await dash.getByLabel("Clause to challenge").fill(clause);
  await dash.getByRole("button", { name: "Publish petition" }).click();
  await dash.getByText("Clause being challenged", { exact: true }).waitFor();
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
  await dash
    .getByRole("button", { name: "Create inclusion pull request" })
    .click();
  await dash
    .getByRole("link", { name: "Open pull request on GitHub" })
    .waitFor();
  await dash.getByRole("button", { name: "Close dialog" }).click();
  await dash.getByRole("button", { name: "Petitions", exact: true }).click();
  await dash.getByRole("button", { name: "Refresh", exact: true }).click();
  await dash
    .getByRole("button", {
      name: /Improve our current terms.*test-curator\/catalog/,
    })
    .waitFor();
  console.log(
    "First-snapshot citation, GitHub publication, inclusion PR, and relevant catalog UI passed with a simulated GitHub API.",
  );
}
