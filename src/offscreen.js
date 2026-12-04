import { extractDocument } from "./extract.js";
chrome.runtime.onMessage.addListener((msg, sender, reply) => {
  if (msg.type !== "parse" || sender.tab || sender.id !== chrome.runtime.id)
    return;
  try {
    reply({ text: extractDocument(msg.body, msg.plain) });
  } catch (e) {
    reply({ error: e.message });
  }
});
