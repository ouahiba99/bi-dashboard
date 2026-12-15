import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig({
  // GitHub Pages serves this project under /bi-dashboard/.
  // Local development and non-Pages builds continue to use the root path.
  base: process.env.GITHUB_PAGES === "true" ? "/bi-dashboard/" : "/",
  plugins: [react()],
  build: {
    sourcemap: true,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes("/node_modules/echarts/")) return "vendor-echarts";
          if (
            id.includes("/node_modules/react/") ||
            id.includes("/node_modules/react-dom/") ||
            id.includes("/node_modules/scheduler/")
          ) {
            return "vendor-react";
          }
        },
      },
    },
  },
});
