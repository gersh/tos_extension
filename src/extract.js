import { contactEmails } from "./contact.js";

export function extractDocument(body, doc) {
  let text = body;
  const links = [];
  if (doc) {
    for (const a of doc.querySelectorAll('a[href^="mailto:" i]')) {
      if (a.closest('[hidden],[aria-hidden="true"],nav,form,template'))
        continue;
      links.push({
        href: a.getAttribute("href"),
        context: (a.closest("p,li,address") || a.parentElement || a).textContent
          .trim()
          .slice(0, 600),
      });
    }
    doc
      .querySelectorAll(
        'script,style,link,noscript,nav,footer,aside,form,button,svg,template,[hidden],[aria-hidden="true"],[role="navigation"],[role="banner"]',
      )
      .forEach((el) => el.remove());
    const root =
      doc.querySelector("main") ||
      doc.querySelector("article") ||
      doc.querySelector('[role="main"]') ||
      doc.body;
    // HTML collapses source whitespace, including newlines inside a paragraph.
    const walker = doc.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      node.nodeValue = node.nodeValue.replace(/\s+/g, " ");
    }
    root.querySelectorAll("br").forEach((el) => el.replaceWith("\n"));
    root
      .querySelectorAll("p,div,section,article,li,h1,h2,h3,h4,h5,tr,blockquote")
      .forEach((el) => {
        el.prepend("\n");
        el.append("\n");
      });
    text = root.textContent;
  }
  text = text
    .split(/\r?\n/)
    .map((l) => l.replace(/\s+/g, " ").trim())
    .filter(Boolean)
    .join("\n");
  if (
    text.length < 100 ||
    /^(just a moment|access denied|checking your browser|verify you are human|enable javascript to continue)\b/i.test(
      text,
    )
  )
    throw new Error(
      "No readable terms found. Use a public HTML or plain-text terms page.",
    );
  return { text, contactEmails: contactEmails(text, links) };
}
