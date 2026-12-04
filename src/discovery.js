// Self-contained so Chrome can run the same discovery in an active tab.
export function discoverAgreement(scope) {
  const agreement =
    /\b(?:terms\s*(?:and|&)\s*conditions|terms\s+of\s+(?:use|service)|user agreement|subscriber agreement)\b/i;
  const isAgreement = (text) =>
    /^terms$/i.test(text.trim()) || agreement.test(text);
  function find(root) {
    return [...root.querySelectorAll("a[href]")].find(
      (a) => isAgreement(a.textContent) && /^https?:$/.test(a.protocol),
    );
  }
  const link = (scope && find(scope)) || find(document);
  const ownPage = isAgreement(
    document.querySelector("h1")?.textContent || document.title,
  );
  const url = ownPage ? location.href : link?.href || "";
  const name =
    document.querySelector('meta[property="og:site_name"]')?.content ||
    location.hostname.replace(/^www\./, "");
  return { name: name.slice(0, 100), url, site: location.origin };
}
