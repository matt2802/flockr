// Runs harness jobs in child processes, so that independent runs share the machine's cores.

import { execFile } from "node:child_process";
import { availableParallelism } from "node:os";

/**
 * Runs `script` once per entry of `argLists`, each in a child process of its own, at most
 * availableParallelism() - 1 at once. A child writes its result to stdout as JSON; the results come
 * back in the order of `argLists`.
 */
export async function runChildren<Result>(
  script: string,
  argLists: readonly (readonly string[])[],
): Promise<Result[]> {
  const results = new Array<Result>(argLists.length);
  let next = 0;
  const worker = async (): Promise<void> => {
    while (next < argLists.length) {
      const index = next++;
      const args = argLists[index];
      if (args) results[index] = await runChild<Result>(script, args);
    }
  };
  const workers = Math.max(1, Math.min(argLists.length, availableParallelism() - 1));
  await Promise.all(Array.from({ length: workers }, worker));
  return results;
}

function runChild<Result>(script: string, args: readonly string[]): Promise<Result> {
  return new Promise((resolve, reject) => {
    execFile("npx", ["tsx", script, ...args], { maxBuffer: 1 << 24 }, (error, stdout) => {
      if (error) reject(error);
      else resolve(JSON.parse(stdout) as Result);
    });
  });
}
