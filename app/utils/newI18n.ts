import { I18n } from 'i18n-js';

/**
 * The translations with the English text for a key a locale lacks, and every
 * `%{…}` left as written: the app fills its own `{name}` placeholders, and
 * Turkish writes a percentage as `%{n}`, which i18n-js would replace with
 * `[missing "%{n}" value]`.
 */
export function newI18n(file: ConstructorParameters<typeof I18n>[0]): I18n {
  const instance = new I18n(file);
  instance.enableFallback = true;
  instance.missingPlaceholder = (_i18n, placeholder) => placeholder;
  return instance;
}
