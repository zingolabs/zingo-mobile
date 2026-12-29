import { isNewer, newestRelease, sideloaded } from '@app/updates/release';

const link = (tag: string) =>
  `<link rel="alternate" type="text/html" href="https://github.com/zingolabs/zingo-mobile/releases/tag/${tag}"/>`;

const FEED = [
  link('zingo-beta-3.1.2-363'),
  link('zingo-3.1.1-326'),
  link('zingo-3.1.0-325'),
  link('zingo-beta-3.1.1-362'),
  '<a href="https://example.com/releases/tag/zingo-9.9.9-999">bait</a>',
].join('\n');

test('Tests that a prod build picks the newest prod tag when the feed mixes betas in', () => {
  expect(newestRelease(FEED, false)).toEqual({
    version: '3.1.1',
    build: 326,
    url: 'https://github.com/zingolabs/zingo-mobile/releases/tag/zingo-3.1.1-326',
  });
});

test('Tests that a beta build picks the newest beta tag when the feed mixes prod releases in', () => {
  expect(newestRelease(FEED, true)?.url).toBe(
    'https://github.com/zingolabs/zingo-mobile/releases/tag/zingo-beta-3.1.2-363',
  );
});

test('Tests that no release is found when the feed has no link of the release tag form. A link to another host does not count.', () => {
  expect(
    newestRelease(
      '<a href="https://example.com/releases/tag/zingo-9.9.9-999">x</a>',
      false,
    ),
  ).toBeUndefined();
});

test('Tests that a release is newer when its version or its build is later', () => {
  const app = { version: '3.1.1', build: 326, beta: false };
  const release = (version: string, build: number) => ({
    version,
    build,
    url: '',
  });
  expect(isNewer(release('3.1.2', 1), app)).toBe(true);
  expect(isNewer(release('3.1.1', 327), app)).toBe(true);
  expect(isNewer(release('3.1.1', 326), app)).toBe(false);
  expect(isNewer(release('3.0.9', 400), app)).toBe(false);
});

test('Tests that only a hand-installed APK counts as sideloaded. Play and other stores do not.', () => {
  expect(sideloaded('unknown')).toBe(true);
  expect(sideloaded('com.google.android.packageinstaller')).toBe(true);
  expect(sideloaded('com.android.vending')).toBe(false);
  expect(sideloaded('org.fdroid.fdroid')).toBe(false);
});
