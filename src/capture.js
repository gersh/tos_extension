import { discoverAgreement } from "./discovery.js";

// Only the site origin and the public legal link leave this isolated script.
let previous = "",
  timer,
  observer,
  lastScan = 0;
function scan() {
  if (!chrome.runtime?.id) {
    stop();
    return;
  }
  lastScan = Date.now();
  const found = discoverAgreement();
  const signature = JSON.stringify([found.site, found.url, found.hub]);
  if (signature === previous) return;
  previous = signature;
  chrome.runtime.sendMessage({ type: "visit", ...found }).catch(() => {});
}
function schedule() {
  if (timer) return;
  timer = setTimeout(
    () => {
      timer = null;
      scan();
    },
    Math.max(120, 1200 - (Date.now() - lastScan)),
  );
}
function start() {
  if (observer) return;
  scan();
  document.addEventListener("submit", signup, true);
  document.addEventListener("click", signup, true);
  // Catch lazy-loaded footers and single-page navigation without rescanning on every mutation.
  observer = new MutationObserver((records) => {
    if (
      records.some(
        (r) =>
          r.type === "attributes" ||
          [...r.addedNodes].some(
            (n) =>
              n.nodeType === 1 &&
              (n.matches("a,link,h1,title") ||
                n.querySelector("a,link,h1,title")),
          ),
      )
    )
      schedule();
  });
  observer.observe(document.documentElement, {
    childList: true,
    subtree: true,
    attributes: true,
    attributeFilter: ["href"],
  });
  window.addEventListener("popstate", schedule);
  window.addEventListener("pageshow", schedule);
}
function signup(event) {
  if (!event.isTrusted || !chrome.runtime?.id) return;
  const button =
    event.type === "submit"
      ? event.submitter
      : event.target.closest?.("button,input[type=submit],[role=button]");
  const form = event.target.closest?.("form") || button?.form;
  const action =
    button?.textContent?.trim() ||
    button?.getAttribute("aria-label") ||
    (button?.matches("input[type=submit]") ? button.getAttribute("value") : "");
  if (
    !/sign\s?up|register|create (?:an? |your )?account|join now/i.test(
      action || "",
    ) &&
    !(
      event.type === "submit" &&
      form?.querySelector('input[autocomplete="new-password"]')
    )
  )
    return;
  chrome.runtime
    .sendMessage({ type: "signup", ...discoverAgreement(form) })
    .catch(() => {});
}
function stop() {
  observer?.disconnect();
  observer = null;
  clearTimeout(timer);
  timer = null;
  previous = "";
  window.removeEventListener("popstate", schedule);
  window.removeEventListener("pageshow", schedule);
  document.removeEventListener("submit", signup, true);
  document.removeEventListener("click", signup, true);
}
chrome.runtime.onMessage.addListener((msg, sender) => {
  if (sender.id === chrome.runtime.id && msg.type === "trackingSetting") {
    if (msg.enabled) start();
    else stop();
  }
});
chrome.runtime
  .sendMessage({ type: "discoveryEnabled" })
  .then((r) => {
    if (r?.data) start();
  })
  .catch(() => {});
