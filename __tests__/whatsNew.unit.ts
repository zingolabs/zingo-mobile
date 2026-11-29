import { showsWhatsNew, whatsNewFor } from '@app/releases/whatsNew';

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
