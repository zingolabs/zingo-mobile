/** The semantic token layer: flat camelCase, surface plus role (CONTEXT.md). */

export type ThemeColors = {
  bgCanvas: string;
  bgSurface: string;
  bgChrome: string;
  /** The floating tab bar, a step darker than the panel. */
  bgTabBar: string;
  /** The tab bar's edge. */
  borderTabBar: string;
  /** The capsule under the selected tab. */
  bgTabCapsule: string;
  /** An unselected tab: its strokes, leaf and name. */
  fgTabIdle: string;
  /** The selected tab's strokes. */
  fgTabSelected: string;
  /** The shadow the floating tab bar casts. */
  shadowTabBar: string;
  bottomSheetBorder: string;
  /** Fields: blue at rest and in focus, accent when valid, danger when not. */
  borderFocus: string;
  /** The spotlight tour's counter and main action, and the label on that action. */
  bgTour: string;
  fgOnTour: string;
  /** Hairline between rows inside a card. */
  borderSubtle: string;
  /** The grab pill at the top of a bottom sheet. */
  sheetHandle: string;
  /** The veil behind a sheet that asks before leaving. */
  bgScrim: string;

  fgDefault: string;

  fgMuted: string;
  /** The options panel's icons, the tone their artwork is drawn in. */
  fgOptionIcon: string;
  borderMuted: string;
  bgMuted: string;
  bgMutedSubtle: string;

  fgAccent: string;
  borderAccent: string;
  bgAccent: string;
  bgAccentSubtle: string;
  /** Text and icons on a filled button: accent, danger and Nym. */
  fgOnAccent: string;

  fgAccentDisabled: string;
  borderAccentDisabled: string;
  bgAccentDisabled: string;

  fgSyncing: string;
  borderSyncing: string;
  /** Scanned, its spends still to be refetched: a lighter green than scanned. */
  fgScanPending: string;

  fgWarning: string;
  borderWarning: string;
  bgWarning: string;
  bgWarningSubtle: string;

  /** Errors and destructive actions only, never decoration. */
  fgDanger: string;
  borderDanger: string;
  bgDanger: string;
  bgDangerSubtle: string;

  /** View-only (watch-only) wallet marks: the snowflake and its tiles. */
  fgViewOnly: string;
  bgViewOnlySubtle: string;

  /** Nym's own green, only on actions that go through the mixnet. */
  bgNym: string;
  /** Text and icons that say something goes through the mixnet. */
  fgNym: string;
  bgNymSubtle: string;
  /** The switch (exception D): its off track. */
  bgSwitchOff: string;
  /** The deep end of the switch's on gradient, which starts at bgAccent. */
  bgSwitchOnDeep: string;
  /** The nym switch's on gradient, Nym's own green, top and deep end. */
  bgSwitchNym: string;
  bgSwitchNymDeep: string;
  /** The switch's thumb. */
  fgSwitchThumb: string;

  /** A price move: up and down are not success and error. */
  fgPriceUp: string;
  fgPriceDown: string;

  fgOrchard: string;
  borderOrchard: string;
  bgOrchard: string;
  fgSapling: string;
  borderSapling: string;
  bgSapling: string;
  fgIronwood: string;
  borderIronwood: string;
  bgIronwood: string;
  fgTransparent: string;
  /** The brown pot of the sprout mark, part of the brand. */
  bgSproutPot: string;
  /** SwapKit's emblem, in the white version they publish for dark backgrounds. */
  fgSwapKitMark: string;
  /** A QR code needs dark on white to scan, whatever the theme. */
  fgQrInk: string;
  bgQrPaper: string;
  bgTransparent: string;

  /** Contact avatars and chart series; a contact keeps its category for life. */
  fgCategory1: string;
  bgCategory1: string;
  fgCategory2: string;
  bgCategory2: string;
  fgCategory3: string;
  bgCategory3: string;
  fgCategory4: string;
  bgCategory4: string;
  fgCategory5: string;
  bgCategory5: string;

  /** The version number of What's New: its gradient, deep to light, and the aura behind it. */
  fgRelease1: string;
  fgRelease2: string;
  fgRelease3: string;
  fgRelease4: string;
  bgReleaseAura: string;
  bgReleaseAuraFade: string;
};

