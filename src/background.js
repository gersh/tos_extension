import { repoName, repoList } from "./catalog.js";
import { github } from "./github.js";
import {
  defaultSettings,
  emptyState,
  termsUrl,
  now,
  serverOrigin,
} from "./model.js";
import { readPage, snapshot } from "./pages.js";

const storage = chrome.storage.local,
  key = "workspace.v1",
  logKey = "diagnostics.v1",
  day = 86400000;
let queue = Promise.resolve(),
  logQueue = Promise.resolve();
async function read() {
  const state = (await storage.get(key))[key] || emptyState();
  state.settings = { ...defaultSettings, ...state.settings };
  state.ignoredSites ||= [];
  return state;
}
function update(fn) {
  const job = queue.then(async () => {
    const state = await read(),
      result = fn(state);
    await storage.set({ [key]: state });
    const count = state.agreements.reduce(
      (sum, a) => sum + a.versions.slice(1).filter((v) => !v.reviewed).length,
      0,
    );
    await chrome.action.setBadgeText({ text: count ? String(count) : "" });
    return result;
  });
  queue = job.catch(() => {});
  return job;
}
function log(event, url, detail = "") {
  let address = "";
  try {
    const parsed = new URL(url);
    address = parsed.origin + parsed.pathname;
  } catch {}
  logQueue = logQueue
    .then(async () => {
      const entries = (await storage.get(logKey))[logKey] || [];
      entries.unshift({
        date: now(),
        event,
        address,
        detail: String(detail).slice(0, 280),
      });
      await storage.set({ [logKey]: entries.slice(0, 100) });
    })
    .catch(console.error);
  return logQueue;
}
function matches(a, url) {
  return a.url === url || a.aliases?.includes(url);
}
const fetching = new Map();
function sharedSnapshot(url) {
  if (!fetching.has(url))
    fetching.set(
      url,
      snapshot(url).finally(() => fetching.delete(url)),
    );
  return fetching.get(url);
}
function addSite(a, site) {
  if (site && !a.sites?.includes(site)) a.sites = [...(a.sites || []), site];
}
function applyVersion(a, v, entry, settings) {
  a.keyUrl ||= a.url;
  const aliases = new Set([...(a.aliases || []), a.url, entry]);
  aliases.delete(v.sourceUrl);
  a.aliases = [...aliases];
  a.entryUrl = entry;
  a.url = v.sourceUrl;
  a.checked = v.date;
  a.lastAttempt = v.date;
  a.error = "";
  const latest = a.versions.at(-1);
  if (latest.hash === v.hash) {
    latest.contactEmails = v.contactEmails;
    return null;
  }
  a.versions.push(v);
  return settings.notifications
    ? { id: a.id, index: a.versions.length - 1, name: a.name, url: a.url }
    : null;
}
async function track({ url, name, site, candidate }, automatic = false) {
  url = termsUrl(url);
  name = String(name || "")
    .trim()
    .slice(0, 100);
  if (!name) throw new Error("Enter a service name.");
  let v;
  try {
    v = await sharedSnapshot(url);
  } catch (e) {
    await log("Capture failed", url, e.message);
    throw e;
  }
  const result = await update((s) => {
    if (automatic && (!s.settings.autoTrack || s.ignoredSites.includes(site)))
      return null;
    const pending = s.candidates.find((c) => c.id === candidate);
    site = site || pending?.site || new URL(url).origin;
    const previous =
      automatic && s.agreements.find((item) => item.sites?.includes(site));
    let a =
      previous ||
      s.agreements.find(
        (item) => matches(item, url) || matches(item, v.sourceUrl),
      );
    if (
      previous &&
      previous.sites.length > 1 &&
      !matches(previous, url) &&
      !matches(previous, v.sourceUrl)
    ) {
      // Fork the baseline for the one site that switched to a different policy.
      previous.sites = previous.sites.filter((origin) => origin !== site);
      a = {
        id: crypto.randomUUID(),
        name,
        url: previous.url,
        added: previous.added,
        versions: [previous.versions.at(-1)],
      };
      s.agreements.unshift(a);
    }
    if (!a) {
      a = {
        id: crypto.randomUUID(),
        name,
        url: v.sourceUrl,
        added: v.date,
        checked: v.date,
        versions: [v],
        signup:
          pending?.signup ||
          (pending && pending.kind !== "site" ? pending.date : null),
      };
      s.agreements.unshift(a);
    }
    if (!a.signup) {
      const suggestion = s.candidates.find((c) => c.site === site && c.signup);
      if (suggestion) a.signup = suggestion.signup;
    }
    addSite(a, site);
    const change = applyVersion(a, v, url, s.settings);
    s.candidates = s.candidates.filter(
      (c) =>
        c.id !== candidate &&
        !(site && c.site === site && c.kind === "site") &&
        c.url !== url &&
        c.url !== v.sourceUrl,
    );
    if (!automatic && site)
      s.ignoredSites = s.ignoredSites.filter((x) => x !== site);
    return { id: a.id, url: a.url, change };
  });
  if (result?.change) await notifyChange(result.change);
  if (result)
    await log(
      url === v.sourceUrl ? "Captured terms" : "Followed terms redirect",
      url,
      url === v.sourceUrl
        ? ""
        : new URL(v.sourceUrl).origin + new URL(v.sourceUrl).pathname,
    );
  return result;
}
const running = new Map();
async function notifyChange(change) {
  const id = "revision/" + change.id + "/" + change.index;
  try {
    await chrome.notifications.create(id, {
      type: "basic",
      iconUrl: chrome.runtime.getURL("assets/icon128.png"),
      title: change.name + " changed its terms",
      message: "Open Fineprint to compare the wording and review the change.",
    });
    await log("Change notification created", change.url);
  } catch (e) {
    await log("Notification unavailable", change.url, e.message);
  }
}
function check(id) {
  if (running.has(id)) return running.get(id);
  const job = (async () => {
    const a = (await read()).agreements.find((a) => a.id === id);
    if (!a) throw new Error("Agreement was removed.");
    let v, error;
    // Revisit the advertised link so a provider can move to another versioned URL.
    const entry = a.entryUrl || a.aliases?.[0] || a.url;
    try {
      v = await sharedSnapshot(entry);
    } catch (e) {
      error = e.message;
      await log("Check failed", entry, error);
      if (entry !== a.url) {
        try {
          v = await sharedSnapshot(a.url);
          error = "";
          await log("Used saved terms destination", a.url);
        } catch (fallback) {
          error = fallback.message;
          await log("Destination check failed", a.url, error);
        }
      }
    }
    const change = await update((s) => {
      const item = s.agreements.find((x) => x.id === id);
      if (!item) return;
      if ((item.entryUrl || item.aliases?.[0] || item.url) !== entry) return;
      item.lastAttempt = now();
      item.error = error || "";
      if (!v) return;
      return applyVersion(item, v, entry, s.settings);
    });
    if (error) throw new Error(error);
    if (v.sourceUrl !== a.url)
      await log("Terms destination changed", v.sourceUrl);
    if (change) await notifyChange(change);
  })().finally(() => running.delete(id));
  running.set(id, job);
  return job;
}
async function scheduled() {
  const due = (await read()).agreements
    .filter((a) => Date.now() - Date.parse(a.lastAttempt || a.checked) >= day)
    .sort((a, b) =>
      (a.lastAttempt || a.checked).localeCompare(b.lastAttempt || b.checked),
    );
  await Promise.allSettled(due.slice(0, 8).map((a) => check(a.id)));
  if (due.length > 8)
    await chrome.alarms.create("terms-backlog", { delayInMinutes: 1 });
}
async function recordMissing(site, name, url, error) {
  await update((s) => {
    if (
      !s.settings.autoTrack ||
      s.ignoredSites.includes(site) ||
      s.agreements.some((a) => a.sites?.includes(site))
    )
      return;
    let item = s.candidates.find((c) => c.kind === "site" && c.site === site);
    if (!item) {
      item = { id: crypto.randomUUID(), kind: "site", site, name, date: now() };
      s.candidates.unshift(item);
    }
    Object.assign(item, { url, error, lastAttempt: now() });
  });
}
const visiting = new Map();
async function observe(msg, sender) {
  if (!sender.tab || sender.frameId !== 0 || sender.tab.incognito) return;
  const site = new URL(sender.url).origin;
  if (site !== msg.site || !/^https?:\/\//.test(site)) return;
  const name = String(msg.name || new URL(site).hostname).slice(0, 100);
  let url = msg.url ? termsUrl(msg.url) : "";
  const state = await read();
  if (!state.settings.autoTrack || state.ignoredSites.includes(site)) return;
  const associated = state.agreements.find((a) => a.sites?.includes(site));
  const existing = associated
    ? !url || matches(associated, url)
      ? associated
      : null
    : url && state.agreements.find((a) => matches(a, url));
  if (
    existing &&
    (!url ||
      url === existing.url ||
      url === existing.entryUrl ||
      !existing.sites?.includes(site))
  ) {
    if (!existing.sites?.includes(site))
      await update((s) => {
        const a = s.agreements.find((a) => a.id === existing.id);
        if (a) addSite(a, site);
        s.candidates = s.candidates.filter(
          (c) => c.kind !== "site" || c.site !== site,
        );
      });
    if (
      Date.now() - Date.parse(existing.lastAttempt || existing.checked) >=
      3600000
    )
      await check(existing.id).catch(() => {});
    return;
  }
  const prior = state.candidates.find(
    (c) => c.kind === "site" && c.site === site,
  );
  if (
    prior &&
    (!url || prior.url === url) &&
    Date.now() - Date.parse(prior.lastAttempt) < (url ? 3600000 : day)
  )
    return;
  const token = site + "|" + (url || msg.hub || "");
  if (visiting.has(token)) return visiting.get(token);
  const task = (async () => {
    try {
      if (!url) {
        let entry = msg.hub ? termsUrl(msg.hub) : site + "/";
        const home = await readPage(entry, "discover");
        url = home.result.url;
        if (!url && home.result.hub && home.result.hub !== entry)
          url = (await readPage(home.result.hub, "discover")).result.url;
      }
      if (url) await track({ url, name, site }, true);
      else
        await recordMissing(site, name, "", "No published terms link found.");
    } catch (e) {
      if (!url) await log("Discovery failed", site, e.message);
      await recordMissing(site, name, url || "", e.message);
    }
  })().finally(() => visiting.delete(token));
  visiting.set(token, task);
  return task;
}
async function gitClient() {
  const { githubToken } = await chrome.storage.session.get("githubToken");
  return github(githubToken);
}
let refreshing;
async function refreshCatalogs(force = false) {
  if (refreshing) {
    await refreshing;
    if (!force) return;
  }
  const job = (async () => {
    const state = await read(),
      client = await gitClient();
    for (const repo of state.settings.followedRepos) {
      const prior = state.catalogs?.[repo];
      if (
        !force &&
        prior &&
        Date.now() - Date.parse(prior.attempted) <
          (prior.error ? 30 * 60000 : 6 * 3600000)
      )
        continue;
      const result = { attempted: now() };
      try {
        Object.assign(result, await client.feed(repo), {
          date: now(),
          error: "",
        });
      } catch (e) {
        result.error = e.message;
      }
      await update((s) => {
        if (!s.settings.followedRepos.includes(repo)) return;
        s.catalogs ||= {};
        s.catalogs[repo] = { ...s.catalogs[repo], ...result };
      });
    }
  })();
  refreshing = job;
  try {
    await job;
  } finally {
    if (refreshing === job) refreshing = null;
  }
}
async function handle(msg) {
  if (msg.type === "repositories") {
    const followedRepos = repoList(msg.followedRepos),
      publishRepo = msg.publishRepo?.trim() ? repoName(msg.publishRepo) : "";
    if (msg.token?.trim())
      await chrome.storage.session.set({ githubToken: msg.token.trim() });
    else if (msg.disconnect) await chrome.storage.session.remove("githubToken");
    await update((s) => {
      Object.assign(s.settings, { followedRepos, publishRepo });
      s.catalogs = Object.fromEntries(
        Object.entries(s.catalogs || {}).filter(([k]) =>
          followedRepos.includes(k),
        ),
      );
    });
    return refreshCatalogs(true);
  }
  if (msg.type === "githubConnect") {
    await chrome.storage.session.set({ githubToken: String(msg.token).trim() });
    return;
  }
  if (msg.type === "githubStatus")
    return !!(await chrome.storage.session.get("githubToken")).githubToken;
  if (msg.type === "refreshCatalogs") return refreshCatalogs(!!msg.force);
  if (msg.type === "githubIssue") return (await gitClient()).getIssue(msg.url);
  if (msg.type === "githubPublish")
    return navigator.locks.request(
      "publish-" + repoName(msg.repo) + "-" + msg.petition.id,
      async () => (await gitClient()).publish(repoName(msg.repo), msg.petition),
    );
  if (msg.type === "githubWebProposal")
    return (await gitClient()).webProposal(msg.repo, msg.petition);
  if (msg.type === "githubPropose")
    return (await gitClient()).propose(repoName(msg.repo), msg.petition);
  if (msg.type === "read") {
    await queue;
    return read();
  }
  if (msg.type === "logs") {
    await logQueue;
    return (await storage.get(logKey))[logKey] || [];
  }
  if (msg.type === "track") return track(msg);
  if (msg.type === "check") return check(msg.id);
  if (msg.type === "dismiss")
    return update((s) => {
      const c = s.candidates.find((c) => c.id === msg.id);
      if (c?.kind === "site" && !s.ignoredSites.includes(c.site))
        s.ignoredSites.push(c.site);
      s.candidates = s.candidates.filter((c) => c.id !== msg.id);
    });
  if (msg.type === "remove")
    return update((s) => {
      const a = s.agreements.find((a) => a.id === msg.id);
      s.ignoredSites = [...new Set([...s.ignoredSites, ...(a?.sites || [])])];
      s.agreements = s.agreements.filter((a) => a.id !== msg.id);
    });
  if (msg.type === "review")
    return update((s) => {
      const v = s.agreements.find((a) => a.id === msg.id)?.versions[msg.index];
      if (v) v.reviewed = true;
    });
  if (msg.type === "summary")
    return update((s) => {
      const v = s.agreements.find((a) => a.id === msg.id)?.versions[msg.index];
      if (v && v.hash === msg.hash) v.summary = msg.summary;
    });
  if (msg.type === "settings") {
    const server = serverOrigin(msg.server),
      port = Number(msg.modelPort || 0);
    if (!Number.isInteger(port) || port < 0 || port > 65535)
      throw new Error("Enter a valid local model port.");
    const changed = await update((s) => {
      const changed = s.settings.autoTrack !== !!msg.autoTrack;
      Object.assign(s.settings, {
        server,
        autoTrack: !!msg.autoTrack,
        notifications: !!msg.notifications,
        modelPort: port,
        modelId: String(msg.modelId || "").trim(),
      });
      return changed;
    });
    if (changed) {
      const tabs = await chrome.tabs.query({});
      await Promise.allSettled(
        tabs
          .filter((t) => t.id != null)
          .map((t) =>
            chrome.tabs.sendMessage(t.id, {
              type: "trackingSetting",
              enabled: !!msg.autoTrack,
            }),
          ),
      );
    }
    return;
  }
  if (msg.type === "savePetition")
    return update((s) => {
      const p = msg.petition,
        saved = s.petitions.find((x) => x.url === p.url);
      if (saved)
        Object.assign(saved, p, {
          count: p.kind === "github" ? p.count : Math.max(saved.count, p.count),
          signed: !!(saved.signed || p.signed),
        });
      else s.petitions.unshift(p);
    });
  throw new Error("Unknown action.");
}
async function onSignup(msg, sender) {
  if (
    !sender.tab ||
    sender.frameId !== 0 ||
    sender.tab.incognito ||
    new URL(sender.url).origin !== msg.site
  )
    return;
  await observe(msg, sender);
  await update((s) => {
    if (!s.settings.autoTrack || s.ignoredSites.includes(msg.site)) return;
    const record =
      s.agreements.find((a) => a.sites?.includes(msg.site)) ||
      s.candidates.find((c) => c.site === msg.site);
    if (record && !record.signup) record.signup = now();
  });
}
chrome.runtime.onMessage.addListener((msg, sender, reply) => {
  if (sender.id !== chrome.runtime.id || msg.type === "parse") return;
  const job =
    msg.type === "discoveryEnabled" && sender.tab
      ? read().then((s) => s.settings.autoTrack && !sender.tab.incognito)
      : msg.type === "signup"
        ? onSignup(msg, sender)
        : msg.type === "visit"
          ? observe(msg, sender)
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
  if (a.name === "catalog-refresh") refreshCatalogs().catch(console.error);
  if (a.name === "terms-check" || a.name === "terms-backlog")
    scheduled().catch(console.error);
});
chrome.notifications.onClicked.addListener((id) => {
  const parts = /^revision\/([\w-]+)\/(\d+)$/.exec(id);
  if (!parts) return;
  chrome.tabs.create({
    url: chrome.runtime.getURL(
      "index.html?revision=" +
        encodeURIComponent(parts[1] + ":" + parts[2]) +
        "#Change%20inbox",
    ),
  });
  chrome.notifications.clear(id);
});
async function initialize() {
  await storage.setAccessLevel({ accessLevel: "TRUSTED_CONTEXTS" });
  // Unregister the optional signup-only script left by v1.0.
  if (
    (
      await chrome.scripting.getRegisteredContentScripts({
        ids: ["signup-discovery"],
      })
    ).length
  )
    await chrome.scripting.unregisterContentScripts({
      ids: ["signup-discovery"],
    });
  if (!(await chrome.alarms.get("terms-check")))
    await chrome.alarms.create("terms-check", { periodInMinutes: 30 });
  if (!(await chrome.alarms.get("catalog-refresh")))
    await chrome.alarms.create("catalog-refresh", {
      delayInMinutes: 2,
      periodInMinutes: 360,
    });
  await chrome.action.setBadgeBackgroundColor({ color: "#6454d5" });
}
initialize().catch(console.error);
