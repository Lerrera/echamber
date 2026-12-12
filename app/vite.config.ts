import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig(({ mode }) => ({
  plugins: [react()],
  // Absolute asset paths. The app uses path routes (/post/...), so a page at /post/<address> must
  // load its files from /assets/. Thus, the site must be at the root of its domain.
  base: "/",
  // The Codama client in src/generated reads `process.env.NODE_ENV`. Browsers have no `process`.
  // Replace the expression with the Vite mode, so that the dev server also works.
  define: {
    "process.env.NODE_ENV": JSON.stringify(mode === "production" ? "production" : "development"),
  },
}));
