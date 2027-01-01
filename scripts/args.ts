// The flags of the harness scripts, apart from the scripts so that it can be tested.

import { landscapeNamed, LANDSCAPES, type Landscape } from "../src/core";

/** The value after `--name` in `argv`, or undefined when the flag is left out. */
export function flagOf(argv: readonly string[], name: string): string | undefined {
  const index = argv.indexOf(`--${name}`);
  return index === -1 ? undefined : argv[index + 1];
}

/**
 * The comma-separated numbers after `--name`, `fallback` when the flag is left out, or an error when
 * one of them isn't a finite number.
 */
export function numbersOf(
  argv: readonly string[],
  name: string,
  fallback: readonly number[],
): readonly number[] | { readonly error: string } {
  const value = flagOf(argv, name);
  if (value === undefined) return fallback;
  const numbers = value.split(",").map(Number);
  return numbers.every(Number.isFinite)
    ? numbers
    : { error: `--${name} takes finite numbers, not "${value}".` };
}

/** The Landscape `--landscape` names, every Landscape when it is left out, or an error when none is called that. */
export function landscapesOf(
  argv: readonly string[],
): readonly Landscape[] | { readonly error: string } {
  const name = flagOf(argv, "landscape");
  if (name === undefined) return LANDSCAPES;
  const landscape = landscapeNamed(name);
  if (landscape !== undefined) return [landscape];
  const names = LANDSCAPES.map((known) => known.name).join(", ");
  return { error: `No Landscape is called "${name}". Landscapes: ${names}.` };
}
