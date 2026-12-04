# Fineprint

Fineprint is a Chrome extension for keeping a personal record of service agreements. It saves dated snapshots, highlights changed wording, and connects both existing clauses and later revisions to petitions.

## Try the three-minute demo

1. Open the [Change inbox with Cedar Notes selected](https://gersh.github.io/tos_extension/#cedar-privacy). The first clause restricts notebook activity to operating the account. The revision allows advertising sharing unless a member opts out. Read the petition asking for explicit permission and choose **Sign petition**. The public count updates across browsers. A signature receipt stored in this browser lets you withdraw it.
2. Select **Clarity.fm** to show a petition about existing wording. The published clause tells customers to contact support for an incorrect charge on a cancelled call. The petition asks for automatic reversal within five business days. **GitHub** also shows a proposed amendment. **Relay Music** and **Forma Studio** show fictional revisions. **Prism Mail** shows what tracking looks like before a matching petition exists.
3. In the Chrome extension popup choose **Open demo inbox**. The sample workspace has six sites, six practice petitions and three sample revisions. Choose **Sign sample petition** to rehearse. Practice signatures stay on this device. Audience members can use the [public inbox](https://gersh.github.io/tos_extension/) to sign without installing anything.

To demonstrate automatic capture, open the [Cedar Notes signup fixture](https://gersh.github.io/tos_extension/sample/) with the extension loaded. Choose **Create account**, then **Publish revised terms**. Open the personal workspace’s **Change inbox** and select the Cedar Notes revision.

For an offline rehearsal with the local signing server, run `npm start` and `npm run demo:site` in separate terminals. Open [the local sample site](http://127.0.0.1:4174/), create the sample account, then publish the revised terms. In Fineprint choose **Agreements → Cedar Notes → Check now**, open its change history, and start a petition. Select **Fineprint petition server**, publish, then open the shareable page in a second browser to add a sample signature. **Restore original terms** on the sample site prepares the next run. In a reused Chrome profile, check the agreement again after restoring the terms.

## Install

Use Chrome 116 or newer. Open `chrome://extensions`, enable **Developer mode**, choose **Load unpacked**, and select the **dist** folder. The downloadable **release/fineprint.zip** contains the same extension. Unzip it before using Load unpacked.

To build from source, use Node.js 22.13 or newer.

```sh
npm ci
npm run build
```

## Build from a GitHub repository

The **Build Chrome extension** GitHub Actions workflow runs on pushes to `main` and can be started from **Actions → Build Chrome extension → Run workflow**. Download the **fineprint-chrome** artifact from a successful run, unzip it, and load the folder containing `manifest.json` in Chrome.

Official GitHub and local builds use the public [Fineprint petitions repository](https://github.com/gersh/tos_petitions) as the default catalog and publishing destination. A GitHub build from a fork defaults to the fork’s repository. Set the workflow’s `default_repository` input or the repository variable `FINEPRINT_DEFAULT_REPOSITORY` to choose a different default. For a local build, edit `fineprint.config.json` or use the same environment variable.

```sh
FINEPRINT_DEFAULT_REPOSITORY=your-org/petitions npm run build
```

Upgrading an official build switches workspaces that followed only the former default, `gersh/tos_extension`, to the public catalog. Custom follow lists and saved publishing destinations carry over.

## Track and review

1. Reload Fineprint in `chrome://extensions` after upgrading an unpacked install. Approve Chrome’s site and notification permissions and refresh an already-open page to start scanning it.
2. Visit a site. Fineprint looks for a published terms link in the page, its homepage, or its legal directory. **Agreements** lists tracked policies and sites needing a link. Each site is recorded by origin. Repeat visits share an agreement record. A signup action, when detected, is recorded separately from an ordinary visit.
3. Policy capture follows HTTP redirects, HTML refreshes, and simple literal JavaScript redirects. **Open terms of service** in the popup opens the resolved document. **Settings → Diagnostic log** shows recent captures, redirects, failures, and notification events.
4. Fineprint checks for changes daily while Chrome runs, on revisits at least an hour after the last check, and when you select **Check now**. A Chrome notification opens the exact revision. The toolbar badge counts unread changes. Chrome and the operating system control banner delivery.
5. Turn off automatic discovery or desktop notifications independently in Settings. Snapshots and review history stay on this device.

The tracker reads publicly accessible HTML and plain text up to 3 MB per response. Sites that hide terms behind a login, PDF viewer, or JavaScript app may require a different public terms link. Failed checks retain the last successful snapshot.

## Analyze a change

Open **Change inbox → Review change → Analyze in ChatGPT** or **Analyze in Claude**. These actions work directly from the extension, with the user's preferred hosted chat account. Each link opens the provider with a prompt containing the service name and the before-and-after excerpts. Fineprint also copies the prompt for pasting if sign-in or the provider drops the prefill. Long prompts open a clean chat and use the clipboard. **Preview prompt** shows exactly what the action shares. The answer appears in the chosen chat. No model installation, API key, or petition server is required for this flow.

**Use a local model (optional)** connects to LM Studio on this device. Choose a chat model, then **Generate local summary**. Fineprint saves the result with the revision. The extension tries loopback ports 1234 and 1235 only when you request local analysis. A custom port and preferred model ID can be set in **Settings → Local model settings**. [LM Studio local chat API](https://lmstudio.ai/docs/developer/rest/chat)

## Petition an existing clause or a revision

- **Existing terms:** Open **Agreements**, select a service, and choose **Start a petition about these terms**. Copy the exact clause from **Read the saved terms**, enter the remedy and supporter goal, and review the publication destination. The first saved snapshot is sufficient.
- **Changed terms:** Open a revision in **Change inbox** and choose **Start petition**. The petition carries both the previous and updated wording.

Choose **Draft with ChatGPT** or **Draft with Claude** in either petition form. The prompt asks for an explanation, a title, and a concrete remedy. It includes the source URL, snapshot date, and any title or request you have started. For existing terms, it includes the quoted clause and surrounding wording, or the first 24,000 characters of the snapshot if you have yet to choose a clause. For revisions, it includes excerpts of the previous and updated wording. Use **Preview prompt** to inspect it. A long prompt opens a blank chat for pasting. Copy the suggested wording back into the petition to edit it. Both providers use prompt links in their own examples. [OpenAI Academy](https://academy.openai.com/public/resources/chatgpt-foundations-webinar-resource-guide) · [Claude Academy](https://academy.claude.com/use-cases/compare-and-analyze-competing-options)

**Service contact email** suggests an address published in the terms and prioritizes legal or terms contacts. Review the suggestion, enter another published address, or clear the field. **Draft email to…** opens your email app with the recipient, subject, request, and terms link filled in. After publication, the extension and shareable petition page also include the campaign link in the email. Sending happens in your email app. If the terms give no email address, use **Find a contact in the original terms**.

### GitHub publication and discovery

1. Open **Petitions → Manage repositories** to change the catalogs you follow or the default publishing destination. Both start at `gersh/tos_petitions`. If you publish in your own repository, you can propose your petition for inclusion in the public catalog.
2. Fineprint reads public catalogs anonymously. Choose a public repository with Issues enabled. GitHub handles sign-in when you post.
3. In the petition form choose **GitHub repository → Prepare GitHub issue → Open issue on GitHub**. Review the title, remedy and source evidence, then submit the issue on GitHub. For long drafts, **Copy issue text** supplies the complete body. Paste the resulting issue URL back into Fineprint to save it immediately. Supporters can add a 👍 to the original issue.
4. **Change inbox** and **Petitions → From followed repositories** show campaigns about a tracked terms URL or a known alias. Matching happens on the device. Catalogs refresh every six hours while Chrome runs. **Refresh** checks immediately. **Find petitions** on a revision matches its fingerprint.
5. Expand **Propose inclusion in another repository**, enter its name and choose **Prepare GitHub proposal**. The editor link opens the correct branch and file on GitHub. Copy the prepared catalog, commit to a new branch, and open the pull request. The target maintainer decides whether to merge.

A repository can host a catalog without hosting the extension code. Fineprint finds open issues labeled `fineprint-petition`, checks the 100 most recently created open issues for petition metadata (including visitor submissions), and resolves issue links in `fineprint/petitions.json` on the default branch. A missing file means there are no curated links. For example:

```json
{
  "version": 1,
  "issues": ["https://github.com/your-org/petitions/issues/24"]
}
```

References to the same issue are deduplicated. Closing a GitHub issue removes it from refreshed discovery results.

### Fineprint petition server

Choose **Fineprint petition server** in the same form for email-based signatures. Run `npm start` for the included local server at **http://127.0.0.1:4173**. The example workspace stores its practice signatures in browser storage. The public demo uses a separate hosted signature service that stores a petition-specific digest of a random browser receipt and returns the aggregate count.

For cross-device signing, run the service behind an HTTPS reverse proxy, preserve the external Host header, and point participating extensions’ **Settings → Petition server** to that HTTPS origin. Use a persistent directory for SQLite.

```sh
HOST=127.0.0.1 PORT=4173 PUBLIC_ORIGIN=https://petitions.example.org DATA_DIR=/var/lib/fineprint npm start
```

The hostname above is an example. The server counts distinct email addresses per petition using a keyed hash. Email ownership is unverified. Back up the database with a SQLite-aware backup or stop the service before copying its data directory.

## Data handling

- Visited site origins, detected signup dates, public terms links, snapshots, local summaries, and the last 100 diagnostic events are stored on the device. Discovery inspects link labels and signup controls. It does not read typed form values. Incognito tabs are excluded from automatic discovery.
- Snapshot requests go directly to the terms site with credentials omitted. Selecting a hosted chat shares the prepared prompt with that provider, and prompt-bearing URLs can appear in browser history. Local analysis calls the loopback model server.
- Following a GitHub catalog requests its issues and curated references. GitHub receives the repository and issue identifiers. Matching them to agreements happens in the extension. Publishing a GitHub petition shares the issue text and its matching metadata with people who have repository access. Inclusion PRs add the original issue URL.
- Looking up server-hosted petitions sends a fingerprint derived from the terms URL and the two version hashes to the configured server.
- Publishing sends the service name, terms URL, cited wording, title, requested action, supporter goal, fingerprint, and any service contact email you choose to include. Supporters can use that address to draft a message to the service.
- Signing sends an email address to the petition server. The database stores only its petition-specific keyed hash. Public responses include an aggregate count.

## Verification

`npm run test:demo` rehearses signup, a terms revision, petition publication, a supporter signature, and a duplicate submission in disposable Chrome profiles against a real local signing server. It accepts the same `TEST_CHROME` executable override as the extension tests below.

```sh
npm test
```

The regression tests cover GitHub catalog parsing, filtered discovery, prefilled GitHub issue links, cross-repository editor proposals, first-snapshot petitions, duplicate and concurrent signature submissions, idempotent petition publication, persistence after restart, revision fingerprints, rollbacks, and URL handling.

Run `npx playwright-core install chromium` and `npm run test:chrome` for an isolated unpacked-extension test. The test opens the issue draft, checks its evidence, imports the posted issue, and verifies the proposal editor link against a simulated GitHub API. Set `TEST_CHROME` to use a Chrome for Testing executable already on disk. Set `FINEPRINT_QA_MODEL` to an available LM Studio model ID to also exercise real local inference using a fictional agreement.

## Artwork

The dashboard illustration is bundled in `public/assets/briefing.webp`. It was created with built-in ImageGen using this prompt.

> Use case: illustration-story. Asset type: a compact editorial spot illustration in a consumer advocacy browser dashboard. Draw a beautiful tactile two-ink risograph still-life: a large slanting magnifying glass resting across a few fanned sheets of a legal agreement, lens on the upper right and handle diagonally down-left in foreground. Slightly oblique viewpoint, forms overlap visibly, chunky flat periwinkle blue planes and thin indigo engraved hatching and grain, an off-white paper surface, several dark ink strokes representing printed clauses and one amber highlight. Sophisticated midcentury science textbook illustration with precise and playful geometric silhouettes, restrained serigraph shadow, handmade printed edges. Compose as one cohesive low wide cluster occupying the canvas, generous breathing space around all edges. Only paper and magnifier. No actual text, no letters, no numerals, no labels, no border. Transparent background. Landscape aspect ratio 3:2.
