import test from "node:test";
import assert from "node:assert/strict";
import { discoverAgreement } from "../src/discovery.js";

function discover({ heading, links, formLinks }) {
  globalThis.location = new URL("https://example.test/current");
  const link = ([textContent, path]) => ({
    textContent,
    href: new URL(path, location).href,
    protocol: "https:",
  });
  globalThis.document = {
    querySelector: (selector) =>
      selector === "h1" ? { textContent: heading } : null,
    querySelectorAll: () => links.map(link),
  };
  const form = formLinks && { querySelectorAll: () => formLinks.map(link) };
  try {
    return discoverAgreement(form).url;
  } finally {
    delete globalThis.document;
    delete globalThis.location;
  }
}

test("a terms page suggests its own address ahead of another agreement link", () => {
  assert.equal(
    discover({
      heading: "Terms of Service",
      links: [["Subscriber Agreement", "/subscriber"]],
    }),
    "https://example.test/current",
  );
});

test("signup discovery skips payment terms and prefers the form agreement", () => {
  assert.equal(
    discover({
      heading: "Create an account",
      links: [["Terms of Use", "/footer"]],
      formLinks: [
        ["Payment terms", "/payment"],
        ["Terms", "/agreement"],
      ],
    }),
    "https://example.test/agreement",
  );
});
