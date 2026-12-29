import { execFile } from "node:child_process";
import crypto from "node:crypto";
import { promises as fs } from "node:fs";
import path from "node:path";
import matter from "gray-matter";
import { z } from "zod";
import { unified } from "unified";
import remarkParse from "remark-parse";
import remarkGfm from "remark-gfm";
import remarkRehype from "remark-rehype";
import rehypeRaw from "rehype-raw";
import rehypeSlug from "rehype-slug";
import rehypeShiki from "@shikijs/rehype";
import rehypeStringify from "rehype-stringify";
import { site } from "../site.config";

const ROOT = process.cwd();
const POSTS_DIR = path.join(ROOT, "_posts");
const APP_DIR = path.join(ROOT, "_app");
const ASSETS_DIR = path.join(ROOT, "assets");
const GEN_DIR = path.join(ROOT, "stage");
const OUT_DIR = path.join(ROOT, "src", "generated");
const CACHE_DIR = path.join(ROOT, ".cache", "content");
const CACHE_VERSION = 1;
const POST_CONCURRENCY = 8;

const POST_FILE_RE = /^(\d{4})-(\d{2})-(\d{2})-(.+)\.md$/i;

type TocItem = { id: string; text: string; level: number };

type PostMeta = {
  slug: string;
  title: string;
  date: string;
  dateLabel: string;
  categories: string[];
  permalink: string;
  excerpt: string;
  readingTime: number;
  visible: boolean;
  comments: boolean;
  toc: TocItem[];
  prev?: { title: string; permalink: string };
  next?: { title: string; permalink: string };
  related: { title: string; permalink: string; dateLabel: string }[];
};

type CategoryNode = {
  path: string;
  name: string;
  count: number;
  posts: string[];
  children: CategoryNode[];
};

type AppEntry = {
  slug: string;
  title: string;
  date: string;
  dateLabel: string;
  permalink: string;
  visible: boolean;
};

type MusicTrack = { name: string; src: string };

const PostFrontmatter = z
  .object({
    title: z.string().min(1),
    date: z.unknown().optional(),
    categories: z.union([z.string(), z.array(z.string())]).optional(),
    comments: z.unknown().optional(),
    visible: z.unknown().optional(),
  })
  .passthrough();

const AppFrontmatter = z
  .object({
    title: z.string().min(1),
    date: z.unknown().optional(),
    permalink: z.string().min(1),
    visible: z.unknown().optional(),
  })
  .passthrough();

// Self-contained Vite apps under _app/<name> describe themselves with
// app-meta.json. Their production build is staged into stage/app/<name>/.
const BuildableAppMeta = z
  .object({
    title: z.string().min(1),
    date: z.unknown().optional(),
    permalink: z.string().min(1),
    visible: z.unknown().optional(),
  })
  .passthrough();

type BuildableApp = {
  dir: string;
  name: string;
  title: string;
  date: Date;
  permalink: string;
  visible: boolean;
};

function toBool(value: unknown, fallback = true): boolean {
  if (value === undefined || value === null) return fallback;
  if (typeof value === "boolean") return value;
  return String(value).trim().toLowerCase() !== "false";
}

function toCategories(value: unknown): string[] {
  if (Array.isArray(value)) {
    return value.map((v) => String(v).trim()).filter(Boolean);
  }
  if (typeof value === "string") {
    return value.trim().split(/\s+/).filter(Boolean);
  }
  return [];
}

function parseDate(value: unknown, fallback?: string): Date {
  const raw = String(value ?? fallback ?? "").trim();
  const match = raw.match(
    /^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{2}):(\d{2})(?::(\d{2}))?)?\s*(Z|[+-]\d{2}:?\d{2})?$/,
  );
  if (match) {
    const [, y, mo, d, h = "00", mi = "00", s = "00", tz] = match;
    const parts = [y, mo, d, h, mi, s].map(Number) as [number, number, number, number, number, number];
    if (tz) {
      // Deterministic: build the instant from an explicit offset.
      const iso = `${y}-${mo}-${d}T${h}:${mi}:${s}${tz === "Z" ? "Z" : tz.includes(":") ? tz : `${tz.slice(0, 3)}:${tz.slice(3)}`}`;
      const parsed = new Date(iso);
      if (!Number.isNaN(parsed.getTime())) return parsed;
    }
    // Posts without an offset are written in Asia/Seoul.
    return new Date(Date.UTC(parts[0], parts[1] - 1, parts[2], parts[3] - 9, parts[4], parts[5]));
  }
  const parsed = new Date(raw);
  if (Number.isNaN(parsed.getTime())) throw new Error(`Unparseable date: ${raw}`);
  return parsed;
}

