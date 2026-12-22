import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

export default defineConfig({
  // Relative asset paths, so the build works under the GitHub Pages project path.
  base: "./",
  plugins: [react()],
  test: {
    include: ["src/**/*.test.ts", "tests/**/*.test.ts"],
    // One timeout for the whole suite, so a new slow test can't fail on the 5 s default and skip
    // the deploy. The default-World scenarios are the slowest tests, and CI runs them at about half
    // the local speed: this allows them about twice their CI time.
    testTimeout: 120_000,
  },
});
