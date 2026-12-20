// Sequential Reviewer with an integration branch
//
// Per issue:
//   Phase 1 (Implement): an agent picks the next unblocked `ready-for-agent`
//                        issue, implements it test-first, commits, and closes
//                        the issue so issues blocked by it become startable.
//   Phase 2 (Review):    a second agent reviews that issue's diff and refines
//                        it on the same branch.
//
// Flockr's issues build on each other (most are blocked by an earlier one), so
// every issue branch starts from an integration branch cut from your current
// branch at launch, and is fast-forwarded into it once reviewed. The next issue
// therefore sees all the work before it. At the end the integration branch is
// pushed and opened as one PR, with one RALPH commit per issue, for a human to
// review before anything reaches main.
//
// Usage: npm run sandcastle

import { execFileSync } from "node:child_process";
import * as sandcastle from "@ai-hero/sandcastle";
import { seatbelt } from "@ai-hero/sandcastle/sandboxes/seatbelt";

// ---------------------------------------------------------------------------
// Configuration
// ---------------------------------------------------------------------------

// Each iteration works on one issue. The run stops early when an implement
// phase makes no commits (backlog empty, or every remaining issue blocked).
const MAX_ITERATIONS = 20;

// Runs inside the sandbox once the worktree is ready, before the agent starts.
const hooks = {
  sandbox: { onSandboxReady: [{ command: "npm install" }] },
};

// Seed the worktree with the host's node_modules so the install above is quick.
const copyToWorktree = ["node_modules"];

// ---------------------------------------------------------------------------
// Git helpers (host side)
// ---------------------------------------------------------------------------

const git = (...args: string[]): string =>
  execFileSync("git", args, { encoding: "utf8" }).trim();

const commitsBetween = (from: string, to: string): string =>
  git("log", "--reverse", "--format=- %h %s", `${from}..${to}`);

// ---------------------------------------------------------------------------
// Main loop
// ---------------------------------------------------------------------------

const startBranch = git("rev-parse", "--abbrev-ref", "HEAD");
const runId = Date.now();
const integrationBranch = `sandcastle/run-${runId}`;
git("branch", integrationBranch, "HEAD");
console.log(`Integration branch: ${integrationBranch} (from ${startBranch})`);

for (let iteration = 1; iteration <= MAX_ITERATIONS; iteration++) {
  console.log(`\n=== Iteration ${iteration}/${MAX_ITERATIONS} ===\n`);

  const branch = `sandcastle/issue-${runId}-${iteration}`;

  // One sandbox shared by implementer and reviewer, so both work on `branch`.
  const sandbox = await sandcastle.createSandbox({
    branch,
    baseBranch: integrationBranch,
    sandbox: seatbelt(),
    hooks,
    copyToWorktree,
  });

  let implemented = false;
  try {
    // One agent iteration per pass, so each issue gets its own review.
    const implement = await sandbox.run({
      name: "implementer",
      maxIterations: 1,
      agent: sandcastle.claudeCode("opus"),
      promptFile: "./.sandcastle/implement-prompt.md",
    });

    if (implement.commits.length === 0) {
      console.log("Implementation agent made no commits. Stopping.");
    } else {
      implemented = true;
      console.log(`\nImplementation complete on ${branch}`);
      console.log(`Commits: ${implement.commits.length}`);

      await sandbox.run({
        name: "reviewer",
        maxIterations: 1,
        agent: sandcastle.claudeCode("opus"),
        promptFile: "./.sandcastle/review-prompt.md",
        // TARGET_BRANCH is built in and always names the host's branch, so the
        // integration branch goes in under its own key.
        promptArgs: { BRANCH: branch, BASE_BRANCH: integrationBranch },
      });

      console.log("\nReview complete.");
    }
  } finally {
    const { preservedWorktreePath } = await sandbox.close();
    if (preservedWorktreePath) {
      console.log(`Uncommitted changes kept at ${preservedWorktreePath}`);
    }
  }

  if (!implemented) {
    git("branch", "-D", branch);
    break;
  }

  // A fetch into a local ref refuses anything but a fast-forward, which is
  // what we want: the issue branch must sit on top of the integration branch.
  git("fetch", ".", `${branch}:${integrationBranch}`);
  git("branch", "-D", branch);
  console.log(`Fast-forwarded ${integrationBranch} to include ${branch}`);
}

// ---------------------------------------------------------------------------
// Hand-off: one PR for the whole run
// ---------------------------------------------------------------------------

const commits = commitsBetween(startBranch, integrationBranch);

if (commits === "") {
  git("branch", "-D", integrationBranch);
  console.log("\nNo commits this run. Integration branch removed.");
} else {
  git("push", "-u", "origin", integrationBranch);
  const body = [
    "Sandcastle run: one RALPH commit per issue, each implemented then reviewed by an agent.",
    "",
    "## Commits",
    "",
    commits,
    "",
    "The agents closed each issue as they finished it so that blocked issues could start. If this PR is not merged, reopen those issues.",
  ].join("\n");
  const prUrl = execFileSync(
    "gh",
    [
      "pr",
      "create",
      "--base",
      startBranch,
      "--head",
      integrationBranch,
      "--title",
      `Sandcastle run ${new Date(runId).toISOString().slice(0, 16)}`,
      "--body",
      body,
    ],
    { encoding: "utf8" },
  ).trim();
  console.log(`\nOpened ${prUrl}`);
}

console.log("\nAll done.");
