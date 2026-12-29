/** A release on GitHub, with the page its tag names. */
export type Release = { version: string; build: number; url: string };

/** The build this app is: its version, its build number and its channel. */
export type AppBuild = { version: string; build: number; beta: boolean };

/** The official repository, as the update sheet names it. */
export const REPO = 'github.com/zingolabs/zingo-mobile';
const TAG_PAGE = `https://${REPO}/releases/tag/`;
const TAG_LINK =
  /href="https:\/\/github\.com\/zingolabs\/zingo-mobile\/releases\/tag\/zingo-(beta-)?(\d+)\.(\d+)\.(\d+)-(\d+)"/g;

const keyOf = (version: string, build: number): number[] => [
  ...version.split('.').map(Number),
  build,
];

const compare = (a: number[], b: number[]): number => {
  const differs = a.findIndex((n, i) => n !== b[i]);
  return differs === -1 ? 0 : a[differs] - b[differs];
};

/** The newest release of the channel in the feed, with its page built from the tag. */
export function newestRelease(
  feed: string,
  beta: boolean,
): Release | undefined {
  let newest: Release | undefined;
  for (const m of feed.matchAll(TAG_LINK)) {
    if (!!m[1] !== beta) {
      continue;
    }
    const version = `${m[2]}.${m[3]}.${m[4]}`;
    const build = Number(m[5]);
    if (
      !newest ||
      compare(keyOf(version, build), keyOf(newest.version, newest.build)) > 0
    ) {
      newest = {
        version,
        build,
        url: `${TAG_PAGE}zingo-${beta ? 'beta-' : ''}${version}-${build}`,
      };
    }
  }
  return newest;
}

/** A later version than this build, or a later build of the same version. */
export function isNewer(release: Release, app: AppBuild): boolean {
  const theirs = keyOf(release.version, release.build);
  const mine = keyOf(app.version, app.build);
  return (
    theirs.length === 4 &&
    mine.length === 4 &&
    [...theirs, ...mine].every(Number.isInteger) &&
    compare(theirs, mine) > 0
  );
}

/** An APK the user installed by hand, which is the only install no store updates. */
export function sideloaded(installer: string): boolean {
  return installer === 'unknown' || /\.packageinstaller$/.test(installer);
}
