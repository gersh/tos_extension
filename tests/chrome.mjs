import assert from "node:assert/strict";
import { createServer } from "node:http";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { checkPetitionWorkflow } from "./petition-browser.mjs";
import { chromium } from "playwright-core";

const dir = await mkdtemp(path.join(tmpdir(), "fineprint-chrome-")),
  extension = path.resolve("dist");
const first =
  "We keep your account activity private and use it only to provide this service.";
const second =
  "We may share account activity with advertisers unless you disable this option.";
let wording = first,
  broken = false,
  advertised = "/go";
const fixture = createServer((req, res) => {
  const port = fixture.address().port;
  if (req.url === "/signup") {
    res.setHeader("Content-Type", "text/html");
    return res.end(
      '<form action="/other"><a href="/go">Terms of Service</a><button>Create account</button></form>',
    );
  }
  if (req.url === "/go") {
    res.writeHead(302, { location: "http://localhost:" + port + "/meta" });
    return res.end();
  }
  res.setHeader("Content-Type", "text/html");
  if (req.url === "/meta")
    return res.end('<meta http-equiv="refresh" content="0;url=/terms">');
  if (req.url === "/terms" || req.url === "/new-terms") {
    if (broken) {
      res.statusCode = 503;
      return res.end("Unavailable");
    }
    return res.end(
      "<main><h1>Terms of service</h1><p>This agreement covers use of the example service and describes how users can manage their account information.</p><p>" +
        wording +
        '</p><p>For questions about these terms, <a href="mailto:terms+requests@example.test?bcc=unused@example.test">email our legal team</a>.</p></main>',
    );
  }
  if (req.url === "/loop")
    return res.end('<meta http-equiv="refresh" content="0;url=/loop">');
  if (req.url === "/" || req.url === "/visited" || req.url === "/other")
    return res.end(
      '<title>Example service</title><footer><a href="' +
        advertised +
        '">Terms of service</a></footer>',
    );
  return res.end("<title>Example service</title><p>Welcome</p>");
});
await new Promise((r) => fixture.listen(0, "127.0.0.1", r));
const home = "http://127.0.0.1:" + fixture.address().port,
  policy = "http://localhost:" + fixture.address().port + "/terms";
