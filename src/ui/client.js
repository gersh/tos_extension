import { emptyState, hostPattern } from "../model.js";
import { seed } from "../demo.js";
export const installed = location.protocol === "chrome-extension:";
const key = "fineprint.example.v2";
export async function rpc(type, fields = {}) {
  const r = await chrome.runtime.sendMessage({ type, ...fields });
  if (!r?.ok)
    throw new Error(r?.error || "Fineprint could not complete that action.");
  return r.data;
}
export async function loadState(example) {
  if (!example) return installed ? rpc("read") : emptyState();
  const data = localStorage.getItem(key);
  if (data) return JSON.parse(data);
  const state = await seed();
  const previous = localStorage.getItem("fineprint.example.v1");
  if (previous) {
    const legacy = JSON.parse(previous);
    const retained = legacy.petitions.filter(
      (p) => p.signed || !["example-0", "example-1"].includes(p.id),
    );
    state.petitions.push(...retained);
    const oldSeedIds = new Set([
      "orbitdrive",
      "formastudio",
      "relaymusic",
      "notefield",
      "prismmail",
      "gather",
    ]);
    state.agreements.push(
      ...legacy.agreements.filter(
        (a) =>
          !state.agreements.some((current) => current.id === a.id) &&
          (!oldSeedIds.has(a.id) || retained.some((p) => p.source === a.url)),
      ),
    );
    state.settings = legacy.settings;
  }
  localStorage.setItem(key, JSON.stringify(state));
  return state;
}
export async function editExample(fn) {
  return navigator.locks.request(key, async () => {
    const s = await loadState(true);
    await fn(s);
    localStorage.setItem(key, JSON.stringify(s));
    return s;
  });
}
export async function grant(url) {
  const allowed = await chrome.permissions.contains({
    origins: [hostPattern(url)],
  });
  if (!allowed)
    throw new Error(
      "Enable Fineprint site access in Chrome’s extension settings.",
    );
}
export async function api(base, path, body) {
  let res;
  try {
    res = await fetch(base + path, {
      method: body ? "POST" : "GET",
      headers: body ? { "Content-Type": "application/json" } : {},
      body: body ? JSON.stringify(body) : undefined,
      credentials: "omit",
      referrerPolicy: "no-referrer",
      signal: AbortSignal.timeout(12000),
    });
  } catch {
    throw new Error(
      "Could not reach the petition server. Check the address in Settings and make sure the server is running.",
    );
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok)
    throw new Error(
      data.error || "The petition service could not complete this request.",
    );
  return data;
}
