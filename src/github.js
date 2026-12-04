import {
  CATALOG_PATH,
  LABEL,
  repoName,
  issueRef,
  issueBody,
  readIssue,
  encodeText,
  decodeText,
  parseCatalog,
} from "./catalog.js";

export function github(token = "", fetcher = fetch) {
  async function api(path, { method = "GET", body, missing = false } = {}) {
    const res = await fetcher("https://api.github.com" + path, {
      method,
      redirect: "error",
      credentials: "omit",
      cache: "no-store",
      referrerPolicy: "no-referrer",
      signal: AbortSignal.timeout(20000),
      headers: {
        Accept: "application/vnd.github+json",
        ...(token ? { Authorization: "Bearer " + token } : {}),
        ...(body ? { "Content-Type": "application/json" } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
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
              ? " Check the repository name and token access."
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
    const [own, index] = await Promise.all([ownIssues(repo), catalog(repo)]);
    const items = new Map(),
      warnings = [];
    for (const i of own) {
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
  async function publish(repo, p) {
    if (!token)
      throw new Error("Add a GitHub token in repository settings to publish.");
    const path = pathFor(repo),
      body = issueBody(p);
    const info = await api(path);
    if (!info.has_issues || !info.permissions?.push)
      throw new Error(
        "Choose a repository you can write to with Issues enabled.",
      );
    // A retry can recover an issue created before a lost response.
    for (const i of await ownIssues(repo)) {
      let known;
      try {
        known = readIssue(i);
      } catch {
        continue;
      }
      if (known?.id === p.id) {
        if (i.body !== body || i.title !== p.title)
          throw new Error(
            "This draft already published a different version at " + known.url,
          );
        return known;
      }
    }
    if (!(await api(path + "/labels/" + LABEL, { missing: true }))) {
      try {
        await api(path + "/labels", {
          method: "POST",
          body: {
            name: LABEL,
            color: "6656cf",
            description: "Petitions followed by Fineprint",
          },
        });
      } catch (e) {
        if (
          e.status !== 422 ||
          !(await api(path + "/labels/" + LABEL, { missing: true }))
        )
          throw e;
      }
    }
    const issue = await api(path + "/issues", {
      method: "POST",
      body: { title: p.title, body, labels: [LABEL] },
    });
    return readIssue(issue);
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
  async function propose(target, petition) {
    if (!token)
      throw new Error(
        "Add a GitHub token in repository settings to propose a petition.",
      );
    target = repoName(target);
    const ref = issueRef(petition.url);
    if (ref.repo === target)
      throw new Error(
        "This repository already publishes the original petition.",
      );
    const targetPath = pathFor(target),
      base = await api(targetPath);
    const baseBranch = base.default_branch,
      baseCommit = await api(
        targetPath + "/commits/" + encodeURIComponent(baseBranch),
      );
    const index = await catalog(target, baseCommit.sha);
    if (index.data.issues.includes(ref.url))
      return {
        url:
          "https://github.com/" +
          target +
          "/blob/" +
          encodeURIComponent(baseBranch) +
          "/" +
          CATALOG_PATH,
        already: true,
      };
    let headRepo = target;
    if (!base.permissions?.push) {
      const me = await api("/user");
      headRepo = repoName(me.login + "/" + base.name);
      let fork = await api(pathFor(headRepo), { missing: true });
      if (!fork) {
        fork = await api(targetPath + "/forks", {
          method: "POST",
          body: { default_branch_only: true },
        });
        headRepo = repoName(fork.full_name);
      } else if (
        !fork.fork ||
        ![fork.parent?.full_name, fork.source?.full_name].some(
          (name) => name?.toLowerCase() === target,
        )
      ) {
        throw new Error(
          "A repository with this name already exists in your account and is not a fork of the target.",
        );
      }
    }
    const owner = headRepo.split("/")[0],
      branch =
        "fineprint/include-" +
        ref.repo.replace("/", "-") +
        "-" +
        ref.number +
        "-" +
        target.replace("/", "-");
    const head = owner + ":" + branch;
    const pullsPath = targetPath + "/pulls";
    const existing = () =>
      api(
        pullsPath +
          "?state=open&base=" +
          encodeURIComponent(baseBranch) +
          "&head=" +
          encodeURIComponent(head),
      );
    const [open] = await existing();
    if (open) return { url: open.html_url };
    const hp = pathFor(headRepo),
      branchPath = hp + "/git/ref/heads/" + branch;
    let headRef = await api(branchPath, { missing: true });
    if (!headRef) {
      try {
        headRef = await api(hp + "/git/refs", {
          method: "POST",
          body: { ref: "refs/heads/" + branch, sha: baseCommit.sha },
        });
      } catch (e) {
        headRef = await api(branchPath, { missing: true });
        if (!headRef)
          throw new Error(
            e.message +
              " If GitHub is preparing a new fork, retry once it is ready.",
          );
      }
    }
    const desired =
      JSON.stringify(
        { ...index.data, issues: [...index.data.issues, ref.url] },
        null,
        2,
      ) + "\n";
    if (headRef.object.sha === baseCommit.sha) {
      await api(hp + "/contents/" + CATALOG_PATH, {
        method: "PUT",
        body: {
          message: "Include petition " + ref.repo + "#" + ref.number,
          branch,
          content: encodeText(desired),
          ...(index.sha ? { sha: index.sha } : {}),
        },
      });
    } else {
      // Never push over other work or propose unrelated changes from an existing branch.
      const commit = await api(hp + "/commits/" + headRef.object.sha);
      const entry = await catalog(headRepo, headRef.object.sha);
      const parent =
        commit.parents?.length === 1 ? commit.parents[0].sha : null;
      if (parent && parent !== baseCommit.sha) {
        const ancestry = await api(
          targetPath + "/compare/" + parent + "..." + baseCommit.sha,
        );
        if (ancestry.merge_base_commit?.sha !== parent)
          throw new Error(
            "The proposal branch has diverged. Use the GitHub editor to prepare a fresh proposal.",
          );
      }
      const original = parent ? await catalog(target, parent) : null;
      const expected = original && {
        ...original.data,
        issues: [...original.data.issues, ref.url],
      };
      if (
        commit.files?.length !== 1 ||
        commit.files[0].filename !== CATALOG_PATH ||
        !expected ||
        JSON.stringify(entry.data) !== JSON.stringify(expected)
      )
        throw new Error(
          "The proposal branch contains other changes. Review it on GitHub before continuing.",
        );
    }
    try {
      const pr = await api(pullsPath, {
        method: "POST",
        body: {
          head,
          base: baseBranch,
          title: "Include petition " + ref.repo + "#" + ref.number,
          body:
            "Please include this existing petition in the Fineprint catalog. Support stays on the original issue.\n\n" +
            ref.url,
        },
      });
      return { url: pr.html_url };
    } catch (e) {
      const [duplicate] = await existing();
      if (duplicate) return { url: duplicate.html_url };
      throw e;
    }
  }
  return { feed, getIssue, publish, propose, webProposal };
}