let ctx;
try {
  ctx = await chromium.launchPersistentContext(path.join(dir, "profile"), {
    executablePath: process.env.TEST_CHROME || chromium.executablePath(),
    headless: true,
    args: [
      "--disable-extensions-except=" + extension,
      "--load-extension=" + extension,
    ],
  });
  const worker =
    ctx.serviceWorkers()[0] || (await ctx.waitForEvent("serviceworker"));
  const base = worker.url().replace("background.js", "");
  const dash = await ctx.newPage();
  await dash.goto(base + "index.html");
  const rpc = (type, fields = {}) =>
    dash.evaluate((msg) => chrome.runtime.sendMessage(msg), {
      type,
      ...fields,
    });
  const state = async () => (await rpc("read")).data;
  async function until(fn) {
    const end = Date.now() + 12000;
    while (Date.now() < end) {
      if (await fn()) return;
      await new Promise((r) => setTimeout(r, 100));
    }
    assert.fail("Timed out waiting for " + fn.toString());
  }
  const grants = await worker.evaluate(() => chrome.permissions.getAll());
  assert(grants.permissions.includes("notifications"));
  assert(grants.origins.includes("http://*/*"));
  const tab = await ctx.newPage();
  await tab.goto(home + "/visited");
  await until(async () => (await state()).agreements.length === 1);
  const a = (await state()).agreements[0];
  assert.equal(a.url, policy);
  assert.equal(a.entryUrl, home + "/go");
  assert.equal(a.versions.length, 1);
  await checkPetitionWorkflow({ worker, dash, clause: first });
  await tab.goto(home + "/other");
  await tab.waitForLoadState("networkidle");
  assert.equal((await state()).agreements.length, 1);
  assert.equal(a.signup, null);
  await tab.goto(home + "/signup");
  await tab.waitForLoadState("networkidle");
  await tab.getByRole("button", { name: "Create account" }).click();
  await until(async () => !!(await state()).agreements[0].signup);
  const brokenResponse = await rpc("track", {
    name: "Loop",
    url: home + "/loop",
  });
  assert.match(brokenResponse.error, /redirect loop/);
  assert(
    (await rpc("logs")).data.some(
      (row) => row.event === "Followed terms redirect",
    ),
  );
  assert(
    (await rpc("logs")).data.some((row) =>
      row.detail.includes("redirect loop"),
    ),
  );
  broken = true;
  assert.equal((await rpc("check", { id: a.id })).ok, false);
  assert.equal((await state()).agreements[0].versions.length, 1);
  broken = false;
  wording = second;
  assert.equal((await rpc("check", { id: a.id })).ok, true);
  const notifications = async () =>
    (await rpc("logs")).data.filter(
      (row) => row.event === "Change notification created",
    ).length;
  assert.equal(await notifications(), 1);
  await rpc("check", { id: a.id });
  assert.equal(await notifications(), 1);
  const deep = base + "index.html?revision=" + a.id + ":1#Change%20inbox";
  await dash.goto(deep);
  await dash.getByRole("heading", { name: "Review change" }).waitFor();
  await dash.getByRole("dialog").getByText(first, { exact: true }).waitFor();
  await dash.getByRole("dialog").getByText(second, { exact: true }).waitFor();
  await dash.getByRole("button", { name: "Preview prompt" }).click();
  const prompt = await dash.getByLabel("Analysis prompt").inputValue();
  assert(prompt.includes(first) && prompt.includes(second));
  for (const [name, host] of [
    ["ChatGPT", "chatgpt.com"],
    ["Claude", "claude.ai"],
  ]) {
    await ctx.route("https://" + host + "/**", (route) =>
      route.fulfill({
        contentType: "text/html",
        body: "<title>Test chat</title>",
      }),
    );
    await dash.bringToFront();
    const link = dash.getByRole("link", { name: "Analyze in " + name });
    const href = await link.getAttribute("href");
    assert.equal(
      new URL(href).searchParams.get(name === "Claude" ? "q" : "prompt"),
      prompt,
    );
    const chatPromise = ctx.waitForEvent("page");
    await link.click();
    const chat = await chatPromise;
    await chat.waitForURL(href);
    await chat.close();
  }
  if (process.env.FINEPRINT_QA_MODEL) {
    await dash
      .getByText("Use a local model (optional)", { exact: true })
      .click();
    await dash.getByRole("button", { name: "Connect to LM Studio" }).click();
    await dash
      .locator(".analysis select, .analysis [role=alert]")
      .first()
      .waitFor();
    if (await dash.locator(".analysis [role=alert]").count())
      throw new Error(await dash.locator(".analysis [role=alert]").innerText());
    await dash
      .locator(".analysis select")
      .selectOption(process.env.FINEPRINT_QA_MODEL);
    await dash.getByRole("button", { name: "Generate local summary" }).click();
    await dash
      .locator(".analysis .snapshots, .analysis [role=alert]")
      .first()
      .waitFor({ timeout: 190000 });
    if (await dash.locator(".analysis [role=alert]").count())
      throw new Error(await dash.locator(".analysis [role=alert]").innerText());
    assert((await state()).agreements[0].versions[1].summary.text.length > 10);
    await dash.reload();
    await dash.getByText("Local model summary", { exact: true }).waitFor();
    console.log("Local LM Studio summary persisted and reopened.");
  }
  await dash
    .getByRole("button", { name: "Start petition", exact: true })
    .click();
  await dash.getByRole("button", { name: "Preview prompt" }).click();
  const revisionPrompt = await dash
    .getByLabel("Petition writing prompt")
    .inputValue();
  assert(revisionPrompt.includes(first) && revisionPrompt.includes(second));
  assert.equal(
    await dash.getByLabel("Service contact email").inputValue(),
    "terms+requests@example.test",
  );
  await dash.getByRole("button", { name: "Cancel" }).click();
  await dash.getByRole("dialog").waitFor({ state: "hidden" });
  advertised = "/new-terms";
  wording = first;
  await tab.goto(home + "/visited");
  await until(async () => (await state()).agreements[0].versions.length === 3);
  assert.equal((await state()).agreements.length, 1);
  assert.equal((await state()).agreements[0].url, home + "/new-terms");
  await until(async () => (await notifications()) === 2);
  await dash.getByRole("button", { name: "Settings", exact: true }).click();
  await dash.getByLabel("Notify me when terms change").uncheck();
  await dash.getByRole("button", { name: "Save settings" }).click();
  await dash.getByRole("dialog").waitFor({ state: "hidden" });
  wording = second;
  await rpc("check", { id: a.id });
  assert.equal((await state()).agreements[0].versions.length, 4);
  assert.equal(await notifications(), 2);
  // A site can be recorded before it publishes a discoverable terms link.
  const emptySite = createServer((_req, res) => {
    res.setHeader("Content-Type", "text/html");
    res.end("<main><h1>Welcome</h1></main>");
  });
  await new Promise((r) => emptySite.listen(0, "127.0.0.1", r));
  try {
    const origin = "http://127.0.0.1:" + emptySite.address().port;
    await tab.goto(origin + "/private/path?unneeded=1");
    await until(async () =>
      (await state()).candidates.some(
        (c) => c.site === origin && c.kind === "site",
      ),
    );
    const pending = (await state()).candidates.find((c) => c.site === origin);
    assert.equal(pending.url, "");
    assert(!JSON.stringify(pending).includes("/private/path"));
  } finally {
    await new Promise((r) => {
      emptySite.close(r);
      emptySite.closeAllConnections();
    });
  }
  await dash.goto(base + "popup.html");
  const demoLink = await dash
    .getByRole("link", { name: "Open demo inbox" })
    .getAttribute("href");
  await dash.goto(new URL(demoLink, base).href);
  await dash
    .getByRole("heading", { name: "Ask before sharing our notebook activity." })
    .waitFor();
  assert.equal(await dash.locator(".campaign-list-items button").count(), 6);
  assert.equal(await dash.locator(".watch-chips button").count(), 7);
  assert.equal(await dash.locator(".change-row").count(), 3);
  await dash.getByRole("button", { name: "Sign sample petition" }).click();
  await dash.getByRole("button", { name: "✓ Signed", exact: true }).waitFor();
  await dash.reload();
  await dash.getByRole("button", { name: "✓ Signed", exact: true }).waitFor();
  await dash
    .locator(".watch-chips")
    .getByRole("button", { name: "Clarity.fm" })
    .click();
  await dash.getByRole("heading", { name: "+ Proposed replacement" }).waitFor();
  await dash
    .locator(".watch-chips")
    .getByRole("button", { name: "Prism Mail" })
    .click();
  await dash
    .getByRole("heading", { name: "No petition for this website yet" })
    .waitFor();
  console.log(
    "Chrome checks passed for automatic discovery, cross-origin and HTML redirects, deduplication, redirect diagnostics, change notifications, review links, chat handoff, changed policy links and notification preferences.",
  );
} finally {
  await ctx?.close();
  await new Promise((r) => {
    fixture.close(r);
    fixture.closeAllConnections();
  });
  await rm(dir, { recursive: true, force: true });
}
