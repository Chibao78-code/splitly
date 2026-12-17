import { defineConfig } from "vite";
import path from "path";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
  assetsInclude: ["**/*.svg", "**/*.csv"],
  server: {
    // Same-origin API in development too: the browser calls /api on :5173 and
    // Vite forwards it to the backend, like the gateway does in Docker/Kubernetes.
    proxy: {
      "/api": "http://localhost:5000",
    },
  },
  test: {
    environment: "jsdom",
    setupFiles: "./src/test/setup.ts",
    // Frontend tests only: be/test runs on Node's test runner (npm --prefix be test).
    include: ["src/**/*.{test,spec}.{ts,tsx}"],
  },
});
