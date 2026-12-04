// Also passed to chrome.scripting.executeScript, so keep this function self-contained.
export function discoverAgreement(
  scope,
  doc = document,
  address = location.href,
) {
  const page = new URL(address);
  let base = page.href;
  try {
    base = new URL(
      doc.querySelector("base[href]")?.getAttribute("href") || "",
      page,
    ).href;
  } catch {}
  const phrase =
    /\b(?:terms(?:\s+of\s+(?:service|use|access)|\s*(?:and|&)\s*conditions)|conditions of use|(?:subscriber|user|service) agreement)\b/i;
  const legalPath =
    /(?:^|\/)(?:terms(?:[-_/](?:of[-_])?(?:use|service)|[-_]and[-_]conditions)?|tos|user-agreement)(?:[/.?#_-]|$)/i;
  const heading =
    doc.querySelector("h1")?.textContent?.trim() || doc.title || "";
  const headingLabel = heading.split(/\s[|–—]\s/)[0].trim();
  const own =
    /^(?:our |the |general )?(?:terms(?: of (?:service|use|access)|\s*(?:and|&)\s*conditions)?|conditions of use|(?:subscriber|user|services?) agreement)$/i.test(
      headingLabel,
    ) ||
    (legalPath.test(page.pathname) && phrase.test(heading + " " + doc.title));
  let best = null,
    score = 0,
    hub = "";
  for (const root of scope ? [scope, doc] : [doc]) {
    for (const a of root.querySelectorAll(
      'a[href],link[rel~="terms-of-service"]',
    )) {
      const raw = (a.getAttribute?.("href") ?? a.href)?.trim();
      if (!raw || raw.startsWith("#")) continue;
      let url;
      try {
        url = new URL(raw, base);
      } catch {
        continue;
      }
      if (!/^https?:$/.test(url.protocol) || url.username || url.password)
        continue;
      const label = (
        a.textContent?.trim() ||
        a.getAttribute?.("aria-label") ||
        a.getAttribute?.("title") ||
        ""
      ).replace(/\s+/g, " ");
      if (
        /^(?:legal|legal notices?|legal center|legal information)$/i.test(label)
      )
        hub ||= url.href;
      const rel = a.relList?.contains("terms-of-service");
      const explicit =
        /^(?:our |the |website |platform |general )?(?:terms|terms & conditions|terms and conditions|terms of (?:service|use|access)|(?:user|subscriber|service) agreement)$/i.test(
          label,
        );
      const rank = rel
        ? 10
        : explicit
          ? 8
          : label.length < 90 && phrase.test(label)
            ? 5
            : legalPath.test(url.pathname) && !label
              ? 2
              : 0;
      const weight = rank
        ? rank + (a.closest?.("footer,form,[role=contentinfo]") ? 1 : 0)
        : 0;
      if (weight > score) {
        best = url.href;
        score = weight;
      }
    }
    if (best) break;
  }
  return {
    name: (
      doc.querySelector('meta[property="og:site_name"]')?.content ||
      page.hostname.replace(/^www\./, "")
    ).slice(0, 100),
    url: own ? page.href : best || "",
    hub,
    site: page.origin,
    own,
  };
}
