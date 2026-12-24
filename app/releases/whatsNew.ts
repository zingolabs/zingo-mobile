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
  | 'settings'
  | 'coins'
  | 'compass'
  | 'sapling';

export type WhatsNewItem = {
  icon: WhatsNewIcon;
  titleKey: string;
  bodyKey: string;
};

/** The news of each release, by its version: a version without an entry shows none. */
export const WHATS_NEW: Readonly<Record<string, ReadonlyArray<WhatsNewItem>>> =
  {
    '3.1.0': [
      {
        icon: 'wallet',
        titleKey: 'whatsnew.v3_1_0.multiwallet-title',
        bodyKey: 'whatsnew.v3_1_0.multiwallet-body',
      },
      {
        icon: 'swap',
        titleKey: 'whatsnew.v3_1_0.swaps-title',
        bodyKey: 'whatsnew.v3_1_0.swaps-body',
      },
      {
        icon: 'coins',
        titleKey: 'whatsnew.v3_1_0.fiat-title',
        bodyKey: 'whatsnew.v3_1_0.fiat-body',
      },
      {
        icon: 'nym',
        titleKey: 'whatsnew.v3_1_0.network-title',
        bodyKey: 'whatsnew.v3_1_0.network-body',
      },
      {
        icon: 'sparkles',
        titleKey: 'whatsnew.v3_1_0.redesign-title',
        bodyKey: 'whatsnew.v3_1_0.redesign-body',
      },
      {
        icon: 'compass',
        titleKey: 'whatsnew.v3_1_0.tour-title',
        bodyKey: 'whatsnew.v3_1_0.tour-body',
      },
      {
        icon: 'shield',
        titleKey: 'whatsnew.v3_1_0.flip-title',
        bodyKey: 'whatsnew.v3_1_0.flip-body',
      },
    ],
    '3.1.1': [
      {
        icon: 'sparkles',
        titleKey: 'whatsnew.v3_1_1.nu8-title',
        bodyKey: 'whatsnew.v3_1_1.nu8-body',
      },
      {
        icon: 'sapling',
        titleKey: 'whatsnew.v3_1_1.sapling_winddown-title',
        bodyKey: 'whatsnew.v3_1_1.sapling_winddown-body',
      },
      {
        icon: 'swap',
        titleKey: 'whatsnew.v3_1_1.swaps_nu8-title',
        bodyKey: 'whatsnew.v3_1_1.swaps_nu8-body',
      },
      {
        icon: 'shield',
        titleKey: 'whatsnew.v3_1_1.pools_pq-title',
        bodyKey: 'whatsnew.v3_1_1.pools_pq-body',
      },
    ],
    '3.1.2': [
      {
        icon: 'settings',
        titleKey: 'whatsnew.v3_1_2.servers-title',
        bodyKey: 'whatsnew.v3_1_2.servers-body',
      },
    ],
  };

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