const dateLabelFormatter = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Seoul",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

function toDateLabel(date: Date): string {
  return dateLabelFormatter.format(date);
}

async function mapLimit<T, R>(items: T[], limit: number, fn: (item: T) => Promise<R>): Promise<R[]> {
  const results = new Array<R>(items.length);
  let next = 0;
  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    for (;;) {
      const index = next++;
      if (index >= items.length) return;
      results[index] = await fn(items[index]);
    }
  });
  await Promise.all(workers);
  return results;
}

async function walk(dir: string, skipDirs?: Set<string>): Promise<string[]> {
  const entries = await fs.readdir(dir, { withFileTypes: true });
  const files: string[] = [];
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (skipDirs?.has(full)) continue;
      files.push(...(await walk(full, skipDirs)));
    } else {
      files.push(full);
    }
  }
  return files;
}

/* -------------------------------------------------------------------------- */
/* Liquid shim                                                                */
/* -------------------------------------------------------------------------- */

function protectRaw(src: string): { text: string; restore: (s: string) => string } {
  const blocks: string[] = [];
  let text = src.replace(/{%-?\s*raw\s*-?%}([\s\S]*?){%-?\s*endraw\s*-?%}/g, (_m, inner: string) => {
    const index = blocks.push(inner) - 1;
    return `\u0000RAW${index}\u0000`;
  });
  return {
    text,
    restore: (s: string) => s.replace(/\u0000RAW(\d+)\u0000/g, (_m, i: string) => blocks[Number(i)] ?? ""),
  };
}

