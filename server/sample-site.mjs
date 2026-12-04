import { createServer } from "node:http";
import { pathToFileURL } from "node:url";

export const originalClause =
  "We use your notebook activity only to operate your account.";
export const revisedClause =
  "We may share your notebook activity with advertising partners unless you opt out.";

function page(title, content) {
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta property="og:site_name" content="Cedar Notes"><title>${title} · Cedar Notes</title>
<style>
  *{box-sizing:border-box}body{margin:0;background:#fcfbf6;color:#21392d;font:1rem/1.6 system-ui,sans-serif}
  header,main{max-width:48rem;margin:auto;padding:1.2rem 1.5rem}header{display:flex;align-items:center;justify-content:space-between;border-bottom:1px solid #d3dcd0;gap:1rem}
  header a{font:bold 1.45rem Georgia,serif;text-decoration:none}header small{color:#536655}
  main{padding-top:clamp(2rem,6vh,5rem)}h1,h2{font-family:Georgia,serif;line-height:1.12}h1{font-size:clamp(2.3rem,6vw,3.7rem);margin:0 0 1rem}h2{font-size:1.5rem}
  p{max-width:58ch}a{color:#286343}button{background:#23543b;color:white;border:0;border-radius:.45rem;font:600 1rem system-ui;padding:.75rem 1.2rem;cursor:pointer}
  aside{margin:2rem 0;padding:1.2rem 1.5rem;background:#eef3e9;border-left:3px solid #78a57e}aside h2{margin:0}aside button{background:white;border:1px solid #788d7b;color:#24472f}
</style></head><body><header><a href="/">Cedar Notes</a><small>Fineprint demo site</small></header><main>${content}</main></body></html>`;
}

export function makeSampleSite() {
  let revised = false;
  return createServer((req, res) => {
    const origin = "http://127.0.0.1:" + req.socket.localPort;
    const path = req.url.split("?")[0];
    res.setHeader("Cache-Control", "no-store");
    res.setHeader(
      "Content-Security-Policy",
      "default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'",
    );
    function redirect(location) {
      res.writeHead(303, { Location: location }).end();
    }
    if (req.method === "POST" && ["/revise", "/restore"].includes(path)) {
      if (
        req.headers.origin !== origin ||
        "http://" + req.headers.host !== origin
      ) {
        res.writeHead(403).end();
        return;
      }
      revised = path === "/revise";
      return redirect("/joined");
    }
    if (req.method !== "GET" && req.method !== "HEAD") {
      res.writeHead(405).end();
      return;
    }
    if (path === "/policies/terms") return redirect("/terms");
    if (!["/", "/joined", "/terms"].includes(path)) {
      res.writeHead(404).end();
      return;
    }
    res.setHeader("Content-Type", "text/html; charset=utf-8");
    if (path === "/terms") {
      res.end(
        page(
          "Terms of service",
          `<h1>Terms of service</h1>
        <p>These terms cover how Cedar Notes stores your notebooks and handles activity associated with your account.</p>
        <h2>Account activity</h2><p>${revised ? revisedClause : originalClause}</p>
        <h2>Contact</h2><p>For questions about these terms, email <a href="mailto:legal@cedarnotes.example">legal@cedarnotes.example</a>.</p>`,
        ),
      );
      return;
    }
    const controls = `<aside><h2>Demo controls</h2>
      <p>${revised ? "The revised terms are live. In Fineprint, open the Cedar Notes agreement and choose Check now to see what changed." : "The original terms are live. Check that Cedar Notes appears in Fineprint’s Agreements before publishing the revision."}</p>
      <form method="post" action="${revised ? "/restore" : "/revise"}"><button>${revised ? "Restore original terms" : "Publish revised terms"}</button></form></aside>`;
    const signup =
      path === "/"
        ? `<h1>A notebook of your own.</h1>
      <p>Create a sample account to see how Fineprint captures the terms at signup.</p>
      <form action="/joined"><p>By creating an account, you agree to the <a href="/policies/terms">Terms of service</a>.</p><button>Create account</button></form>`
        : `<h1>Your demo notebook</h1><p>Review the <a href="/policies/terms">Terms of service</a> you agreed to when you joined Cedar Notes.</p>`;
    res.end(page("Demo notebook", signup + controls));
  });
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  const port = Number(process.env.DEMO_PORT || 4174);
  makeSampleSite().listen(port, "127.0.0.1", () =>
    console.log("Cedar Notes demo site: http://127.0.0.1:" + port + "/"),
  );
}
