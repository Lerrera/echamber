import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig(({ mode }) => ({
  plugins: [react()],
  // Relative asset paths. Thus, the build works from any folder or host.
  base: "./",
  // The Codama client in src/generated reads `process.env.NODE_ENV`. Browsers have no `process`.
  // Replace the expression with the Vite mode, so that the dev server also works.
  define: {
    "process.env.NODE_ENV": JSON.stringify(mode === "production" ? "production" : "development"),
  },
}));
