import { sites, petitions } from "./inbox-data.js?v=1.4.0";

const byId = (id) => document.getElementById(id);
const endpoint =
  "https://fineprint-demo-signatures.vastboar18.chatgpt.site/petitions/";
const githubRoot = "https://github.com/gersh/tos_petitions/issues/";
let siteId = "all";
let selected;
const nameOf = (p) => sites.find((s) => s.id === p.site).name;
const matches = () =>
  petitions.filter((p) => siteId === "all" || siteId === p.site);
const escape = (str) =>
  String(str).replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
function highlight(text, focus) {
  return focus
    ? escape(text).replace(escape(focus), "<mark>" + escape(focus) + "</mark>")
    : escape(text);
}
function changeSelection(id) {
  const p = petitions.find((item) => item.id === id);
  if (p && siteId !== "all" && p.site !== siteId) siteId = p.site;
  selected = p;
  if (id && location.hash !== "#" + id) history.pushState({}, "", "#" + id);
  render();
}
function render() {
  const queue = matches();
  byId("site-total").textContent = sites.length;
  byId("inbox-total").textContent = queue.length;
  byId("sites").innerHTML = [
    { id: "all", name: "All sites", domain: "", mark: "≡" },
    ...sites,
  ]
    .map(
      (s) =>
        '<button class="site" data-site="' +
        s.id +
        '" aria-pressed="' +
        (siteId === s.id) +
        '"><span class="monogram m-' +
        s.id +
        '" aria-hidden="true">' +
        s.mark +
        "</span><span><b>" +
        s.name +
        "</b><small>" +
        s.domain +
        '</small></span><span class="n">' +
        (s.id === "all"
          ? petitions.length
          : petitions.filter((p) => p.site === s.id).length) +
        "</span></button>",
    )
    .join("");
  byId("inbox").innerHTML =
    queue
      .map(
        (p) =>
          '<button class="item" data-petition="' +
          p.id +
          '" aria-current="' +
          (selected === p) +
          '"><small>' +
          nameOf(p) +
          "</small><b>" +
          escape(p.title) +
          "</b></button>",
      )
      .join("") || '<p class="empty">No matching petitions.</p>';
  byId("picker").innerHTML =
    queue
      .map(
        (p) =>
          '<option value="' +
          p.id +
          '" ' +
          (p === selected ? "selected" : "") +
          ">" +
          escape(p.title) +
          "</option>",
      )
      .join("") || "<option>No matching petitions</option>";
  byId("picker").disabled = !queue.length;
  const revisions = queue.filter((p) => p.previous);
  byId("changes").innerHTML =
    revisions
      .map(
        (p) =>
          '<button data-change="' +
          p.id +
          '"><small>' +
          escape(nameOf(p)) +
          "</small><strong>" +
          escape(p.subject) +
          "</strong><span>" +
          escape(p.impact) +
          "</span><b>Compare wording →</b></button>",
      )
      .join("") || '<p class="empty">No sample revisions for this website.</p>';
  const p = selected;
  if (!p) {
    const s = sites.find((x) => x.id === siteId);
    byId("detail").innerHTML =
      '<h2>No matching petitions</h2><p class="empty">Fineprint is tracking ' +
      s.name +
      '. <a href="' +
      s.terms +
      '">Read the tracked terms</a></p>';
    return;
  }
  const changed = !!p.previous;
  const row = (kind, label, text, focus) =>
    '<div class="clause ' +
    kind +
    '"><b>' +
    label +
    "</b><p>" +
    highlight(text, focus) +
    "</p></div>";
  const evidence = changed
    ? row("old", "− Removed from the agreement", p.previous, p.oldFocus) +
      row("new", "+ Added to the agreement", p.updated, p.newFocus)
    : row("old", "Published clause", p.updated, p.newFocus) +
      row("new", "+ Proposed replacement", p.proposed, p.proposedFocus);
  byId("detail").innerHTML =
    '<div class="service"><span>' +
    nameOf(p) +
    "</span><small>" +
    p.subject +
    "</small></div><h2>" +
    escape(p.title) +
    '</h2><p class="ask">' +
    escape(p.ask) +
    "</p>" +
    '<div class="signrow"><button class="sign" id="sign">Sign petition</button><span class="count" id="count"></span></div><p class="note" id="feedback" aria-live="polite">Anonymous demo signature · one per browser</p>' +
    '<section class="diff"><h3>' +
    (changed ? "What changed in the terms" : "What we want changed") +
    "</h3>" +
    evidence +
    '</section><p class="impact">' +
    escape(p.impact) +
    '</p><div class="sources">' +
    (changed
      ? '<a href="' +
        p.previousSource +
        '" target="_blank" rel="noreferrer">Original terms</a>'
      : "") +
    '<a href="' +
    p.source +
    '" target="_blank" rel="noreferrer">' +
    (changed ? "Revised" : "Published") +
    " terms</a>" +
    (p.issue
      ? '<a href="' +
        githubRoot +
        p.issue +
        '" target="_blank" rel="noreferrer">Petition on GitHub</a>'
      : "") +
    "</div>";
  signatureControl(p);
}
function signatureControl(p) {
  const sign = byId("sign"),
    status = byId("feedback"),
    number = byId("count");
  let receipt,
    sequence = 0;
  try {
    const key = "fineprint.receipt." + p.id;
    receipt = localStorage.getItem(key);
    if (!receipt) {
      receipt = Array.from(crypto.getRandomValues(new Uint8Array(32)), (b) =>
        b.toString(16).padStart(2, "0"),
      ).join("");
      localStorage.setItem(key, receipt);
    }
  } catch {
    sign.disabled = true;
    status.textContent =
      "Allow browser storage to keep your signature receipt.";
    return;
  }
  async function update(action) {
    const ticket = ++sequence;
    sign.disabled = true;
    try {
      const response = await fetch(endpoint + p.id, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ receipt, action }),
        credentials: "omit",
        signal: AbortSignal.timeout(12000),
      });
      if (!response.ok) throw Error();
      const data = await response.json();
      if (typeof data.signed !== "boolean" || !Number.isSafeInteger(data.count))
        throw Error();
      if (!sign.isConnected || ticket !== sequence) return;
      number.textContent = data.count + " of " + p.goal + " signatures";
      sign.textContent = data.signed ? "✓ Signed" : "Sign petition";
      sign.setAttribute("aria-pressed", String(data.signed));
      sign.disabled = data.signed;
      status.textContent = data.signed
        ? "Your signature is recorded. "
        : "Anonymous demo signature · one per browser";
      if (data.signed) {
        const undo = document.createElement("button");
        undo.textContent = "Withdraw";
        undo.onclick = () => {
          undo.disabled = true;
          void update("withdraw");
        };
        status.append(undo);
      }
    } catch {
      if (!sign.isConnected || ticket !== sequence) return;
      sign.disabled = false;
      sign.textContent = "Retry signature status";
      sign.onclick = () => update("status");
      status.textContent =
        "Could not confirm your signature. Check your connection and retry.";
      return;
    }
    sign.onclick = () => update("sign");
  }
  void update("status");
}
byId("sites").onclick = (e) => {
  const b = e.target.closest("[data-site]");
  if (!b) return;
  siteId = b.dataset.site;
  changeSelection(matches()[0]?.id || "site-" + siteId);
};
byId("inbox").onclick = (e) => {
  const b = e.target.closest("[data-petition]");
  if (b) changeSelection(b.dataset.petition);
};
byId("picker").onchange = (e) => changeSelection(e.target.value);
function route() {
  const id = location.hash.slice(1);
  if (id.startsWith("site-") && sites.some((s) => s.id === id.slice(5))) {
    siteId = id.slice(5);
    selected = matches()[0];
  } else {
    selected = petitions.find((p) => p.id === id) || petitions[0];
    if (siteId !== "all" && siteId !== selected.site) siteId = "all";
  }
  render();
}
window.addEventListener("popstate", route);
route();

byId("changes").onclick = (e) => {
  const b = e.target.closest("[data-change]");
  if (!b) return;
  changeSelection(b.dataset.change);
  byId("detail").scrollIntoView({ block: "start" });
  byId("detail").setAttribute("tabindex", "-1");
  byId("detail").focus({ preventScroll: true });
};
