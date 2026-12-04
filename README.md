# Fineprint

Fineprint is a Chrome extension for keeping a personal record of service agreements. It saves dated snapshots, highlights changed wording, and connects a particular revision to petitions that people can sign from a shared page.

## Install

Use Chrome 116 or newer. Open `chrome://extensions`, enable **Developer mode**, choose **Load unpacked**, and select the **dist** folder. The downloadable **release/fineprint.zip** contains the same extension. Unzip it before using Load unpacked.

To build from source, use Node.js 22.13 or newer.

```sh
npm ci
npm run build
```

## Track and review

1. Open the extension on a signup or terms page. Confirm the service name and public terms URL, then choose **Track agreement**. Chrome asks for access to that terms site.
2. To recognize future signups, open **Workspace → Settings** and enable **Detect signups**. On newly loaded pages, Fineprint looks for signup actions and terms links. Review suggestions in **Agreements** to start tracking. The initial version is the text available when you confirm.
3. Fineprint checks saved pages about once a day while Chrome runs. The toolbar badge counts unread revisions and signup suggestions. **Agreements → select a service → Check now** runs an immediate check.
4. Open **Change inbox** to compare previous and updated wording. Mark a revision as reviewed when you are done. Open the agreement to read the complete dated snapshots.

The tracker reads publicly accessible HTML and plain text up to 3 MB per response. Pages that require authentication, a JavaScript renderer, or a PDF reader may need a different public terms URL. Failed checks retain the last successful snapshot. Topic labels come from words in the changed passages. You decide whether the change warrants action.

## Start and share a petition

```sh
npm start
```

The included service listens on **http://127.0.0.1:4173** by default. Opening that address shows a clearly labeled example workspace with fictional services. Its practice signatures and agreements stay in that browser’s example storage. The installed extension starts in a separate, empty personal workspace.

Open a revision in the personal workspace and choose **Find petitions** to look up existing campaigns for that revision. **Start petition** lets you specify the request, review the public source and excerpts, and choose a signature goal. After publication, copy the petition link. Anyone who can reach the server can read and sign that page, including people without the extension.

A loopback link works on the machine running the service. For cross-device campaigns, run the service behind an HTTPS reverse proxy, preserve the external Host header, and point each extension’s **Settings → Petition server** to the shared HTTPS origin. Use a persistent directory for SQLite.

```sh
HOST=127.0.0.1 PORT=4173 PUBLIC_ORIGIN=https://petitions.example.org DATA_DIR=/var/lib/fineprint npm start
```

The hostname above is an example. This project includes the server and requires a host for public use. The server accepts organizer-submitted petitions. It counts distinct email addresses per petition using a keyed hash. Email ownership is unverified. Back up the database with a SQLite-aware backup or stop the service before copying its data directory.

## Data handling

- Agreement text, signup suggestions, saved campaign references, and review status stay in the extension’s local storage. The signup detector reads button labels, form structure, and public terms links. It does not read passwords or typed form values.
- Snapshot requests go directly from Chrome to the terms site with credentials omitted.
- Looking up petitions sends a fingerprint derived from the terms URL and the two version hashes to the configured server.
- Publishing sends the service name, terms URL, selected change excerpts, title, requested action, signature goal, and change fingerprint. The petition page displays the excerpts and links to the source.
- Signing sends an email address to the petition server. The database stores only its petition-specific keyed hash. Public responses include an aggregate count.

## Verification

```sh
npm test
```

The regression tests cover duplicate and concurrent signature submissions, idempotent petition publication, persistence after restart, revision fingerprints, rollbacks, and URL handling.

## Artwork

The dashboard illustration is bundled in `public/assets/briefing.webp`. It was created with built-in ImageGen using this prompt.

> Use case: illustration-story. Asset type: a compact editorial spot illustration in a consumer advocacy browser dashboard. Draw a beautiful tactile two-ink risograph still-life: a large slanting magnifying glass resting across a few fanned sheets of a legal agreement, lens on the upper right and handle diagonally down-left in foreground. Slightly oblique viewpoint, forms overlap visibly, chunky flat periwinkle blue planes and thin indigo engraved hatching and grain, an off-white paper surface, several dark ink strokes representing printed clauses and one amber highlight. Sophisticated midcentury science textbook illustration with precise and playful geometric silhouettes, restrained serigraph shadow, handmade printed edges. Compose as one cohesive low wide cluster occupying the canvas, generous breathing space around all edges. Only paper and magnifier. No actual text, no letters, no numerals, no labels, no border. Transparent background. Landscape aspect ratio 3:2.
