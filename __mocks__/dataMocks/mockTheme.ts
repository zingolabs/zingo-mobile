import { DefaultTheme } from '@react-navigation/native';
import type { ThemeColors } from '@app/theme';

// The drifted values (`#18bd18` for the accent, `#c3c3c3` for text) predate the
// token layer and stay wrong on purpose: the 43 snapshot suites are baselined
// on them. Reconciling them with the real palette is out of the migration's
// scope. Danger and borderMuted are the exceptions: they changed meaning (orange
// to the one red; muted text to a field edge of its own), so the mock
// follows the real values.
const colors: ThemeColors = {
  bgCanvas: '#011401',
  bgSurface: '#031124',
  bgChrome: '#040C17',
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

  fgDefault: '#c3c3c3',

  fgMuted: '#888888',
  fgOptionIcon: '#B1BBC5',
  borderMuted: '#4A6487',
  bgMuted: '#888888',
  bgMutedSubtle: '#8888881F',

  fgAccent: '#18bd18',
  borderAccent: '#18bd18',
  bgAccent: '#18bd18',
  bgAccentSubtle: '#18bd181F',
  fgOnAccent: '#060B12',

  fgAccentDisabled: '#5a8c5a',
  borderAccentDisabled: '#5a8c5a',
  bgAccentDisabled: '#5a8c5a',

  fgSyncing: '#ebff5a',
  fgScanPending: '#5DBB4C',
  borderSyncing: '#ebff5a',

  fgWarning: '#F99D00',
  borderWarning: '#65491C',
  bgWarning: '#262527',
  bgWarningSubtle: '#F99D001F',

  fgDanger: '#E5484D',
  borderDanger: '#E5484D',
  bgDanger: '#E5484D',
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

  fgCategory1: '#18bd18',
  bgCategory1: '#18bd181F',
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

export const mockTheme = {
  ...DefaultTheme,
  dark: true,
  colors,
};
