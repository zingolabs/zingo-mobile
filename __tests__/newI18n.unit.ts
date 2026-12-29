jest.unmock('i18n-js');

import { newI18n } from '@app/utils/newI18n';

const i18n = newI18n({
  en: { sync: 'Syncing {n}%', only: 'English only' },
  tr: { sync: 'Senkronize ediliyor %{n}' },
});

test('Tests that a Turkish percentage keeps its %{n} for the app to fill when the locale is Turkish.', () => {
  i18n.locale = 'tr';
  expect(i18n.t('sync').replace('{n}', '28')).toBe('Senkronize ediliyor %28');
});

test('Tests that a key the locale lacks shows the English text when the locale is Turkish.', () => {
  i18n.locale = 'tr';
  expect(i18n.t('only')).toBe('English only');
});
