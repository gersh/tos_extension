export const sites = [
  {
    id: "clarity",
    name: "Clarity.fm",
    domain: "clarity.fm",
    mark: "C",
    terms: "https://clarity.fm/terms",
  },
  {
    id: "github",
    name: "GitHub",
    domain: "github.com",
    mark: "G",
    terms:
      "https://docs.github.com/en/site-policy/github-terms/github-terms-of-service",
  },
  {
    id: "cedar",
    name: "Cedar Notes",
    domain: "cedarnotes.example",
    mark: "C",
    terms: "demo/terms.txt",
  },
  {
    id: "relay",
    name: "Relay Music",
    domain: "relaymusic.example",
    mark: "R",
    terms: "demo/relay/terms.txt",
  },
  {
    id: "forma",
    name: "Forma Studio",
    domain: "formastudio.example",
    mark: "F",
    terms: "demo/forma/terms.txt",
  },
  {
    id: "prism",
    name: "Prism Mail",
    domain: "prismmail.example",
    mark: "P",
    terms: "demo/prism/terms.txt",
  },
];
export const petitions = [
  {
    id: "clarity-refunds",
    issue: 3,
    site: "clarity",
    subject: "Cancelled calls",
    title: "Refund cancelled calls automatically.",
    ask: "We ask Clarity.fm to reverse incorrect charges on cancelled appointments within five business days and email the customer a receipt.",
    updated:
      "If you have been improperly charged for an Appointment that was cancelled and require a refund, please contact Clarity at support@clarity.fm.",
    newFocus: "please contact Clarity",
    proposed:
      "If a cancelled appointment is charged in error, we will automatically reverse the charge within five business days and email you a receipt.",
    proposedFocus: "automatically reverse the charge within five business days",
    impact:
      "The published refund clause directs customers to contact support. This petition asks Clarity to handle the correction itself.",
    source: "https://clarity.fm/terms",
    goal: 25,
  },
  {
    id: "cedar-privacy",
    site: "cedar",
    subject: "Advertising privacy",
    title: "Ask before sharing our notebook activity.",
    ask: "We ask Cedar Notes to get explicit permission before sharing notebook activity with advertisers and let members withdraw that permission at any time.",
    previous: "We use your notebook activity only to operate your account.",
    updated:
      "We may share your notebook activity with advertising partners unless you opt out.",
    oldFocus: "only to operate your account",
    newFocus: "with advertising partners unless you opt out",
    impact:
      "Members who do nothing could now have their activity shared with advertisers.",
    previousSource: "demo/terms-original.txt",
    source: "demo/terms.txt",
    issue: 1,
    goal: 25,
  },
  {
    id: "relay-renewal",
    issue: 4,
    site: "relay",
    subject: "Subscription pricing",
    title: "Give listeners 30 days’ notice before a price hike.",
    ask: "We ask Relay Music to email members at least 30 days before raising their subscription price and include a direct cancellation link.",
    previous:
      "We will give you 30 days of notice before increasing your monthly subscription fee.",
    updated:
      "We may increase your monthly subscription fee at the next renewal without advance notice.",
    oldFocus: "30 days of notice",
    newFocus: "without advance notice",
    impact:
      "A listener could pay the higher price before learning that it changed.",
    previousSource: "demo/relay/terms-original.txt",
    source: "demo/relay/terms.txt",
    goal: 25,
  },
  {
    id: "github-export",
    issue: 5,
    site: "github",
    subject: "Account closure",
    title: "Show the deadline to request an account export.",
    ask: "We ask GitHub to show the exact export-request deadline and a direct request link when an account is cancelled, terminated, or downgraded.",
    updated:
      "You must make this request within 90 days of cancellation, termination, or downgrade.",
    newFocus: "within 90 days",
    proposed:
      "We will give you the exact deadline and a direct request link when the 90-day window begins.",
    proposedFocus: "the exact deadline and a direct request link",
    impact:
      "GitHub offers to make a reasonable effort to provide eligible account contents on request. A dated reminder would help members act in time.",
    source:
      "https://docs.github.com/en/site-policy/github-terms/github-terms-of-service",
    goal: 25,
  },
  {
    id: "forma-arbitration",
    issue: 6,
    site: "forma",
    subject: "Dispute resolution",
    title: "Let members opt out of mandatory arbitration.",
    ask: "We ask Forma Studio to give members 30 days to opt out online and keep the option to bring a dispute in their local court.",
    previous: "You may bring a dispute in your local court.",
    updated:
      "Disputes must be resolved through individual binding arbitration.",
    oldFocus: "your local court",
    newFocus: "individual binding arbitration",
    impact:
      "The revised clause removes the stated choice to use a local court.",
    previousSource: "demo/forma/terms-original.txt",
    source: "demo/forma/terms.txt",
    goal: 25,
  },
  {
    id: "cedar-export",
    site: "cedar",
    subject: "Account closure",
    title: "Offer a notebook export before deleting an account.",
    ask: "We ask Cedar Notes to put a download option on the account-closing screen and explain when deletion becomes irreversible.",
    updated:
      "You may close your account and request deletion of your notes and account activity.",
    newFocus: "request deletion",
    proposed:
      "Before your account is closed, you can download a copy of your notebooks and confirm deletion.",
    proposedFocus: "download a copy of your notebooks",
    impact:
      "The clause leaves members to work out how to save a copy before closing their account.",
    source: "demo/terms-original.txt",
    issue: 2,
    goal: 25,
  },
];
