import { get } from 'lodash';

import { WHATS_NEW, showsWhatsNew, whatsNewFor } from '@app/releases/whatsNew';
import en from '@app/translations/en.json';
import es from '@app/translations/es.json';
import pt from '@app/translations/pt.json';
import ru from '@app/translations/ru.json';
import tr from '@app/translations/tr.json';

const news = {
  '3.1.0': [
    {
      icon: 'swap' as const,
      titleKey: 'whatsnew.a.title',
      bodyKey: 'whatsnew.a.body',
    },
  ],
};

test('Tests that an update shows its news when the last version seen is an older one', () => {
  expect(showsWhatsNew('3.1.0', '3.0.0', news)).toBe(true);
});

test('Tests that an update shows its news when no version was recorded before it', () => {
  expect(showsWhatsNew('3.1.0', '', news)).toBe(true);
});

test('Tests that the news show once when their version was already seen', () => {
  expect(showsWhatsNew('3.1.0', '3.1.0', news)).toBe(false);
});

test('Tests that a release shows nothing when it has no entry', () => {
  expect(showsWhatsNew('3.1.1', '3.1.0', news)).toBe(false);
  expect(whatsNewFor('3.1.1', news)).toEqual([]);
});

test('Tests that every registered news item has its title and body when the app runs in any of its languages', () => {
  const languages = [en, es, pt, ru, tr];
  Object.values(WHATS_NEW)
    .flat()
    .flatMap(item => [item.titleKey, item.bodyKey])
    .forEach(key =>
      languages.forEach(strings =>
        expect(typeof get(strings, key)).toBe('string'),
      ),
    );
});
