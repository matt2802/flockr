import { execFile } from "node:child_process";
import { join } from "node:path";
import { promisify } from "node:util";
import { describe, expect, it } from "vitest";

const HARNESS = join(import.meta.dirname, "..", "scripts", "balance.mts");

/** Runs the balance harness with `args`, resolving to its exit code and output. */
async function balance(
  ...args: string[]
): Promise<{ code: number; stdout: string; stderr: string }> {
  try {
    const { stdout, stderr } = await promisify(execFile)("npx", ["tsx", HARNESS, ...args]);
    return { code: 0, stdout, stderr };
  } catch (error) {
    const { code, stdout, stderr } = error as { code: number; stdout: string; stderr: string };
    return { code, stdout, stderr };
  }
}

describe("the balance harness's --landscape option", () => {
  it("refuses a Landscape that isn't registered, naming those that are", async () => {
    const { code, stdout, stderr } = await balance("--landscape", "nowhere");

    expect(code).not.toBe(0);
    expect(stderr).toContain("nowhere");
    expect(stderr).toContain("classic");
    expect(stdout).toBe("");
  });

  it("runs a registered Landscape", async () => {
    const { code, stdout } = await balance(
      ...["--landscape", "classic", "--single", "--seeds", "1", "--rates", "1"],
      ...["--ticks", "60", "--every", "60", "--sample", "60"],
    );

    expect(code).toBe(0);
    expect(JSON.parse(stdout)).toMatchObject({ seed: 1, rate: 1 });
  });
});
