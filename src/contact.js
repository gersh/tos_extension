const addressPattern =
  /^[a-z0-9_+'-]+(?:\.[a-z0-9_+'-]+)*@(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,63}$/i;

export function validContactEmail(value) {
  return (
    typeof value === "string" &&
    value.length <= 254 &&
    addressPattern.test(value)
  );
}

export function contactEmails(text, links = []) {
  const ranked = new Map();
  function consider(address, context) {
    if (!validContactEmail(address)) return;
    const local = address.split("@")[0].toLowerCase();
    if (
      /^(?:no-?reply|do-?not-?reply|abuse|dmca|copyright|press|careers|sales)(?:$|[.+_-])/.test(
        local,
      ) ||
      /\b(?:for example|e\.g\.|sample email|press inquiries|copyright infringement|DMCA)(?:\s|[:,]|$)/i.test(
        context,
      )
    )
      return;
    let rank = 0;
    if (/^(?:legal|terms|counsel|legalnotices)(?:$|[.+_-])/.test(local))
      rank = 3;
    else if (
      /\b(?:contact|write to|reach us|email us|send.{0,35}?(?:notice|questions?))\b/i.test(
        context,
      ) &&
      /\b(?:terms|agreement|legal|counsel)\b/i.test(context)
    )
      rank = 2;
    else if (
      /^(?:support|contact|help|info|privacy)(?:$|[.+_-])/.test(local) ||
      /\b(?:contact\b|email(?: us\b|\s*:)|write to us\b|reach us\b)/i.test(
        context,
      )
    )
      rank = 1;
    if (!rank) return;
    const key = address.toLowerCase();
    if (!ranked.has(key) || rank > ranked.get(key).rank)
      ranked.set(key, { address, rank });
  }
  for (const { href, context } of links) {
    try {
      const path = href.replace(/^mailto:/i, "").split(/[?#]/, 1)[0];
      consider(decodeURIComponent(path), context);
    } catch {}
  }
  let previous = "";
  for (const line of text.split("\n")) {
    const matches = line.matchAll(
      /(?<![\w.+%'@-])[\w.+'-]{1,64}@[a-z0-9.-]{1,189}\.[a-z]{2,63}(?![\w@-])/gi,
    );
    for (const match of matches) {
      const start = Math.max(0, match.index - 140);
      const nearby = line.slice(start, match.index + match[0].length + 80);
      const heading =
        start === 0 && previous.length < 100 && !previous.includes("@")
          ? previous + " "
          : "";
      consider(match[0], heading + nearby);
    }
    previous = line;
  }
  return [...ranked.values()]
    .sort((a, b) => b.rank - a.rank)
    .slice(0, 8)
    .map((v) => v.address);
}

export function petitionEmailLink({
  contactEmail,
  service,
  title,
  ask,
  before,
  after,
  source,
  url,
}) {
  if (!validContactEmail(contactEmail)) return "";
  const subject = (
    title?.trim() || "A request about " + service + "’s terms of service"
  ).replace(/[\r\n]+/g, " ");
  function quoted(label, value) {
    if (!value?.trim()) return "";
    return (
      label +
      ": “" +
      (value.length > 400 ? value.slice(0, 400) + "…" : value) +
      "”"
    );
  }
  const parts = [
    "Hello " + service + " team,",
    ask?.trim() || "I’m writing about your terms of service.",
    before !== "(No prior wording in this excerpt.)" &&
      quoted("Previous wording", before),
    after !== "(This wording was removed.)" &&
      quoted("Wording at issue", after),
    "Terms of service: " + source,
    url && "Petition: " + url,
    "Thank you for considering this request.",
  ];
  const encode = (value) =>
    encodeURIComponent(value.toWellFormed()).replace(
      /[()']/g,
      (c) => "%" + c.charCodeAt(0).toString(16),
    );
  return (
    "mailto:" +
    encode(contactEmail).replace("%40", "@") +
    "?subject=" +
    encode(subject) +
    "&body=" +
    encode(parts.filter(Boolean).join("\r\n\r\n"))
  );
}
