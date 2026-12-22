import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";

// Domain language stays exact (docs/coding-standards.md): code, tests, comments and harness
// output never use a word GLOSSARY.md lists under _Avoid_. The lists are read from the Glossary
// itself, so a new term or Avoid word needs no change here.

const ROOT = join(import.meta.dirname, "..");
const GLOSSARY = readFileSync(join(ROOT, "GLOSSARY.md"), "utf8");
const SOURCE_DIRECTORIES = ["src", "scripts"];

/** Text that uses an Avoid word in a sense the Glossary doesn't mean, and why it may. */
interface Allowance {
  /** The allowed text, a global pattern: name the context too where the word alone is too broad. */
  readonly text: RegExp;
  /** The files it is allowed in, from the repository root; every source file when left out. */
  readonly files?: readonly string[];
  readonly reason: string;
}

const RENDERER = "src/renderer/index.ts";

const ALLOWLIST: readonly Allowance[] = [
  // Names the language, PixiJS or CSS defines, which can't be renamed.
  { text: /\bexport\b/g, reason: "TypeScript's export keyword" },
  {
    text: /\btype\b/g,
    reason: "TypeScript's type keyword, an Action's type field and an input's type attribute",
  },
  { text: /\bMap\b|(?<=\.)map\b/g, reason: "JavaScript's Map and an array's map()" },
  { text: /\bSprite\b/g, files: [RENDERER], reason: "PixiJS's Sprite" },
  { text: /\bcanvas\b/g, files: [RENDERER], reason: "the HTML canvas PixiJS draws on" },
  { text: /\bquality(?=:)/g, files: [RENDERER], reason: "an option of PixiJS's BlurFilter" },
  { text: /\bcursor(?=:)/g, files: ["src/ui/styles.ts"], reason: "CSS's cursor property" },
  {
    text: /\bstep\b/g,
    files: ["src/ui/EnvironmentPanel.tsx", "src/ui/SpeciesPanel.tsx"],
    reason: "a range input's step attribute",
  },
  // Words the Glossary avoids in one sense only, used here in another.
  { text: /\bturn\b/gi, reason: "steering, as in Turning Circle; avoided only for a Tick" },
  { text: /\brange\b/gi, reason: "Sight range and a Trait's range; avoided only for a Spread" },
  { text: /\bframe\b/gi, reason: "a display frame (ADR 0002); avoided only for a Tick" },
  { text: /\bdead\b/gi, reason: "a dead Boid, as Carcass says; avoided only for Extinct" },
  { text: /\bstate\b/gi, reason: "World and random generator state; avoided only for a Drive" },
  {
    text: /\bcreate\b/gi,
    reason: "creating a Species, as Seed says, and PixiJS's create(); avoided only for Spawn",
  },
  {
    text: /\badd\b/gi,
    reason: "the verb, as Bite says (Bites add up), and PixiJS's add; avoided only for Spawn",
  },
  { text: /\bSpawning\b/g, reason: "the Spawn term, capitalised; avoided only for Reproduction" },
  { text: /\bin step\b/gi, reason: "the idiom 'in step with'; avoided only for a Tick" },
  { text: /\bscenario tests?\b/gi, reason: "a kind of test; avoided only for the Sandbox" },
  { text: /\bself-defence\b/gi, reason: "Biting back (ADR 0006); avoided only for Toughness" },
  { text: /\bDiet[\s*]+signal\b/gi, reason: "the Glossary's own name for the Diet Cue" },
  { text: /\bFlocking Rule weight\b/gi, reason: "the Glossary's own name, in Trait" },
  {
    text: /\bbody\b/gi,
    files: [RENDERER, "src/ui/SpeciesCard.tsx"],
    reason: "a living Boid's drawn shape and physical Traits; avoided only for a Carcass",
  },
];

describe("Glossary Avoid words", () => {
  it("are found in source that uses one", () => {
    const source = "// A tough Boid grows armour.\n";
    expect(findAvoidWords(source, avoidWords(GLOSSARY))).toEqual([
      { line: 1, word: "armour", term: "Toughness" },
    ]);
  });

  it("match whole words and phrases, in any case", () => {
    const source = [
      "// Armoured Boids sip from Drainage.",
      'it("a Bite takes HIT',
      '  POINTS", () => {});',
      "const drain = 1;",
    ].join("\n");
    expect(findAvoidWords(source, avoidWords(GLOSSARY))).toEqual([
      { line: 2, word: "HIT\n  POINTS", term: "Health" },
      { line: 4, word: "drain", term: "Upkeep" },
    ]);
  });

  it("are read from every _Avoid_ list in the Glossary", () => {
    const words = avoidWords(GLOSSARY);
    expect(words).toContainEqual({ word: "Map", term: "World" });
    expect(words).toContainEqual({ word: "Generation", term: "Lineage Depth" });
    expect(words).toContainEqual({ word: "interaction matrix", term: "Food Web" });
    expect(words).toContainEqual({ word: "Tails", term: "Trails" });
  });

  it("skip a word the Glossary qualifies with the sense to avoid, since only judgement can tell", () => {
    // Mouthful lists "Bite (that wounds a live Boid)": Bite is a term in its own right.
    const words = avoidWords(GLOSSARY);
    expect(words.filter(({ word }) => /^(Bite|Seed|lineage)\b/.test(word))).toEqual([]);
    expect(findAvoidWords("// One Bite of a Seed's lineage.\n", words)).toEqual([]);
  });

  it("skip text an allowance names, and only that text", () => {
    const allowance = { text: /\bexport\b/g, reason: "TypeScript's keyword" };
    const source = "export const code = 1; // Export it as a Species Code.\n";
    expect(findAvoidWords(source, avoidWords(GLOSSARY), [allowance])).toEqual([
      { line: 1, word: "Export", term: "Species Code" },
    ]);
  });
});

