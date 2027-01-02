import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  base: "/app/katsu/",
  publicDir: "assets",
  plugins: [react()],
  build: { outDir: "dist" },
});
