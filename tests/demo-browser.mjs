import assert from "node:assert/strict";
import { mkdir, mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { chromium } from "playwright-core";
import { makeServer } from "../server/service.mjs";
import {
  makeSampleSite,
  originalClause,
  revisedClause,
} from "../server/sample-site.mjs";

// --live rehearses against the two local demo services and leaves the petition available.
const live = process.argv.includes("--live");
const profile = await mkdtemp(join(tmpdir(), "fineprint-rehearsal-"));
const extension = resolve("dist");
const executablePath = process.env.TEST_CHROME || chromium.executablePath();
const servers = [];
let ctx, reader;
async function listen(server) {
  await new Promise((resolve, reject) =>
    server.once("error", reject).listen(0, "127.0.0.1", resolve),
  );
  servers.push(server);
  return "http://127.0.0.1:" + server.address().port;
}
async function capture(page, stage) {
  const dest = process.env.FINEPRINT_DEMO_FRAMES;
  if (!dest) return;
  await mkdir(dest, { recursive: true });
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({
    path: join(dest, stage + ".png"),
    animations: "disabled",
  });
}
const title = "Keep Cedar Notes activity private by default";
const ask =
  "Ask members for permission before sharing notebook activity with advertising partners. Let members withdraw that permission in their account settings.";
try {
  const home = live ? "http://127.0.0.1:4174" : await listen(makeSampleSite());
  const service = live
    ? "http://127.0.0.1:4173"
    : await listen(
        makeServer({
          root: extension,
          database: ":memory:",
        }),
      );
  ctx = await chromium.launchPersistentContext(profile, {
    executablePath,
    headless: true,
    viewport: { width: 1280, height: 800 },
    args: [
      "--disable-extensions-except=" + extension,
      "--load-extension=" + extension,
    ],
  });
  const worker =
    ctx.serviceWorkers()[0] || (await ctx.waitForEvent("serviceworker"));
  const dash = await ctx.newPage();
  await dash.goto(new URL("index.html", worker.url()).href);
  await dash.getByRole("button", { name: "Settings", exact: true }).click();
  await dash.getByLabel(/^Petition server/).fill(service);
  await dash.getByRole("button", { name: "Save settings" }).click();
  await dash.getByRole("dialog").waitFor({ state: "hidden" });

  const tab = await ctx.newPage();
  const errors = [];
  dash.on("pageerror", (error) => errors.push(error.message));
  await tab.goto(home);
  await tab.getByRole("button", { name: "Publish revised terms" }).waitFor();
  await capture(tab, "01-signup");
  await tab.getByRole("button", { name: "Create account" }).click();
  await dash.getByRole("button", { name: "Agreements", exact: true }).click();
  await dash
    .locator(".agreement-row")
    .filter({ hasText: "Cedar Notes" })
    .click();
  await dash.getByText("Signup detected", { exact: true }).waitFor();
  assert.equal(
    await dash
      .getByRole("link", { name: "Open original terms" })
      .getAttribute("href"),
    home + "/terms",
  );
  await dash.getByText("Initial snapshot", { exact: false }).click();
  assert(
    (await dash.locator("details[open]").innerText()).includes(originalClause),
  );
  await capture(dash, "02-snapshot");

  await tab.getByRole("button", { name: "Publish revised terms" }).click();
  await tab.getByRole("button", { name: "Restore original terms" }).waitFor();
  await dash.getByRole("button", { name: "Check now" }).click();
  await dash.locator(".change-row").filter({ hasText: "Cedar Notes" }).click();
  await dash.getByText(originalClause, { exact: true }).waitFor();
  await dash.getByText(revisedClause, { exact: true }).waitFor();
  await capture(dash, "03-revision");
  await dash
    .getByRole("button", { name: "Start petition", exact: true })
    .click();
  await dash.getByLabel("Petition title").fill(title);
  await dash.getByLabel("Requested action").fill(ask);
  await dash.getByLabel("Supporter goal").fill("25");
  await dash.getByLabel("Publish to").selectOption("server");
  assert.equal(
    await dash.getByLabel("Service contact email").inputValue(),
    "legal@cedarnotes.example",
  );
  for (const [name, param] of [
    ["ChatGPT", "prompt"],
    ["Claude", "q"],
  ]) {
    const href = await dash
      .getByRole("link", { name: "Draft with " + name })
      .getAttribute("href");
    const prompt = new URL(href).searchParams.get(param);
    assert(
      prompt?.includes(originalClause) &&
        prompt.includes(revisedClause) &&
        prompt.includes(title),
    );
  }
  await dash
    .getByRole("heading", { name: "Get help writing your petition" })
    .scrollIntoViewIfNeeded();
  await capture(dash, "04-compose");
  await dash.getByRole("button", { name: "Publish petition" }).click();
  const share = dash.getByRole("link", { name: "Open shareable page" });
  await share.waitFor();
  const url = await share.getAttribute("href");
  assert.equal(new URL(url).origin, service);

  reader = await chromium.launch({ executablePath });
  const publicPage = await reader.newPage({
    viewport: { width: 1280, height: 800 },
  });
  publicPage.on("pageerror", (error) => errors.push(error.message));
  await publicPage.goto(url);
  await publicPage.getByRole("heading", { name: title }).waitFor();
  await publicPage.getByText("Compare the terms", { exact: true }).click();
  await publicPage.getByText(originalClause, { exact: true }).waitFor();
  await publicPage.getByText(revisedClause, { exact: true }).waitFor();
  const mail = new URL(
    await publicPage
      .getByRole("link", { name: "Draft email to legal@cedarnotes.example" })
      .getAttribute("href"),
  );
  assert.equal(mail.protocol, "mailto:");
  assert.equal(mail.searchParams.get("subject"), title);
  for (const value of [ask, home + "/terms", url])
    assert(mail.searchParams.get("body").includes(value));
  await publicPage.getByText("Compare the terms", { exact: true }).click();
  await capture(publicPage, "05-petition");
  for (const email of [
    "demo-supporter@example.test",
    "DEMO-SUPPORTER@example.test",
  ]) {
    await publicPage.getByLabel("Email address").fill(email);
    await publicPage.getByRole("button", { name: "Sign petition" }).click();
    await publicPage
      .getByText("Your signature is recorded.", { exact: true })
      .waitFor();
    assert.equal(
      await publicPage.getByRole("progressbar").getAttribute("value"),
      "1",
    );
    await publicPage.getByText("1 signature", { exact: true }).waitFor();
    if (email === "demo-supporter@example.test")
      await capture(publicPage, "06-supported");
    await publicPage.reload();
  }
  await publicPage.getByText("Compare the terms", { exact: true }).click();
  await dash.reload();
  await dash.getByRole("button", { name: "Petitions", exact: true }).click();
  await dash.getByRole("heading", { name: title }).waitFor();
  await dash
    .locator(".petition-summary")
    .filter({ hasText: title })
    .getByRole("button")
    .click();
  await dash.waitForFunction(
    () => document.querySelector("dialog progress")?.value === 1,
  );
  const stored = await (
    await fetch(service + "/api/petitions/" + url.split("/").at(-1))
  ).json();
  assert.equal(stored.scope, "change");
  assert.equal(stored.after, revisedClause);
  assert.equal(stored.before, originalClause);
  assert.equal(stored.count, 1);
  assert.deepEqual(errors, []);
  console.log(
    "Captured signup, followed the terms redirect, reviewed the revision, verified both chat prompts, published through the real server, checked the email draft, and verified one signature after reload and a duplicate submission.",
  );
  console.log("Petition:", url);
  if (live) {
    await tab.getByRole("button", { name: "Restore original terms" }).click();
    await tab.getByRole("button", { name: "Publish revised terms" }).waitFor();
  }
} finally {
  await reader?.close();
  await ctx?.close();
  for (const server of servers) {
    await new Promise((resolve) => {
      server.close(resolve);
      server.closeAllConnections();
    });
  }
  await rm(profile, { recursive: true, force: true });
}
