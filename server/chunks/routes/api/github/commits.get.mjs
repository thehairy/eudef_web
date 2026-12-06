import { d as defineEventHandler, j as getQuery, u as useRuntimeConfig, c as createError } from '../../../nitro/nitro.mjs';
import { b as requireSuperuser } from '../../../_/service.mjs';
import 'unhead/server';
import '../../../_/vue.mjs';
import 'unhead/legacy';
import 'unhead/plugins';
import 'node:http';
import 'node:https';
import 'node:events';
import 'node:buffer';
import 'node:fs';
import 'node:path';
import 'node:crypto';
import 'node:url';
import '@iconify/utils';
import 'consola';
import '../../../_/auth.mjs';
import '../../../_/db.mjs';
import 'drizzle-orm/mysql2';
import 'mysql2/promise';
import 'drizzle-orm';
import 'drizzle-orm/mysql-core';
import '../../../_/member-admin.mjs';
import '../../../_/people.mjs';

var __defProp = Object.defineProperty;
var __defNormalProp = (obj, key, value) => key in obj ? __defProp(obj, key, { enumerable: true, configurable: true, writable: true, value }) : obj[key] = value;
var __publicField = (obj, key, value) => __defNormalProp(obj, key + "" , value);
class GithubError extends Error {
  constructor(message, status = 502) {
    super(message);
    __publicField(this, "status", status);
  }
}
const PER_PAGE = 30;
const TTL_MS = 10 * 6e4;
const TIMEOUT_MS = 1e4;
const TRAILER = /^(?:co-authored-by|signed-off-by|claude-session|reviewed-by|generated with|🤖)\b|^https:\/\/claude\.ai\/code\/session_/i;
function parseCommitMessage(message) {
  var _a, _b;
  const lines = message.replace(/\r\n/g, "\n").split("\n");
  let title = ((_a = lines.shift()) != null ? _a : "").trim();
  let rest = lines.filter((l) => !TRAILER.test(l.trim()));
  let pr = null;
  const merge = /^Merge pull request #(\d+)\b/.exec(title);
  if (merge) {
    pr = Number(merge[1]);
    while (rest.length && !rest[0].trim()) rest.shift();
    title = ((_b = rest.shift()) != null ? _b : title).trim();
  } else {
    const squash = /\s*\(#(\d+)\)\s*$/.exec(title);
    if (squash) {
      pr = Number(squash[1]);
      title = title.slice(0, squash.index).trim();
    }
  }
  rest = rest.map((l) => l.trimEnd());
  const body = rest.join("\n").replace(/\n{3,}/g, "\n\n").trim();
  return { title, body, pr };
}
function headers(cfg) {
  const h = {
    "Accept": "application/vnd.github+json",
    "X-GitHub-Api-Version": "2022-11-28",
    "User-Agent": "eudef-portal"
  };
  if (cfg.token) h.Authorization = `Bearer ${cfg.token}`;
  return h;
}
async function ghFetch(cfg, path) {
  let res;
  try {
    res = await fetch(`${cfg.apiBase}/repos/${cfg.repo}${path}`, { headers: headers(cfg), signal: AbortSignal.timeout(TIMEOUT_MS) });
  } catch {
    throw new GithubError("GitHub ist gerade nicht erreichbar.");
  }
  if (res.ok) return res;
  if ((res.status === 403 || res.status === 429) && res.headers.get("x-ratelimit-remaining") === "0") {
    throw new GithubError("Das Abfragelimit von GitHub ist erreicht. Sp\xE4ter erneut versuchen oder NUXT_GITHUB_TOKEN setzen.", 503);
  }
  if (res.status === 404) throw new GithubError(`Repo oder Zweig nicht gefunden (${cfg.repo}).`, 404);
  throw new GithubError(`GitHub antwortet mit Status ${res.status}.`);
}
function toEntry(cfg, c) {
  var _a, _b, _c, _d, _e, _f, _g, _h;
  const { title, body, pr } = parseCommitMessage(c.commit.message);
  return {
    sha: c.sha,
    shortSha: c.sha.slice(0, 7),
    url: c.html_url,
    title,
    body,
    pr,
    prUrl: pr ? `https://github.com/${cfg.repo}/pull/${pr}` : null,
    author: (_d = (_c = (_a = c.author) == null ? void 0 : _a.login) != null ? _c : (_b = c.commit.author) == null ? void 0 : _b.name) != null ? _d : "unbekannt",
    date: (_h = (_g = (_e = c.commit.committer) == null ? void 0 : _e.date) != null ? _g : (_f = c.commit.author) == null ? void 0 : _f.date) != null ? _h : ""
  };
}
function mentionedPrs(messages) {
  const out = /* @__PURE__ */ new Set();
  for (const m of messages) for (const x of m.matchAll(/\(#(\d+)\)/g)) out.add(Number(x[1]));
  return out;
}
async function fetchPending(cfg) {
  var _a;
  if (!cfg.liveBranch || cfg.liveBranch === cfg.branch) return null;
  const cmp = await ghFetch(cfg, `/compare/${encodeURIComponent(cfg.liveBranch)}...${encodeURIComponent(cfg.branch)}`);
  const ahead = (_a = (await cmp.json()).commits) != null ? _a : [];
  if (!ahead.length) return /* @__PURE__ */ new Set();
  const q = new URLSearchParams({ sha: cfg.liveBranch, per_page: "100" });
  const live = await (await ghFetch(cfg, `/commits?${q}`)).json();
  const prs = mentionedPrs(live.map((c) => c.commit.message));
  return new Set(ahead.filter((c) => {
    const pr = parseCommitMessage(c.commit.message).pr;
    return pr === null || !prs.has(pr);
  }).map((c) => c.sha));
}
async function fetchCommits(cfg, page) {
  var _a;
  const q = new URLSearchParams({ sha: cfg.branch, per_page: String(PER_PAGE), page: String(page) });
  const res = await ghFetch(cfg, `/commits?${q}`);
  const list = (await res.json()).map((c) => toEntry(cfg, c));
  const link = (_a = res.headers.get("link")) != null ? _a : "";
  return { list, hasMore: /rel="next"/.test(link) };
}
const cache = /* @__PURE__ */ new Map();
async function cached(key, load, now) {
  const hit = cache.get(key);
  if (hit && now - hit.at < TTL_MS) return { value: hit.value, at: hit.at, stale: false };
  try {
    const value = await load();
    cache.set(key, { at: now, value });
    return { value, at: now, stale: false };
  } catch (e) {
    if (hit) return { value: hit.value, at: hit.at, stale: true };
    throw e;
  }
}
async function loadCommitPage(cfg, page, now = Date.now()) {
  if (!/^[\w.-]+\/[\w.-]+$/.test(cfg.repo)) throw new GithubError("NUXT_GITHUB_REPO ist nicht gesetzt (owner/name).", 500);
  const base = `${cfg.repo}@${cfg.branch}`;
  const commits = await cached(`${base}#${page}`, () => fetchCommits(cfg, page), now);
  let pending = null;
  let pendingStale = false;
  try {
    const p = await cached(`${base}<${cfg.liveBranch}`, async () => {
      var _a;
      return [...(_a = await fetchPending(cfg)) != null ? _a : []];
    }, now);
    pending = cfg.liveBranch && cfg.liveBranch !== cfg.branch ? new Set(p.value) : null;
    pendingStale = p.stale;
  } catch {
    pending = null;
  }
  return {
    commits: commits.value.list.map((c) => ({ ...c, live: pending ? !pending.has(c.sha) : null })),
    hasMore: commits.value.hasMore,
    pendingCount: pending ? pending.size : null,
    fetchedAt: new Date(commits.at).toISOString(),
    stale: commits.stale || pendingStale,
    repoUrl: `https://github.com/${cfg.repo}`
  };
}

const commits_get = defineEventHandler(async (event) => {
  var _a, _b, _c;
  await requireSuperuser(event);
  const page = Math.min(Math.max(Number(getQuery(event).page) || 1, 1), 100);
  const gh = useRuntimeConfig(event).github;
  try {
    return await loadCommitPage({
      repo: String((_a = gh.repo) != null ? _a : ""),
      token: String((_b = gh.token) != null ? _b : ""),
      branch: String(gh.branch || "main"),
      liveBranch: String((_c = gh.liveBranch) != null ? _c : ""),
      apiBase: String(gh.apiBase || "https://api.github.com")
    }, page);
  } catch (e) {
    if (e instanceof GithubError) throw createError({ statusCode: e.status, message: e.message, data: { message: e.message } });
    throw e;
  }
});

export { commits_get as default };
//# sourceMappingURL=commits.get.mjs.map