describe("Source and scripts", () => {
  const words = avoidWords(GLOSSARY);

  it("use no Glossary Avoid word outside the allowlist", () => {
    const uses = sourceFiles().flatMap((file) =>
      findAvoidWords(read(file), words, allowancesFor(file)).map(
        ({ line, word, term }) => `${file}:${line} "${word}" (use ${term})`,
      ),
    );
    expect(uses).toEqual([]);
  });

  it.each(ALLOWLIST.map((allowance) => [allowance.reason, allowance] as const))(
    "still need each allowance: %s",
    (_, allowance) => {
      const files = allowance.files ?? sourceFiles();
      expect(files.some((file) => new RegExp(allowance.text).test(read(file)))).toBe(true);
    },
  );
});

/** A word `GLOSSARY.md` lists under _Avoid_, and the term it lists it for. */
interface AvoidWord {
  readonly word: string;
  readonly term: string;
}

/** A use of an Avoid word: its line, the text as written there, and the term to use instead. */
interface AvoidWordMatch {
  readonly line: number;
  readonly word: string;
  readonly term: string;
}

/** Every word in every `_Avoid_:` list of `glossary`, with the term whose entry lists it. */
function avoidWords(glossary: string): AvoidWord[] {
  const words: AvoidWord[] = [];
  let term = "";
  for (const line of glossary.split("\n")) {
    const definition = /^\*\*(.+)\*\*:$/.exec(line);
    if (definition?.[1]) term = definition[1].replaceAll("**", "");
    const list = /^_Avoid_:(.*)$/.exec(line)?.[1];
    if (list === undefined) continue;
    for (const entry of list.split(",")) {
      const word = entry.trim();
      // "Bite (that wounds a live Boid)" names a sense to avoid, and only judgement can tell senses.
      if (word && !word.includes("(")) words.push({ word, term });
    }
  }
  return words;
}

/**
 * Every whole-word, case-insensitive use in `source` of one of `words`. A word inside a longer
 * phrase that is also found, such as "hit" in "hit points", counts only as the phrase.
 */
function findAvoidWords(
  source: string,
  words: readonly AvoidWord[],
  allowances: readonly Allowance[] = [],
): AvoidWordMatch[] {
  for (const { text } of allowances) {
    // Blank allowed text out, keeping line breaks so line numbers still hold.
    source = source.replace(new RegExp(text), (allowed) => allowed.replace(/[^\n]/g, " "));
  }
  const found: { start: number; end: number; term: string }[] = [];
  for (const { word, term } of words) {
    const pattern = new RegExp(`\\b${word.split(/\s+/).map(escapeRegExp).join("\\s+")}\\b`, "gi");
    for (const { index, 0: text } of source.matchAll(pattern)) {
      found.push({ start: index, end: index + text.length, term });
    }
  }
  found.sort((a, b) => a.start - b.start || b.end - a.end);
  const matches: AvoidWordMatch[] = [];
  let coveredTo = 0;
  for (const { start, end, term } of found) {
    if (start < coveredTo) continue;
    coveredTo = end;
    const line = source.slice(0, start).split("\n").length;
    matches.push({ line, word: source.slice(start, end), term });
  }
  return matches;
}

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** The allowances that apply in `file`. */
function allowancesFor(file: string): Allowance[] {
  return ALLOWLIST.filter(({ files }) => files === undefined || files.includes(file));
}

/** Every file under the source directories, from the repository root. */
function sourceFiles(): string[] {
  return SOURCE_DIRECTORIES.flatMap((directory) =>
    readdirSync(join(ROOT, directory), { recursive: true, withFileTypes: true })
      .filter((entry) => entry.isFile())
      .map((entry) => relative(ROOT, join(entry.parentPath, entry.name))),
  ).sort();
}

function read(file: string): string {
  return readFileSync(join(ROOT, file), "utf8");
}
