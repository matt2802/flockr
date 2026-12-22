import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

export default defineConfig({
  // Relative asset paths, so the build works under the GitHub Pages project path.
  base: "./",
  plugins: [react()],
  test: {
    include: ["src/**/*.test.ts", "tests/**/*.test.ts"],
    // One timeout for the whole suite, so a new slow test can't fail on the 5 s default and skip
    // the deploy. The default-World scenarios are the slowest tests, and CI runs slower than a
    // laptop: this leaves them room to spare on CI, and still fails a test that hangs.
    testTimeout: 120_000,
  },
});
