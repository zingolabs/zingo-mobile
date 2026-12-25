/** One shared collator, because Hermes on Android builds a new Java collator on every `localeCompare` call. */
const collator = new Intl.Collator();

/** Orders two strings the way `localeCompare` does, without a collator per call. */
export function compareText(a: string, b: string): number {
  return collator.compare(a, b);
}
