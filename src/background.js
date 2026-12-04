import {
  defaultSettings,
  emptyState,
  termsUrl,
  version,
  now,
  hostPattern,
  serverOrigin,
} from "./model.js";

const storage = chrome.storage.local;
const key = "workspace.v1";
let queue = Promise.resolve();
const read = async () => (await storage.get(key))[key] || emptyState();

function update(fn) {
  const next = queue.then(async () => {
    const state = await read();
    const result = await fn(state);
    await storage.set({ [key]: state });
    const count =
      state.candidates.length +
      state.agreements.reduce(
        (sum, a) => sum + a.versions.slice(1).filter((v) => !v.reviewed).length,
        0,
      );
    await chrome.action.setBadgeText({ text: count ? String(count) : "" });
    return result;
  });
  queue = next.catch(() => {});
  return next;
}
let parserReady;
async function parse(body, plain) {
  if (!parserReady)
    parserReady = (async () => {
      if (
        !(
          await chrome.runtime.getContexts({
            contextTypes: ["OFFSCREEN_DOCUMENT"],
          })
        ).length
      )
        await chrome.offscreen.createDocument({
          url: "offscreen.html",
          reasons: ["DOM_PARSER"],
          justification:
            "Extract visible agreement text from the downloaded document.",
        });
    })().finally(() => {
      parserReady = undefined;
    });
  await parserReady;
  const response = await chrome.runtime.sendMessage({
    type: "parse",
    body,
    plain,
  });
  if (!response?.text)
    throw new Error(response?.error || "Could not read the terms page.");
  return response.text;
}
async function snapshot(url) {
  if (!(await chrome.permissions.contains({ origins: [hostPattern(url)] })))
    throw new Error(
      "Site access is needed. Open the agreement and grant access to check it.",
    );
  const resp = await fetch(url, {
    credentials: "omit",
    cache: "no-store",
    referrerPolicy: "no-referrer",
    signal: AbortSignal.timeout(18000),
  });
  if (!resp.ok)
    throw new Error("The terms page returned HTTP " + resp.status + ".");
  if (
    !(await chrome.permissions.contains({ origins: [hostPattern(resp.url)] }))
  )
    throw new Error(
      "The terms page moved to another site. Track its final address.",
    );
  const type = resp.headers.get("content-type") || "";
  if (!/text\/(html|plain)|application\/xhtml\+xml/i.test(type))
    throw new Error("This page needs to be HTML or plain text.");
  const limit = 3_000_000,
    reader = resp.body.getReader(),
    decoder = new TextDecoder();
  let size = 0,
    body = "";
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > limit) {
      await reader.cancel();
      throw new Error("This document exceeds the 3 MB capture limit.");
    }
    body += decoder.decode(value, { stream: true });
  }
  return version(
    await parse(body + decoder.decode(), type.startsWith("text/plain")),
  );
}
const running = new Map();
function check(id) {
  if (running.has(id)) return running.get(id);
  const job = (async () => {
    const a = (await read()).agreements.find((a) => a.id === id);
    if (!a) throw new Error("Agreement was removed.");
    let v, error;
    try {
      v = await snapshot(a.url);
    } catch (e) {
      error = e.message || "Check failed.";
    }
    await update((state) => {
      const item = state.agreements.find((a) => a.id === id);
      if (!item) return;
      item.lastAttempt = now();
      item.error = error || "";
      if (v) {
        item.checked = v.date;
        if (v.hash !== item.versions.at(-1).hash) item.versions.push(v);
      }
    });
    if (error) throw new Error(error);
  })().finally(() => running.delete(id));
  running.set(id, job);
  return job;
}
async function scheduled() {
  const due = (await read()).agreements.filter(
    (a) => Date.now() - Date.parse(a.lastAttempt || a.checked) >= 86400000,
  );
  due.sort((a, b) =>
    (a.lastAttempt || a.checked).localeCompare(b.lastAttempt || b.checked),
  );
  await Promise.allSettled(due.slice(0, 4).map((a) => check(a.id)));
}
async function syncDetection(on) {
  const id = "signup-discovery";
  const registered =
    (await chrome.scripting.getRegisteredContentScripts({ ids: [id] })).length >
    0;
  if (on && !registered)
    await chrome.scripting.registerContentScripts([
      {
        id,
        matches: ["https://*/*", "http://*/*"],
        js: ["capture.js"],
        runAt: "document_start",
      },
    ]);
  if (!on && registered)
    await chrome.scripting.unregisterContentScripts({ ids: [id] });
}
async function suggestion(msg, sender) {
  if (!sender.tab || sender.frameId !== 0) return;
  const site = new URL(sender.url).origin;
  if (site !== msg.site) return;
  const url = termsUrl(msg.url);
  await update((state) => {
    if (
      !state.settings.detection ||
      state.agreements.some((a) => a.url === url) ||
      state.candidates.some((c) => c.url === url)
    )
      return;
    state.candidates.unshift({
      id: crypto.randomUUID(),
      url,
      site,
      name: String(msg.name || new URL(site).hostname).slice(0, 100),
      date: now(),
    });
    state.candidates = state.candidates.slice(0, 80);
  });
}
async function handle(msg) {
  if (msg.type === "read") {
    await queue;
    return read();
  }
  if (msg.type === "track") {
    const url = termsUrl(msg.url),
      name = String(msg.name || "")
        .trim()
        .slice(0, 100);
    if (!name) throw new Error("Enter a service name.");
    const v = await snapshot(url);
    return update((s) => {
      const existing = s.agreements.find((a) => a.url === url);
      if (existing) throw new Error("This agreement is already tracked.");
      const candidate = s.candidates.find(
        (c) => c.id === msg.candidate && c.url === url,
      );
      s.agreements.unshift({
        id: crypto.randomUUID(),
        name,
        url,
        added: v.date,
        checked: v.date,
        signup: candidate?.date || null,
        versions: [v],
      });
      s.candidates = s.candidates.filter((c) => c.url !== url);
    });
  }
  if (msg.type === "check") return check(msg.id);
  if (msg.type === "dismiss")
    return update((s) => {
      s.candidates = s.candidates.filter((c) => c.id !== msg.id);
    });
  if (msg.type === "review")
    return update((s) => {
      const v = s.agreements.find((a) => a.id === msg.id)?.versions[msg.index];
      if (v) v.reviewed = true;
    });
  if (msg.type === "remove")
    return update((s) => {
      s.agreements = s.agreements.filter((a) => a.id !== msg.id);
    });
  if (msg.type === "settings") {
    const server = serverOrigin(msg.server);
    await syncDetection(!!msg.detection);
    return update((s) => {
      s.settings = { ...defaultSettings, server, detection: !!msg.detection };
    });
  }
  if (msg.type === "savePetition")
    return update((s) => {
      const p = msg.petition;
      const saved = s.petitions.find((item) => item.url === p.url);
      if (saved) {
        Object.assign(saved, p, {
          count: Math.max(saved.count, p.count),
          signed: !!(saved.signed || p.signed),
        });
      } else {
        s.petitions.unshift(p);
      }
    });
  throw new Error("Unknown action.");
}
chrome.runtime.onMessage.addListener((msg, sender, reply) => {
  if (sender.id !== chrome.runtime.id || msg.type === "parse") return;
  const job =
    msg.type === "signup"
      ? suggestion(msg, sender)
      : sender.url?.startsWith(chrome.runtime.getURL(""))
        ? handle(msg)
        : null;
  if (!job) return;
  job
    .then((data) => reply({ ok: true, data }))
    .catch((e) => reply({ ok: false, error: e.message }));
  return true;
});
chrome.alarms.onAlarm.addListener((a) => {
  if (a.name === "terms-check") scheduled().catch(console.error);
});
chrome.permissions.onRemoved.addListener(async () => {
  if (
    (await read()).settings.detection &&
    !(await chrome.permissions.contains({
      origins: ["https://*/*", "http://*/*"],
    }))
  ) {
    await syncDetection(false);
    await update((s) => {
      s.settings.detection = false;
    });
  }
});
async function initialize() {
  await storage.setAccessLevel({ accessLevel: "TRUSTED_CONTEXTS" });
  if (!(await chrome.alarms.get("terms-check")))
    await chrome.alarms.create("terms-check", { periodInMinutes: 30 });
  await chrome.action.setBadgeBackgroundColor({ color: "#6454d5" });
}
initialize().catch(console.error);
