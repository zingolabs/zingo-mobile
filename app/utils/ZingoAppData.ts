import {
  getApplicationName,
  getVersion,
  getBuildNumber,
} from 'react-native-device-info';

// Reverse of the split-APK encoding in android/app/build.gradle.kts:
// `versionCode = abi * 10000 + build`. Universal APK and AAB-derived
// Play installs have no ABI prefix (raw < 10000).
const ABI_BY_PREFIX: Record<number, string> = {
  1: 'arm-v7a',
  2: 'x86',
  3: 'arm64-v8a',
  4: 'x86_64',
};

/**
 * Human-facing Zingo version, e.g. "2.0.19 (308)" or
 * "2.0.19 (308, arm64-v8a)" when the install came from a split APK.
 *
 * Reads from the native binary at runtime so it reflects the channel the user
 * actually installed (prod vs beta), independent of the JS bundle.
 */
export function getZingoVersion(): string {
  const raw = Number(getBuildNumber());
  if (!Number.isFinite(raw)) {
    return `${getVersion()} (${getBuildNumber()})`;
  }
  const prefix = Math.floor(raw / 10000);
  const build = raw % 10000;
  const abi = ABI_BY_PREFIX[prefix];
  return abi
    ? `${getVersion()} (${build}, ${abi})`
    : `${getVersion()} (${build})`;
}

/**
 * Display name of the running app, e.g. "Zingo" or "Zingo Beta".
 *
 * Reads CFBundleDisplayName (iOS) / app_name resource (Android) at runtime so
 * the in-app UI matches the springboard label of the installed binary.
 */
export function getZingoName(): string {
  return getApplicationName();
}

// `require()` is resolved by Metro at bundle time, so both assets are shipped
// in every build; the runtime check just picks which one to render.
const PROD_LOGO = require('../../assets/img/logobig-zingo.png');
const BETA_LOGO = require('../../assets/img/logobig-zingo-beta.png');

/**
 * Big Zingo logo asset (drawer header, splash, QR center, etc).
 * Returns the beta-specific image when running the beta variant, otherwise the
 * production logo. Detection follows the same runtime app-name signal as
 * `getZingoName()`.
 */
export function getZingoLogo() {
  return isBetaApp() ? BETA_LOGO : PROD_LOGO;
}

/** Whether the running binary is the beta channel, which alone can set a server. */
export function isBetaApp(): boolean {
  return getApplicationName() === 'Zingo Beta';
}

/**
 * Substitute the `{app}` placeholder with the runtime app name in any
 * translation result. Called from the `translate` wrapper so every i18n
 * lookup picks up "Zingo Beta" when running the beta variant. `{name}` is
 * left alone: a screen fills it (a contact, an explorer).
 *
 * Handles strings, arrays and nested objects via a single JSON round-trip,
 * skipped when no `{app}` placeholder is present (the common case).
 */
export function substituteZingoName<T>(value: T): T {
  if (typeof value === 'string') {
    return value.includes('{app}')
      ? (value.replaceAll('{app}', getZingoName()) as unknown as T)
      : value;
  }
  const serialized = JSON.stringify(value);
  if (!serialized || !serialized.includes('{app}')) {
    return value;
  }
  return JSON.parse(serialized.replaceAll('{app}', getZingoName())) as T;
}

/** Substitutes the `{currency}` placeholder with the open wallet's currency in any translation result. */
export function substituteCurrency<T>(value: T, currency: string): T {
  if (typeof value === 'string') {
    return value.includes('{currency}')
      ? (value.replaceAll('{currency}', currency) as unknown as T)
      : value;
  }
  const serialized = JSON.stringify(value);
  if (!serialized || !serialized.includes('{currency}')) {
    return value;
  }
  return JSON.parse(serialized.replaceAll('{currency}', currency)) as T;
}
