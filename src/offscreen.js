import { extractDocument } from "./extract.js";
import { discoverAgreement } from "./discovery.js";

chrome.runtime.onMessage.addListener((msg, sender, reply) => {
  if (msg.type !== "parse" || sender.tab || sender.id !== chrome.runtime.id)
    return;
  try {
    if (msg.plain) {
      reply({ text: extractDocument(msg.body, true) });
      return;
    }
    const doc = new DOMParser().parseFromString(msg.body, "text/html");
    const base = new URL(
      doc.querySelector("base[href]")?.getAttribute("href") || "",
      msg.url,
    );
    const refresh = [...doc.querySelectorAll("meta[http-equiv]")].find(
      (el) => el.httpEquiv.toLowerCase() === "refresh",
    );
    const target = refresh?.content
      .match(/^\s*\d+(?:\.\d+)?\s*;\s*url\s*=\s*(.+?)\s*$/i)?.[1]
      .replace(/^["']|["']$/g, "");
    let js;
    if (!doc.querySelector("main,article,p")) {
      for (const script of doc.querySelectorAll("script:not([src])")) {
        const code = script.textContent.trim();
        const call =
          /^(?:window\.)?location\.(?:replace|assign)\(\s*["']([^"']+)["']\s*\)\s*;?$/.exec(
            code,
          );
        const assignment =
          /^(?:window\.)?location(?:\.href)?\s*=\s*["']([^"']+)["']\s*;?$/.exec(
            code,
          );
        js = call?.[1] || assignment?.[1];
        if (js) break;
      }
    }
    if (target || js) {
      reply({ redirect: new URL(target || js, base).href });
      return;
    }
    if (msg.purpose === "discover") {
      reply(discoverAgreement(null, doc, msg.url));
      return;
    }
    if (
      /^(?:log ?in|sign ?in|access denied|just a moment|verify you are human|page not found|404\b)/i.test(
        doc.title.trim(),
      ) ||
      (/\/(?:signin|login|auth)(?:\/|$)/i.test(new URL(msg.url).pathname) &&
        doc.querySelector("input[type=password]"))
    )
      throw new Error(
        "The terms link returned a sign-in, error, or verification page.",
      );
    if (msg.redirected) {
      const found = discoverAgreement(null, doc, msg.url);
      if (!found.own && found.url && found.url !== msg.url) {
        reply({ redirect: found.url });
        return;
      }
      if (
        !found.own &&
        !/terms (?:of |and )|this agreement|these terms|conditions of use/i.test(
          doc.body.textContent,
        )
      )
        throw new Error(
          "The redirect ended on a page without identifiable terms.",
        );
    }
    reply({ text: extractDocument(msg.body, false) });
  } catch (e) {
    reply({ error: e.message });
  }
});
