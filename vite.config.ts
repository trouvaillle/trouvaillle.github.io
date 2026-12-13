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

export default defineConfig({
  base: "/",
  publicDir: false,
  plugins: [
    react(),
    viteStaticCopy({
      targets: [
        { src: "stage/app/**/*", dest: "app" },
        { src: "assets", dest: "." },
        { src: "contents", dest: "." },
        { src: "favicon.png", dest: "." },
        { src: "robots.txt", dest: "." },
        { src: "stage/googleacf4b0f40f4c4953.html", dest: "." },
      ],
    }),
  ],
  build: {
    outDir: "dist",
    assetsInlineLimit: 4096,
    chunkSizeWarningLimit: 900,
  },
  ssgOptions: {
    entry: "src/main.tsx",
    dirStyle: "nested",
    formatting: "none",
    beastiesOptions: false,
    includedRoutes: () => readRenderPaths(),
  },
});
