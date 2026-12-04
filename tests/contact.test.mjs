import test from "node:test";
import assert from "node:assert/strict";
import {
  contactEmails,
  petitionEmailLink,
  validContactEmail,
} from "../src/contact.js";

test("terms contacts use published addresses and prefer legal notices over support", () => {
  const text = [
    "Support: support@site.test",
    "For questions about this agreement, write to Jane at jane@site.test.",
    "For example, enter your email as user@site.test.",
    "Send copyright infringement claims to dmca@site.test.",
  ].join("\n");
  const links = [
    {
      href: "mailto:legal%2Bnotice@site.test?bcc=someone@site.test",
      context: "Legal team",
    },
    { href: "mailto:SUPPORT@site.test", context: "Contact us" },
    { href: "mailto:invalid%ZZ@site.test", context: "Contact us" },
  ];
  assert.deepEqual(
    contactEmails(text, links).map((s) => s.toLowerCase()),
    ["legal+notice@site.test", "jane@site.test", "support@site.test"],
  );
  assert.deepEqual(contactEmails("Please see our online help center."), []);
  assert.deepEqual(contactEmails("For example, contact legal@other.test."), []);
});

test("email draft includes the petition and terms as body text and a single editable recipient", () => {
  const petition = {
    contactEmail: "legal+us@site.test",
    title: "A request & a question\r\nabout fees",
    ask: "Give users notice & a chance to leave.",
    source: "https://site.test/terms?a=1&b=2",
    after: "A clause.",
    service: "Example",
    url: "https://github.com/org/repo/issues/5",
  };
  const link = new URL(petitionEmailLink(petition));
  assert.equal(decodeURIComponent(link.pathname), petition.contactEmail);
  assert.equal(
    link.searchParams.get("subject"),
    "A request & a question about fees",
  );
  const body = link.searchParams.get("body");
  for (const field of ["ask", "source", "after", "url"])
    assert(body.includes(petition[field]));
  assert.deepEqual([...link.searchParams.keys()], ["subject", "body"]);
  for (const address of [
    "a@b.test,b@b.test",
    "a@b.test?bcc=b@b.test",
    "a@b.test\r\nCc: b@b.test",
    "",
    "https://site.test/contact",
  ]) {
    assert.equal(validContactEmail(address), false);
    assert.equal(petitionEmailLink({ ...petition, contactEmail: address }), "");
  }
});
