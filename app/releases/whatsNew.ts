/** The one word that picks an item's icon. */
export type WhatsNewIcon =
  | 'shield'
  | 'swap'
  | 'wallet'
  | 'messages'
  | 'send'
  | 'receive'
  | 'nym'
  | 'sparkles'
  | 'settings';

export type WhatsNewItem = {
  icon: WhatsNewIcon;
  titleKey: string;
  bodyKey: string;
};

/** The news of each release, by its version: a version without an entry shows none. */
export const WHATS_NEW: Readonly<Record<string, ReadonlyArray<WhatsNewItem>>> =
  {};

/** The news of `version`, empty for a release without any. */
export function whatsNewFor(
  version: string,
  news: Readonly<Record<string, ReadonlyArray<WhatsNewItem>>> = WHATS_NEW,
): ReadonlyArray<WhatsNewItem> {
  return news[version] ?? [];
}

/** Whether an update to `current` shows its news: it has some and they were not shown yet. */
export function showsWhatsNew(
  current: string,
  lastSeen: string,
  news: Readonly<Record<string, ReadonlyArray<WhatsNewItem>>> = WHATS_NEW,
): boolean {
  return lastSeen !== current && whatsNewFor(current, news).length > 0;
}
