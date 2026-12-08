// The ZNS name rules, kept apart from the resolver so code that only
// compares names does not load the ZNS SDK.

// The protocol's own name rule, wrapped in the suffix this app puts around
// it. The SDK ships an `isValidName` but does not export it, so this is the
// one piece of ZNS knowledge kept here; zingo-pc carries the same expression.
//
// The suffix is ours, not the protocol's: a registration is the bare name and
// the rules forbid a dot inside it, so the indexer never sees ".zcash" or
// ".zec" and cannot tell them apart.
//
// Which is why this list stays closed rather than becoming "anything after a
// dot". Accepting any suffix would turn a fumbled address, a domain or half
// an email into a silent lookup of whoever owns its first label, and hand
// back a real address to send funds to. These two earn their place by being
// in circulation — .zcash from zcashnames itself, .zec from Edge, which hands
// out names in that form — and nothing else is.
const ZNS_ALIAS = /^([a-z0-9]{1,62})\.(?:zcash|zec)$/;

/** The registered name inside an alias, or null when `text` is not one. */
export const znsName = (text: string): string | null => {
  const match = text.trim().toLowerCase().match(ZNS_ALIAS);
  return match ? match[1] : null;
};

/**
 * True when two texts name the same registration: "pepe.zcash", "pepe.zec"
 * and "Pepe.zec" are one name.
 */
export const isSameZnsAlias = (a: string, b: string): boolean => {
  const name = znsName(a);
  return name !== null && name === znsName(b);
};

/** True when `text` reads as a ZNS alias, e.g. "alice.zcash" or "alice.zec". */
export const isZnsAlias = (text: string): boolean => znsName(text) !== null;