const surface = '#031124';
const muted = '#8DA0B8';
const accent = '#149D05';
const accentSubtle = '#149D051F';
const accentDisabled = '#0D540C';
const syncing = '#EBFF5A';
const danger = '#E5484D';

export const themeTokens: ThemeColors = {
  bgCanvas: '#060B12',
  bgSurface: surface,
  bgChrome: surface,
  bgTabBar: '#040C17',
  borderTabBar: '#0B1D36',
  bgTabCapsule: '#D3E2F81A',
  fgTabIdle: '#BABBBE',
  fgTabSelected: '#F7F8FA',
  shadowTabBar: '#00000073',
  bottomSheetBorder: '#05234C',
  borderFocus: '#0B3A75',
  bgTour: '#0B3A75',
  fgOnTour: '#F0F6FF',
  borderSubtle: '#FFFFFF0F',
  sheetHandle: '#1B3C6B',
  bgScrim: '#02060C9E',

  fgDefault: '#D3E2F8',

  fgMuted: muted,
  fgOptionIcon: '#B1BBC5',
  borderMuted: '#4A6487',
  bgMuted: muted,
  bgMutedSubtle: '#8DA0B81F',

  fgAccent: accent,
  borderAccent: accent,
  bgAccent: accent,
  bgAccentSubtle: accentSubtle,
  fgOnAccent: '#060B12',

  fgAccentDisabled: '#16700B',
  borderAccentDisabled: accentDisabled,
  bgAccentDisabled: accentDisabled,

  fgSyncing: syncing,
  borderSyncing: syncing,
  fgScanPending: '#5DBB4C',

  fgWarning: '#F99D00',
  borderWarning: '#65491C',
  bgWarning: '#1E1A10',
  bgWarningSubtle: '#F99D001F',

  fgDanger: danger,
  borderDanger: danger,
  bgDanger: danger,
  bgDangerSubtle: '#E5484D1F',

  fgViewOnly: '#8FB4E6',
  bgViewOnlySubtle: '#8FB4E61F',

  bgNym: '#07FF94',
  fgNym: '#07FF94',
  bgNymSubtle: '#07FF941F',
  bgSwitchOff: '#7E7E7E',
  bgSwitchOnDeep: '#0A4004',
  bgSwitchNym: '#14E76F',
  bgSwitchNymDeep: '#049959',
  fgSwitchThumb: '#FFFFFF',

  fgPriceUp: '#3CC52A',
  fgPriceDown: '#F2878A',

  fgOrchard: '#4E8E96',
  borderOrchard: '#2E5E66',
  bgOrchard: '#0B1D26',
  fgSapling: '#8DBF7A',
  borderSapling: '#314533',
  bgSapling: '#141D1C',
  fgIronwood: '#E4C28F',
  borderIronwood: '#5A4630',
  bgIronwood: '#241A12',
  fgTransparent: '#E6C46A',
  bgSproutPot: '#5A3A1E',
  fgSwapKitMark: '#FFFFFF',
  fgQrInk: '#060B12',
  bgQrPaper: '#FFFFFF',
  bgTransparent: '#E6C46A1F',

  fgCategory1: accent,
  bgCategory1: accentSubtle,
  fgCategory2: '#8FB4E6',
  bgCategory2: '#8FB4E61F',
  fgCategory3: '#E6C46A',
  bgCategory3: '#E6C46A1F',
  fgCategory4: '#F07A86',
  bgCategory4: '#F07A861F',
  fgCategory5: '#B79CF2',
  bgCategory5: '#B79CF21F',

  fgRelease1: '#15803D',
  fgRelease2: '#20C45C',
  fgRelease3: '#1AE58A',
  fgRelease4: '#A7F3D0',
  bgReleaseAura: '#20C45C38',
  bgReleaseAuraFade: '#1AE58A18',
};
