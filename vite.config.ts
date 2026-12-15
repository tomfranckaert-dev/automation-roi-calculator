import { defineConfig } from "vite";

// Relative base so the build works on any GitHub Pages path.
// Vega (about 300 kB gzipped) is loaded lazily with a dynamic import, so the warning limit is raised on purpose.
export default defineConfig({ base: "./", build: { chunkSizeWarningLimit: 1000 } });
