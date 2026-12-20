import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

export default defineConfig({
  // Relative asset paths, so the build works under the GitHub Pages project path.
  base: "./",
  plugins: [react()],
  test: {
    include: ["src/**/*.test.ts", "tests/**/*.test.ts"],
  },
});
