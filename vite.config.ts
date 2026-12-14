import fs from "node:fs";
import path from "node:path";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";
import { viteStaticCopy } from "vite-plugin-static-copy";

type Manifest = {
  renderPaths: string[];
};

function readRenderPaths(): string[] {
  const file = path.join(process.cwd(), "src/generated/content.json");
  try {
    const manifest = JSON.parse(fs.readFileSync(file, "utf8")) as Manifest;
    return manifest.renderPaths;
  } catch {
    return ["/", "/404"];
  }
}

export default defineConfig(({ command }) => ({
  base: "/",
  publicDir: false,
  plugins: [
    react(),
    // Dev only: serve source assets and the staged apps. The production build
    // copies them in scripts/postbuild.ts instead (much faster than globbing
    // 114MB through the plugin).
    command === "serve"
      ? viteStaticCopy({
          targets: [
            { src: "assets", dest: "." },
            { src: "contents", dest: "." },
            { src: "stage/app/*", dest: "app" },
            { src: "favicon.png", dest: "." },
            { src: "robots.txt", dest: "." },
            { src: "stage/googleacf4b0f40f4c4953.html", dest: "." },
          ],
        })
      : null,
  ].filter(Boolean),
  build: {
    outDir: "dist",
    assetsInlineLimit: 4096,
    chunkSizeWarningLimit: 900,
    reportCompressedSize: false,
    minify: "esbuild",
    cssMinify: "esbuild",
  },
  ssgOptions: {
    entry: "src/main.tsx",
    dirStyle: "nested",
    formatting: "none",
    beastiesOptions: false,
    concurrency: 20,
    includedRoutes: () => readRenderPaths(),
  },
}));
