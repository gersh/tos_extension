import { termsUrl, hostPattern, version } from "./model.js";

let creating;
async function parse(payload) {
  creating ||= (async () => {
    if (
      !(
        await chrome.runtime.getContexts({
          contextTypes: ["OFFSCREEN_DOCUMENT"],
        })
      ).length
    ) {
      await chrome.offscreen.createDocument({
        url: "offscreen.html",
        reasons: ["DOM_PARSER"],
        justification:
          "Read public terms links and extract policy text from downloaded HTML.",
      });
    }
  })().finally(() => {
    creating = undefined;
  });
  await creating;
  const result = await chrome.runtime.sendMessage({
    type: "parse",
    ...payload,
  });
  if (!result || result.error)
    throw new Error(result?.error || "Could not read the terms page.");
  return result;
}
async function bodyText(response) {
  const reader = response.body?.getReader();
  if (!reader) throw new Error("The terms page was empty.");
  const decoder = new TextDecoder();
  let total = 0,
    text = "";
  while (true) {
    const { value, done } = await reader.read();
    if (done) return text + decoder.decode();
    total += value.length;
    if (total > 3_000_000) {
      await reader.cancel();
      throw new Error("This document exceeds the 3 MB capture limit.");
    }
    text += decoder.decode(value, { stream: true });
  }
}
export async function readPage(start, purpose = "terms") {
  let url = termsUrl(start);
  const seen = new Set(),
    signal = AbortSignal.timeout(20000);
  for (let hops = 0; hops < 8; hops++) {
    if (seen.has(url)) throw new Error("The terms link has a redirect loop.");
    seen.add(url);
    if (!(await chrome.permissions.contains({ origins: [hostPattern(url)] })))
      throw new Error(
        "Chrome has withheld access to " +
          new URL(url).hostname +
          ". Enable site access for Fineprint.",
      );
    let response;
    try {
      response = await fetch(url, {
        redirect: "follow",
        credentials: "omit",
        cache: "no-store",
        referrerPolicy: "no-referrer",
        signal,
      });
    } catch (e) {
      throw new Error(
        signal.aborted
          ? "The terms page timed out."
          : "Could not fetch " +
              new URL(url).hostname +
              ". Check the network, redirect chain, and Chrome site access.",
      );
    }
    const final = termsUrl(response.url);
    if (!response.ok)
      throw new Error(
        new URL(final).hostname + " returned HTTP " + response.status + ".",
      );
    if (!(await chrome.permissions.contains({ origins: [hostPattern(final)] })))
      throw new Error(
        "Chrome has withheld access to the redirect destination " +
          new URL(final).hostname +
          ".",
      );
    const type = response.headers.get("content-type") || "";
    if (!/text\/(html|plain)|application\/xhtml\+xml/i.test(type))
      throw new Error("The destination needs to be HTML or plain text.");
    seen.add(final);
    const result = await parse({
      body: await bodyText(response),
      plain: /text\/plain/i.test(type),
      url: final,
      purpose,
      redirected: final !== start,
    });
    if (result.redirect) {
      url = termsUrl(result.redirect);
      continue;
    }
    return { result, url: final };
  }
  throw new Error("The terms link exceeded the redirect limit.");
}
export async function snapshot(url) {
  const page = await readPage(url);
  if (!page.result.text)
    throw new Error("No readable terms found at the destination.");
  return {
    ...(await version(page.result.text)),
    sourceUrl: page.url,
    contactEmails: page.result.contactEmails,
  };
}
