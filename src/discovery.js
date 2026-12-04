// Self-contained so Chrome can run the same discovery in an active tab.
export function discoverAgreement(scope) {
  const pattern =
    /\b(terms(?:\s+(?:and|&)\s+conditions|\s+of\s+(?:use|service))?|user agreement|subscriber agreement)\b/i;
  function find(root) {
    return [...root.querySelectorAll("a[href]")].find(
      (a) => pattern.test(a.textContent.trim()) && /^https?:$/.test(a.protocol),
    );
  }
  const link = (scope && find(scope)) || find(document);
  const ownPage = pattern.test(
    document.querySelector("h1")?.textContent || document.title,
  );
  const url = link?.href || (ownPage ? location.href : "");
  const name =
    document.querySelector('meta[property="og:site_name"]')?.content ||
    location.hostname.replace(/^www\./, "");
  return { name: name.slice(0, 100), url, site: location.origin };
}