function liquidShim(src: string, file: string): string {
  const raw = protectRaw(src);
  let text = raw.text
    .replace(
      /{{\s*(["'])([^"']+)\1\s*\|\s*relative_url\s*}}/g,
      (_m, _q: string, p: string) => `${site.base}${p.replace(/^\//, "")}`,
    )
    .replace(/{{[^}]*}}/g, (m) => {
      throw new Error(`${file}: unsupported Liquid output ${m}`);
    })
    .replace(/{%[^%]*%}/g, (m) => {
      throw new Error(`${file}: unsupported Liquid tag ${m}`);
    });
  text = raw.restore(text);
  return text;
}

/* -------------------------------------------------------------------------- */
/* Math protection (Kramdown style \\( \\) and $$..$$ pass through)             */
/* -------------------------------------------------------------------------- */

function protectMath(src: string): { text: string; restore: (s: string) => string } {
  const blocks: string[] = [];
  const stash = (raw: string) => `MATHPLACEHOLDER${blocks.push(raw) - 1}END`;
  const text = src
    .replace(/```[\s\S]*?```|`[^`\n]*`/g, (code) => code)
    .replace(/\$\$[\s\S]+?\$\$/g, (math) => stash(math))
    .replace(/\\\([\s\S]+?\\\)/g, (math) => stash(math))
    .replace(/\\\[[\s\S]+?\\\]/g, (math) => stash(math));
  return {
    text,
    restore: (s: string) => s.replace(/MATHPLACEHOLDER(\d+)END/g, (_m, i: string) => blocks[Number(i)] ?? ""),
  };
}

/* -------------------------------------------------------------------------- */
/* Markdown                                                                   */
/* -------------------------------------------------------------------------- */

const processor = unified()
  .use(remarkParse)
  .use(remarkGfm)
  .use(remarkRehype, { allowDangerousHtml: true })
  .use(rehypeRaw)
  .use(rehypeSlug)
  .use(rehypeShiki, {
    themes: { light: "github-light", dark: "github-dark" },
    defaultColor: "light",
    fallbackLanguage: "text",
  })
  .use(rehypeStringify, { allowDangerousHtml: true });

function stripHtml(html: string): string {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\s+/g, " ")
    .trim();
}

function buildToc(html: string): TocItem[] {
  const items: TocItem[] = [];
  const re = /<h([23])[^>]*\bid="([^"]+)"[^>]*>([\s\S]*?)<\/h\1>/g;
  let match: RegExpExecArray | null;
  while ((match = re.exec(html))) {
    items.push({ level: Number(match[1]), id: match[2], text: stripHtml(match[3]) });
  }
  return items;
}

const imageRefRe = /\bsrc="(\/(?:assets|contents)\/[^"]+)"/g;

async function assertImagesExist(html: string, file: string): Promise<string[]> {
  const missing: string[] = [];
  for (const match of html.matchAll(imageRefRe)) {
    const src = decodeURIComponent(match[1]).split("?")[0];
    const target = path.join(ROOT, src);
    try {
      await fs.access(target);
    } catch {
      missing.push(src);
    }
  }
  return missing.map((src) => `${path.relative(ROOT, file)} -> ${src}`);
}

/* -------------------------------------------------------------------------- */
/* Posts                                                                      */
/* -------------------------------------------------------------------------- */

type CompiledPost = { meta: PostMeta; html: string };

async function compilePost(file: string): Promise<CompiledPost | null> {
  const base = path.basename(file);
  const match = base.match(POST_FILE_RE);
  if (!match) return null;

  const [, y, mo, d, slug] = match;
  const raw = await fs.readFile(file, "utf8");
  const { data, content } = matter(raw);
  const parsed = PostFrontmatter.safeParse(data);
  if (!parsed.success) {
    throw new Error(
      `${path.relative(ROOT, file)}: invalid frontmatter -> ${parsed.error.issues
        .map((i) => `${i.path.join(".") || "(root)"}: ${i.message}`)
        .join(", ")}`,
    );
  }

  const fm = parsed.data;
  const categories = toCategories(fm.categories);
  if (categories.length === 0) {
    throw new Error(`${path.relative(ROOT, file)}: "categories" is required for the permalink`);
  }
  const date = parseDate(fm.date, `${y}-${mo}-${d}`);
  const visible = toBool(fm.visible);
  const comments = toBool(fm.comments);

  // Cache the rendered HTML per source file. A warm cache makes `pnpm content`
  // near-instant for unchanged posts (CI restores .cache/content as well).
  const cacheKey = crypto
    .createHash("sha1")
    .update(`${CACHE_VERSION}\n${path.relative(ROOT, file)}\n${content}`)
    .digest("hex");
  const cacheFile = path.join(CACHE_DIR, `${cacheKey}.json`);

  let html: string | undefined;
  try {
    const cached = JSON.parse(await fs.readFile(cacheFile, "utf8")) as { html?: string };
    if (typeof cached.html === "string") {
      html = cached.html;
      cacheHits += 1;
    }
  } catch {
    // Cache miss.
  }

  if (html === undefined) {
    const shimmed = liquidShim(content, path.relative(ROOT, file));
    const math = protectMath(shimmed);
    html = math.restore(String(await processor.process(math.text)));
    cacheMisses += 1;
    await fs.mkdir(CACHE_DIR, { recursive: true });
    await fs.writeFile(cacheFile, JSON.stringify({ html }), "utf8");
  }

  const missing = await assertImagesExist(html, file);
  if (missing.length > 0) {
    warnings.push(...missing.map((m) => `missing image: ${m}`));
  }

  const text = stripHtml(html);
  const excerpt = text.length > 200 ? `${text.slice(0, 200).trimEnd()}…` : text;
  const words = text.length === 0 ? 0 : text.split(/\s+/).length;
  const readingTime = Math.max(1, Math.round(words / site.readingWordsPerMinute));

  const meta: PostMeta = {
    slug,
    title: fm.title,
    date: date.toISOString(),
    dateLabel: toDateLabel(date),
    categories,
    permalink: `/${categories.join("/")}/${slug}/`,
    excerpt,
    readingTime,
    visible,
    comments,
    toc: buildToc(html),
    related: [],
  };

  return { meta, html };
}

/* -------------------------------------------------------------------------- */
/* Category tree                                                              */
/* -------------------------------------------------------------------------- */

function buildCategoryTree(posts: PostMeta[]): { tree: CategoryNode[]; paths: string[] } {
  const roots: CategoryNode[] = [];
  const index = new Map<string, CategoryNode>();

  const ensure = (segments: string[]): CategoryNode => {
    const key = segments.join("/");
    const existing = index.get(key);
    if (existing) return existing;
    const node: CategoryNode = {
      path: key,
      name: segments[segments.length - 1],
      count: 0,
      posts: [],
      children: [],
    };
    index.set(key, node);
    if (segments.length === 1) {
      roots.push(node);
    } else {
      ensure(segments.slice(0, -1)).children.push(node);
    }
    return node;
  };

  for (const post of posts) {
    for (let i = 1; i <= post.categories.length; i++) {
      const node = ensure(post.categories.slice(0, i));
      node.count += 1;
      node.posts.push(post.permalink);
    }
  }

  const sort = (nodes: CategoryNode[]) => {
    nodes.sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
    nodes.forEach((n) => sort(n.children));
  };
  sort(roots);

  return { tree: roots, paths: [...index.keys()].sort() };
}

/* -------------------------------------------------------------------------- */
/* Apps                                                                       */
/* -------------------------------------------------------------------------- */

// Jekyll ran Liquid over these pages before; keep the handful of expressions
// they use working instead of shipping raw `{{ ... }}` to the browser.
function renderAppLiquid(
  html: string,
  ctx: { title: string; permalink: string; file: string },
): string {
  const values: Record<string, string> = {
    "page.title": ctx.title,
    "page.url": ctx.permalink,
    "site.name": site.author.name,
    "site.title": site.title,
    "site.url": site.url,
    "site.baseurl": "",
  };

  const rendered = html.replace(
    /\{\{\s*([\w.]+)\s*(?:\|\s*default:\s*(?:"([^"]*)"|'([^']*)'))?\s*\}\}/g,
    (_match, key: string, doubleQuoted: string | undefined, singleQuoted: string | undefined) => {
      const value = values[key.toLowerCase()];
      if (value !== undefined) return value;
      if (doubleQuoted !== undefined) return doubleQuoted;
      if (singleQuoted !== undefined) return singleQuoted;
      throw new Error(`${ctx.file}: unsupported liquid expression {{ ${key} }}`);
    },
  );

  const leftover = rendered.match(/\{\{|\{%/);
  if (leftover) {
    throw new Error(`${ctx.file}: unsupported liquid syntax near "${leftover[0]}"`);
  }
  return rendered;
}

const FRONTMATTER_RE = /^\uFEFF?---\r?\n[\s\S]*?\r?\n---[ \t]*(?:\r?\n|$)/;
const TEXT_ASSET_EXT = new Set([
  ".js",
  ".mjs",
  ".css",
  ".json",
  ".svg",
  ".webmanifest",
  ".txt",
  ".xml",
  ".dae",
  ".gltf",
  ".obj",
  ".mtl",
]);

function stripFrontMatter(text: string): string {
  return text.replace(FRONTMATTER_RE, "");
}

async function copyAppAsset(source: string, dest: string): Promise<void> {
  if (TEXT_ASSET_EXT.has(path.extname(source).toLowerCase())) {
    const raw = await fs.readFile(source, "utf8");
    const stripped = stripFrontMatter(raw);
    if (stripped !== raw) {
      await fs.writeFile(dest, stripped, "utf8");
      return;
    }
  }
  await fs.copyFile(source, dest);
}

async function fileExists(target: string): Promise<boolean> {
  try {
    await fs.access(target);
    return true;
  } catch {
    return false;
  }
}

function runAppCommand(command: string, args: string[], cwd: string, shell = false): Promise<void> {
  return new Promise((resolve, reject) => {
    execFile(
      command,
      args,
      { cwd, shell, maxBuffer: 16 * 1024 * 1024, windowsHide: true },
      (error, stdout, stderr) => {
        if (error) {
          const detail = `${stderr || ""}\n${stdout || ""}`.trim();
          reject(
            new Error(
              `${command} ${args.join(" ")} failed in ${path.relative(ROOT, cwd) || "."}` +
                `${detail ? `\n${detail}` : `\n${error.message}`}`,
            ),
          );
          return;
        }
        resolve();
      },
    );
  });
}

async function findBuildableApps(): Promise<BuildableApp[]> {
  const apps: BuildableApp[] = [];
  const entries = await fs.readdir(APP_DIR, { withFileTypes: true });

  for (const entry of entries) {
    if (!entry.isDirectory()) continue;
    const dir = path.join(APP_DIR, entry.name);
    const metaFile = path.join(dir, "app-meta.json");
    if (!(await fileExists(metaFile))) continue;

    const parsed = BuildableAppMeta.safeParse(JSON.parse(await fs.readFile(metaFile, "utf8")));
    if (!parsed.success) {
      throw new Error(
        `${path.relative(ROOT, metaFile)}: invalid app meta -> ${parsed.error.issues
          .map((issue) => `${issue.path.join(".") || "(root)"}: ${issue.message}`)
          .join(", ")}`,
      );
    }

    const fm = parsed.data;
    const permalink = fm.permalink.startsWith("/") ? fm.permalink : `/${fm.permalink}`;
    const expected = `/app/${entry.name}/`;
    if (permalink !== expected) {
      throw new Error(`${path.relative(ROOT, metaFile)}: permalink must be "${expected}" (got "${permalink}")`);
    }

    apps.push({
      dir,
      name: entry.name,
      title: fm.title,
      date: parseDate(fm.date),
      permalink,
      visible: toBool(fm.visible),
    });
  }

  return apps.sort((a, b) => a.name.localeCompare(b.name));
}

async function buildViteApp(app: BuildableApp): Promise<void> {
  const usePnpm = await fileExists(path.join(app.dir, "pnpm-lock.yaml"));
  const manager = usePnpm ? "pnpm" : "npm";
  const command = process.platform === "win32" ? `${manager}.cmd` : manager;
  const useShell = process.platform === "win32";
  const viteBin = path.join(app.dir, "node_modules", "vite", "bin", "vite.js");

  if (!(await fileExists(viteBin))) {
    console.log(`[content] installing dependencies for app "${app.name}"`);
    const args = usePnpm
      ? ["install", "--frozen-lockfile"]
      : ["ci", "--no-audit", "--no-fund"];
    await runAppCommand(command, args, app.dir, useShell);
  }

  console.log(`[content] building app "${app.name}"`);
  await runAppCommand(command, ["run", "build"], app.dir, useShell);
}

async function stageBuildableApp(app: BuildableApp, appOut: string): Promise<void> {
  await buildViteApp(app);

  const distDir = path.join(app.dir, "dist");
  if (!(await fileExists(path.join(distDir, "index.html")))) {
    throw new Error(`App "${app.name}" did not produce dist/index.html`);
  }

  const targetDir = path.join(appOut, app.name);
  await fs.rm(targetDir, { recursive: true, force: true });
  await fs.mkdir(targetDir, { recursive: true });
  await fs.cp(distDir, targetDir, { recursive: true, force: true });

  // `/app/<name>` resolves to the canonical `/app/<name>/` build.
  const alias = path.join(appOut, `${app.name}.html`);
  await fs.writeFile(
    alias,
    `<!doctype html><html lang="ko"><head><meta charset="utf-8"><title>${app.title}</title>` +
      `<link rel="canonical" href="${app.permalink}">` +
      `<meta http-equiv="refresh" content="0; url=${app.permalink}"></head>` +
      `<body><p><a href="${app.permalink}">${app.title}</a></p></body></html>\n`,
    "utf8",
  );
}

async function stageApps(): Promise<AppEntry[]> {
  const appOut = path.join(GEN_DIR, "app");
  await fs.rm(appOut, { recursive: true, force: true });
  await fs.mkdir(appOut, { recursive: true });

  const buildableApps = await findBuildableApps();
  const buildableDirs = new Set(buildableApps.map((app) => app.dir));
  const files = await walk(APP_DIR, buildableDirs);
  const appFiles: string[] = [];
  for (const file of files.filter((f) => f.endsWith(".html"))) {
    const raw = await fs.readFile(file, "utf8");
    if (raw.startsWith("---")) appFiles.push(file);
  }

  const entries: AppEntry[] = [];

  for (const file of appFiles) {
    const raw = await fs.readFile(file, "utf8");
    const { data, content } = matter(raw);
    const parsed = AppFrontmatter.safeParse(data);
    if (!parsed.success) {
      throw new Error(
        `${path.relative(ROOT, file)}: invalid app frontmatter -> ${parsed.error.issues
          .map((i) => `${i.path.join(".") || "(root)"}: ${i.message}`)
          .join(", ")}`,
      );
    }
    const fm = parsed.data;
    const permalink = fm.permalink.startsWith("/") ? fm.permalink : `/${fm.permalink}`;
    const hasTrailingSlash = permalink.endsWith("/");
    const name = permalink.replace(/\/+$/, "").split("/").pop() ?? "";
    const date = parseDate(fm.date);

    const target = hasTrailingSlash
      ? path.join(appOut, name, "index.html")
      : path.join(appOut, `${name}.html`);
    await fs.mkdir(path.dirname(target), { recursive: true });
    const html = renderAppLiquid(content.trimStart(), {
      title: fm.title,
      permalink,
      file: path.relative(ROOT, file),
    });
    await fs.writeFile(target, html, "utf8");

    // Copy sibling assets (everything except app entry HTML documents).
    const sourceDir = path.dirname(file);
    const isRootLevel = sourceDir === APP_DIR;
    const sourceFiles = isRootLevel
      ? (await fs.readdir(APP_DIR, { withFileTypes: true }))
          .filter((entry) => entry.isFile() && !entry.name.endsWith(".html"))
          .map((entry) => path.join(APP_DIR, entry.name))
      : (await walk(sourceDir)).filter(
          (candidate) => candidate !== file && !candidate.endsWith(".html"),
        );
    for (const asset of sourceFiles) {
      const rel = path.relative(sourceDir, asset);
      const dest = path.join(appOut, name, rel);
      await fs.mkdir(path.dirname(dest), { recursive: true });
      await copyAppAsset(asset, dest);
    }

    // Belt and braces: `/app/<name>` and `/app/<name>/` both resolve.
    if (!hasTrailingSlash) {
      const alias = path.join(appOut, name, "index.html");
      if (alias !== target) {
        await fs.mkdir(path.dirname(alias), { recursive: true });
        await fs.writeFile(
          alias,
          `<!doctype html><html lang="ko"><head><meta charset="utf-8"><title>${fm.title}</title>` +
            `<link rel="canonical" href="/app/${name}.html">` +
            `<meta http-equiv="refresh" content="0; url=/app/${name}.html"></head>` +
            `<body><p><a href="/app/${name}.html">${fm.title}</a></p></body></html>\n`,
          "utf8",
        );
      }
    }

    entries.push({
      slug: name,
      title: fm.title,
      date: date.toISOString(),
      dateLabel: toDateLabel(date),
      permalink,
      visible: toBool(fm.visible),
    });
  }

  for (const app of buildableApps) {
    await stageBuildableApp(app, appOut);
    entries.push({
      slug: app.name,
      title: app.title,
      date: app.date.toISOString(),
      dateLabel: toDateLabel(app.date),
      permalink: app.permalink,
      visible: app.visible,
    });
  }

  entries.sort((a, b) => b.date.localeCompare(a.date) || a.title.localeCompare(b.title));
  return entries;
}

/* -------------------------------------------------------------------------- */
/* Static bits                                                                */
/* -------------------------------------------------------------------------- */

async function stageVerificationFile(): Promise<void> {
  const source = path.join(ROOT, "googleacf4b0f40f4c4953.html");
  try {
    const raw = await fs.readFile(source, "utf8");
    const { content } = matter(raw);
    await fs.mkdir(GEN_DIR, { recursive: true });
    await fs.writeFile(path.join(GEN_DIR, "googleacf4b0f40f4c4953.html"), `${content.trim()}\n`, "utf8");
  } catch {
    // File is optional.
  }
}

async function collectMusic(): Promise<MusicTrack[]> {
  const dir = path.join(ASSETS_DIR, "music");
  try {
    const files = await fs.readdir(dir);
    return files
      .filter((f) => /\.(mp3|m4a|ogg|wav)$/i.test(f))
      .sort((a, b) => a.localeCompare(b, "en"))
      .map((file) => ({
        name: path.basename(file, path.extname(file)),
        src: `/assets/music/${encodeURIComponent(file)}`,
      }));
  } catch {
    return [];
  }
}

const warnings: string[] = [];
let cacheHits = 0;
let cacheMisses = 0;

/* -------------------------------------------------------------------------- */
/* Main                                                                       */
/* -------------------------------------------------------------------------- */

export async function buildContent(): Promise<void> {
  warnings.length = 0;
  cacheHits = 0;
  cacheMisses = 0;
  const startedAt = Date.now();

  const postFiles = (await walk(POSTS_DIR)).filter((f) => POST_FILE_RE.test(path.basename(f)));
  const compiled = (await mapLimit(postFiles, POST_CONCURRENCY, (file) => compilePost(file))).filter(
    (post): post is CompiledPost => post !== null,
  );

  const allPosts = compiled.map((p) => p.meta);
  allPosts.sort((a, b) => b.date.localeCompare(a.date) || a.slug.localeCompare(b.slug));

  const publicPosts = allPosts.filter((p) => p.visible);
  const publicByPermalink = new Map(publicPosts.map((p, i) => [p.permalink, i]));

  // prev (newer) / next (older) in date order, public only.
  for (const post of publicPosts) {
    const i = publicByPermalink.get(post.permalink) ?? -1;
    if (i < 0) continue;
    const newer = publicPosts[i - 1];
    const older = publicPosts[i + 1];
    if (newer) post.prev = { title: newer.title, permalink: newer.permalink };
    if (older) post.next = { title: older.title, permalink: older.permalink };
  }

  // Related: latest posts sharing the primary category.
  for (const post of publicPosts) {
    post.related = publicPosts
      .filter(
        (candidate) =>
          candidate.permalink !== post.permalink && candidate.categories[0] === post.categories[0],
      )
      .slice(0, 4)
      .map((candidate) => ({
        title: candidate.title,
        permalink: candidate.permalink,
        dateLabel: candidate.dateLabel,
      }));
  }

  const { tree, paths: categoryPaths } = buildCategoryTree(publicPosts);
  const apps = await stageApps();
  await stageVerificationFile();
  const music = await collectMusic();

  const totalPages = Math.max(1, Math.ceil(publicPosts.length / site.pagination.perPage));
  const pagePaths = Array.from({ length: totalPages - 1 }, (_, i) => `/page${i + 2}`);

  const renderPaths = [
    "/",
    ...pagePaths,
    "/category",
    ...categoryPaths.map((p) => `/category/${p}`),
    "/app",
    "/player",
    "/404",
    ...publicPosts.map((p) => p.permalink.replace(/\/$/, "")),
  ];
  // Visible posts only are listed, but every published post keeps its URL (hidden => noindex).
  const hiddenPaths = allPosts
    .filter((p) => !p.visible)
    .map((p) => p.permalink.replace(/\/$/, ""));
  const allRenderPaths = [...new Set([...renderPaths, ...hiddenPaths])];

  const payload = {
    generatedAt: new Date().toISOString(),
    posts: allPosts,
    categories: tree,
    categoryPaths,
    apps,
    music,
    pagination: { perPage: site.pagination.perPage, totalPages, totalPosts: publicPosts.length },
    renderPaths: allRenderPaths,
  };

  await fs.mkdir(OUT_DIR, { recursive: true });
  await fs.writeFile(path.join(OUT_DIR, "content.json"), `${JSON.stringify(payload, null, 2)}\n`, "utf8");

  const bodies: Record<string, string> = {};
  for (const post of compiled) bodies[post.meta.permalink] = post.html;
  await fs.writeFile(
    path.join(OUT_DIR, "post-bodies.json"),
    `${JSON.stringify(bodies, null, 2)}\n`,
    "utf8",
  );

  const seconds = ((Date.now() - startedAt) / 1000).toFixed(2);
  console.log(
    `[content] ${allPosts.length} posts (${publicPosts.length} public), ` +
      `${categoryPaths.length} categories, ${apps.length} apps, ${music.length} tracks in ${seconds}s ` +
      `(render cache: ${cacheHits} hit / ${cacheMisses} miss)`,
  );
  for (const warning of warnings) console.warn(`[content] warning: ${warning}`);

  if (process.argv.includes("--watch")) {
    console.log("[content] watching _posts, _app, assets/music ...");
    let timer: NodeJS.Timeout | undefined;
    const schedule = () => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => {
        buildContent().catch((error: unknown) => console.error("[content]", error));
      }, 200);
    };
    const ignoredWatchDirs = new Set(["node_modules", "dist", ".git", ".vite", ".cache"]);
    for (const dir of [POSTS_DIR, APP_DIR, path.join(ASSETS_DIR, "music")]) {
      try {
        // eslint-disable-next-line no-restricted-syntax
        const fsWatch = await import("node:fs");
        fsWatch.watch(dir, { recursive: true }, (_event, filename) => {
          if (filename) {
            const parts = String(filename).split(/[\\/]/);
            if (parts.some((part) => ignoredWatchDirs.has(part))) return;
          }
          schedule();
        });
      } catch (error) {
        console.warn(`[content] watch unavailable for ${dir}`, error);
      }
    }
  }
}

buildContent().catch((error: unknown) => {
  console.error("[content] failed:", error instanceof Error ? error.message : error);
  process.exit(1);
});
