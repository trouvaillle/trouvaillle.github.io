import { promises as fs } from "node:fs";
import path from "node:path";
import { absoluteUrl, site } from "../site.config";

type PostMeta = {
  title: string;
  date: string;
  permalink: string;
  excerpt: string;
  visible: boolean;
};

type Manifest = {
  posts: PostMeta[];
  categoryPaths: string[];
  pagination: { totalPages: number };
};

const ROOT = process.cwd();
const DIST = path.join(ROOT, "dist");

async function exists(target: string): Promise<boolean> {
  try {
    await fs.access(target);
    return true;
  } catch {
    return false;
  }
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function sitemap(manifest: Manifest): string {
  const posts = manifest.posts.filter((post) => post.visible);
  const paths = [
    "/",
    ...Array.from({ length: Math.max(0, manifest.pagination.totalPages - 1) }, (_, i) => `/page${i + 2}/`),
    "/category/",
    ...manifest.categoryPaths.map((category) => `/category/${category}/`),
    "/app/",
    "/player/",
    ...posts.map((post) => post.permalink),
  ];
  const urls = paths
    .map(
      (pathname) =>
        `  <url><loc>${escapeXml(absoluteUrl(pathname))}</loc>${
          pathname === "/" ? `<changefreq>daily</changefreq>` : ""
        }</url>`,
    )
    .join("\n");
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`;
}

function feed(manifest: Manifest): string {
  const posts = manifest.posts.filter((post) => post.visible).slice(0, 20);
  const updated = posts[0]?.date ?? new Date().toISOString();
  const entries = posts
    .map(
      (post) => `  <entry>
    <title>${escapeXml(post.title)}</title>
    <link href="${escapeXml(absoluteUrl(post.permalink))}"/>
    <id>${escapeXml(absoluteUrl(post.permalink))}</id>
    <updated>${new Date(post.date).toISOString()}</updated>
    <summary>${escapeXml(post.excerpt)}</summary>
  </entry>`,
    )
    .join("\n");
  return `<?xml version="1.0" encoding="utf-8"?>
<feed xmlns="http://www.w3.org/2005/Atom">
  <title>${escapeXml(site.title)}</title>
  <subtitle>${escapeXml(site.description)}</subtitle>
  <link href="${escapeXml(absoluteUrl("/feed.xml"))}" rel="self"/>
  <link href="${escapeXml(site.url)}"/>
  <updated>${new Date(updated).toISOString()}</updated>
  <id>${escapeXml(site.url)}/</id>
  <author><name>${escapeXml(site.author.name)}</name></author>
${entries}
</feed>
`;
}

async function copyStaticAssets(): Promise<void> {
  await fs.mkdir(DIST, { recursive: true });
  const tasks: Promise<unknown>[] = [
    fs.cp(path.join(ROOT, "assets"), path.join(DIST, "assets"), { recursive: true, force: true }),
    fs.cp(path.join(ROOT, "contents"), path.join(DIST, "contents"), {
      recursive: true,
      force: true,
    }),
  ];

  const stagedApps = path.join(ROOT, "stage/app");
  if (await exists(stagedApps)) {
    tasks.push(fs.cp(stagedApps, path.join(DIST, "app"), { recursive: true, force: true }));
  }

  for (const file of ["favicon.png", "robots.txt"]) {
    const source = path.join(ROOT, file);
    if (await exists(source)) tasks.push(fs.copyFile(source, path.join(DIST, file)));
  }

  const verificationSource = path.join(ROOT, "stage/googleacf4b0f40f4c4953.html");
  if (await exists(verificationSource)) {
    tasks.push(fs.copyFile(verificationSource, path.join(DIST, "googleacf4b0f40f4c4953.html")));
  }

  await Promise.all(tasks);
}

async function main(): Promise<void> {
  const manifest = JSON.parse(
    await fs.readFile(path.join(ROOT, "src/generated/content.json"), "utf8"),
  ) as Manifest;

  await copyStaticAssets();

  await fs.writeFile(path.join(DIST, "sitemap.xml"), sitemap(manifest), "utf8");
  await fs.writeFile(path.join(DIST, "feed.xml"), feed(manifest), "utf8");
  await fs.writeFile(path.join(DIST, ".nojekyll"), "", "utf8");

  const nested404 = path.join(DIST, "404/index.html");
  if (await exists(nested404)) {
    await fs.copyFile(nested404, path.join(DIST, "404.html"));
  }

  if (!(await exists(path.join(DIST, "robots.txt")))) {
    await fs.writeFile(
      path.join(DIST, "robots.txt"),
      `User-agent: *\nAllow: /\nSitemap: ${absoluteUrl("/sitemap.xml")}\n`,
      "utf8",
    );
  }

  console.log("[postbuild] wrote sitemap.xml, feed.xml, .nojekyll, 404.html");
}

main().catch((error: unknown) => {
  console.error("[postbuild] failed:", error instanceof Error ? error.message : error);
  process.exit(1);
});
