import { promises as fs } from "node:fs";
import path from "node:path";

const ROOT = process.cwd();
const DIST = path.join(ROOT, "dist");
const LEGACY = path.join(ROOT, "_site");

async function walk(dir: string): Promise<string[]> {
  const entries = await fs.readdir(dir, { withFileTypes: true });
  const files: string[] = [];
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) files.push(...(await walk(full)));
    else files.push(full);
  }
  return files;
}

function toUrl(file: string, root: string): string {
  const rel = `/${path.relative(root, file).split(path.sep).join("/")}`;
  if (rel.endsWith("/index.html")) {
    const dir = rel.slice(0, -"index.html".length);
    return dir === "/" ? "/" : dir;
  }
  return rel;
}

function collect(fileList: string[], root: string): Set<string> {
  return new Set(fileList.filter((file) => file.endsWith(".html")).map((file) => toUrl(file, root)));
}

async function main(): Promise<void> {
  const distFiles = await walk(DIST);
  const actual = collect(distFiles, DIST);

  let expected: Set<string>;
  let source: string;
  try {
    expected = collect(await walk(LEGACY), LEGACY);
    source = "_site";
  } catch {
    console.warn("[verify] _site not found, checking required routes only");
    expected = new Set(["/", "/category/", "/app/", "/player/", "/googleacf4b0f40f4c4953.html"]);
    source = "built-in";
  }

  const missing = [...expected].filter((url) => !actual.has(url)).sort();
  const added = [...actual].filter((url) => !expected.has(url)).sort();

  const required = [
    ["/feed.xml", "feed"],
    ["/sitemap.xml", "sitemap"],
    ["/robots.txt", "robots"],
    ["/.nojekyll", "nojekyll"],
    ["/404.html", "404"],
  ] as const;
  const missingFiles = [];
  for (const [url, file] of required) {
    try {
      await fs.access(path.join(DIST, url));
    } catch {
      missingFiles.push(`${url} (${file})`);
    }
  }

  console.log(`[verify] legacy source: ${source}`);
  console.log(`[verify] expected ${expected.size} URLs, found ${actual.size}`);
  if (added.length > 0) console.log(`[verify] ${added.length} additional URLs (allowed)`);

  if (missing.length > 0 || missingFiles.length > 0) {
    if (missing.length > 0) console.error(`[verify] missing URLs:\n${missing.join("\n")}`);
    if (missingFiles.length > 0) console.error(`[verify] missing files:\n${missingFiles.join("\n")}`);
    process.exit(1);
  }

  console.log("[verify] OK — no missing URLs");
}

main().catch((error: unknown) => {
  console.error("[verify] failed:", error instanceof Error ? error.message : error);
  process.exit(1);
});
