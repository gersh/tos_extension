import {
  CATALOG_PATH,
  LABEL,
  repoName,
  issueRef,
  readIssue,
  decodeText,
  parseCatalog,
} from "./catalog.js";

export function github(fetcher = fetch) {
  async function api(path, { missing = false } = {}) {
    const res = await fetcher("https://api.github.com" + path, {
      method: "GET",
      redirect: "error",
      credentials: "omit",
      cache: "no-store",
      referrerPolicy: "no-referrer",
      signal: AbortSignal.timeout(20000),
      headers: {
        Accept: "application/vnd.github+json",
      },
    });
    if (missing && res.status === 404) return null;
    const data = await res.json().catch(() => ({}));
    if (!res.ok)
      throw Object.assign(
        new Error(
          "GitHub " +
            res.status +
            ": " +
            (data.message || "Request failed.") +
            (res.status === 404
              ? " Check that the repository exists and is public."
              : ""),
        ),
        { status: res.status },
      );
    return data;
  }
  const pathFor = (repo) => "/repos/" + repoName(repo);
  async function catalog(repo, ref) {
    const file = await api(
      pathFor(repo) +
        "/contents/" +
        CATALOG_PATH +
        (ref ? "?ref=" + encodeURIComponent(ref) : ""),
      { missing: true },
    );
    if (!file) return { data: { version: 1, issues: [] }, sha: null };
    if (file.type !== "file" || file.encoding !== "base64")
      throw new Error("Catalog must be a JSON file smaller than 1 MB.");
    return { data: parseCatalog(decodeText(file.content)), sha: file.sha };
  }
  async function ownIssues(repo, state = "open") {
    const rows = [];
    for (let page = 1; ; page++) {
      const batch = await api(
        pathFor(repo) +
          "/issues?labels=" +
          LABEL +
          "&state=" +
          state +
          "&per_page=100&page=" +
          page,
      );
      rows.push(...batch.filter((i) => !i.pull_request));
      if (batch.length < 100) return rows;
    }
  }
  async function getIssue(url) {
    const ref = issueRef(url);
    return readIssue(await api(pathFor(ref.repo) + "/issues/" + ref.number));
  }
  async function feed(repo) {
    // GitHub may omit labels when a visitor opens an issue in someone else's repository.
    const [own, recent, index] = await Promise.all([
      ownIssues(repo),
      api(
        pathFor(repo) +
          "/issues?state=open&per_page=100&sort=created&direction=desc",
      ),
      catalog(repo),
    ]);
    const items = new Map(),
      warnings = [];
    for (const i of new Map(
      [...own, ...recent].map((i) => [i.number, i]),
    ).values()) {
      try {
        const p = readIssue(i);
        if (p) items.set(p.url, p);
      } catch {
        warnings.push("Invalid petition on issue #" + i.number);
      }
    }
    const urls = index.data.issues.filter((u) => !items.has(u));
    for (let i = 0; i < urls.length; i += 4) {
      await Promise.all(
        urls.slice(i, i + 4).map(async (url) => {
          try {
            const p = await getIssue(url);
            if (p) items.set(p.url, p);
          } catch (e) {
            warnings.push(url + " — " + e.message);
          }
        }),
      );
    }
    return { items: [...items.values()], warnings };
  }
  async function webProposal(target, petition) {
    target = repoName(target);
    const ref = issueRef(petition.url);
    if (target === ref.repo)
      throw new Error("This repository already publishes the petition.");
    const info = await api(pathFor(target)),
      branch = info.default_branch;
    const index = await catalog(target, branch),
      web = "https://github.com/" + target;
    if (index.data.issues.includes(ref.url))
      return {
        already: true,
        url: web + "/blob/" + encodeURIComponent(branch) + "/" + CATALOG_PATH,
      };
    const text =
      JSON.stringify(
        { ...index.data, issues: [...index.data.issues, ref.url] },
        null,
        2,
      ) + "\n";
    const url = index.sha
      ? web + "/edit/" + encodeURIComponent(branch) + "/" + CATALOG_PATH
      : web +
        "/new/" +
        encodeURIComponent(branch) +
        "?filename=" +
        encodeURIComponent(CATALOG_PATH);
    return { text, url };
  }
  return { feed, getIssue, webProposal };
}
