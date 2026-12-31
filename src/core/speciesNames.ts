import { TRAIT_INDEX, TRAIT_NAMES, type TraitName } from "./genome";

// What a founded Species is called for a Trait its group has more of, or less of, than the group it
// split from. A Trait left out has no word, so never names a Species.
const TRAIT_WORDS: Partial<Record<TraitName, readonly [higher: string, lower: string]>> = {
  sprintRating: ["Swift", "Plodding"],
  size: ["Great", "Little"],
  sightRating: ["Keen-eyed", "Dim-eyed"],
  sightShape: ["Wide-eyed", "Far-eyed"],
  biteRating: ["Fierce", "Gentle"],
  toughnessRating: ["Stout", "Slight"],
  staminaRating: ["Tireless", "Weary"],
  cruiseSpeed: ["Restless", "Lurking"],
  hungerThreshold: ["Patient", "Greedy"],
  alarmResponse: ["Skittish", "Calm"],
  confidenceResponse: ["Bold", "Timid"],
  herding: ["Flocking", "Lone"],
  diet: ["Ravening", "Meadow"],
  feedingStyle: ["Savage", "Sipping"],
  thicketAttitude: ["Hedge", "Plains"],
};

// Two groups that share a Trait's value can still average a rounding error apart.
const ROUNDING_ERROR = 1e-9;

/**
 * A founded Species' name: a word for the Trait that most set its group apart, before the name of
 * its Species Family's root Species, `rootName`, such as "Swift Skimmer". `difference` is the
 * founded group's average less the staying group's, by TRAIT_INDEX, in the split check's weighted
 * coordinates. A name `isTaken` passes to the next Trait; when every one is taken the first is
 * numbered, and when no Trait with a word differs, `rootName` is.
 */
export function foundingName(
  rootName: string,
  difference: ArrayLike<number>,
  isTaken: (name: string) => boolean,
): string {
  const sizeOf = (name: TraitName) => Math.abs(difference[TRAIT_INDEX[name]] ?? 0);
  // The sort is stable, so ties keep TRAIT_INDEX order.
  const names = TRAIT_NAMES.filter((name) => sizeOf(name) > ROUNDING_ERROR)
    .sort((a, b) => sizeOf(b) - sizeOf(a))
    .flatMap((name) => {
      const words = TRAIT_WORDS[name];
      if (!words) return [];
      const [higher, lower] = words;
      return [`${(difference[TRAIT_INDEX[name]] ?? 0) > 0 ? higher : lower} ${rootName}`];
    });
  return names.find((name) => !isTaken(name)) ?? numbered(names[0] ?? rootName, isTaken);
}

/** `name` followed by the lowest numeral from II up that makes a name no Species is called. */
function numbered(name: string, isTaken: (name: string) => boolean): string {
  for (let numeral = 2; ; numeral++) {
    const candidate = `${name} ${romanNumeral(numeral)}`;
    if (!isTaken(candidate)) return candidate;
  }
}

const ROMAN_NUMERALS: readonly (readonly [number, string])[] = [
  [1000, "M"],
  [900, "CM"],
  [500, "D"],
  [400, "CD"],
  [100, "C"],
  [90, "XC"],
  [50, "L"],
  [40, "XL"],
  [10, "X"],
  [9, "IX"],
  [5, "V"],
  [4, "IV"],
  [1, "I"],
];

function romanNumeral(value: number): string {
  let left = value;
  let numeral = "";
  for (const [amount, letters] of ROMAN_NUMERALS) {
    while (left >= amount) {
      numeral += letters;
      left -= amount;
    }
  }
  return numeral;
}
