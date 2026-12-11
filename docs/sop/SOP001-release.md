# SOP001: Releasing a tested beta

Status: proposed, 2026-12-03. The decision this procedure carries out is
zingo-adrs zingo-mobile/0026, which names this document as the
specification it governs.

## What changed and why

Production has shipped from the head of `dev`. A fix for production
waited for everything else on `dev`, and everything on `dev` shipped with
it. On 2026-12-03 production was `zingo-3.0.0-324`, cut on 2026-10-31.
Eleven betas had shipped since, `dev` was 84 merges ahead, and a minor UI
bug found in production had no route out except the next full release.

zingolib met the same problem and answered it in its own SOP001 (zingo-adrs
zingolib/0064). A release is a candidate that was tested, and a fix travels
on a short-lived release line that excludes the rest of `dev`. This
procedure applies that model to the app. Its beta channel is the candidate,
and its prod channel is the release.

`docs/release_quickstart.md` keeps the mechanics of each step: the
channels, `release-prep`, the store uploads, the signing and the order of
tag and build. This document says which commit each step runs on.

## Terms

The two channels are prod (`org.ZingoLabs.Zingo`, "Zingo") and beta
(`org.ZingoLabs.Zingo.Beta`, "Zingo Beta"). A commit builds both from the
same JavaScript and the same Bundle Pin. They differ in bundle ID, name,
icon and build number.

A version `X.Y.Z` is shared by both channels. Each channel has its own
build number sequence, and the stores refuse a build lower than one they
already hold. A build number is taken when a commit carrying it merges into
`dev` or a release line. The next one is one above every number of that
channel on `dev`, on every open line and on every tag.

A candidate is a commit that carries the next prod version and build and
the next beta build, tagged `zingo-beta-X.Y.Z-B`. Testers install the beta
of that tag.

A release is the prod tag `zingo-X.Y.Z-P` on a candidate's commit. Nothing
is committed between the candidate and the release. The code testers ran
is the code that ships, under the prod bundle ID.

A release line is a branch `release/zingo-X.Y.Z`, created from a tag, that
holds fixes for that version and nothing else. It merges back into `dev`
after each candidate and is deleted once its release is tagged.

`zingo-beta-X.Y.Z-B` and `zingo-X.Y.Z-P` are tags, each on the commit its
build was made from. The beta a tester has installed is the beta of its
tag. The branches are `dev` and the release lines.

The mobile lead chooses `X.Y.Z`: a patch for a hotfix, a minor for a
release from `dev`, and a major when the app changes as a whole, as 3.0.0
did.

## The procedure

### 1. Prepare the candidate on dev

Branch `prep/zingo-X.Y.Z` from `dev` and bump both channels:

```sh
yarn release:prod:prep X.Y.Z P
yarn release:beta:prep X.Y.Z B
```

Commit both as `release: zingo X.Y.Z (P), beta (B)` and open the pull
request into `dev`. Before it merges, check that `binding-layer.json` pins
a Published Commit the team accepts shipping: a zingolib candidate or
release (zingolib SOP001, step 5), or a commit of zingolib `dev` that the
mobile lead accepts by name in the pull request.

The pull request opens a tracking issue, `release zingo X.Y.Z`, that lists
the evidence the cycle wants: the platforms and flows to test, and who
reports on each.

If a candidate is abandoned before its prod tag exists, its prod build
number was never taken, and the next candidate reuses it.

### 2. Tag and ship the candidate

Tag the merge commit and push the tag by its full ref:

```sh
git tag -a zingo-beta-X.Y.Z-B -m "release zingo beta X.Y.Z (B)" <merge commit>
git push origin refs/tags/zingo-beta-X.Y.Z-B
```

The tag starts `android-release.yaml`, which publishes the beta APKs as a
pre-release. Build the store binaries from a clean checkout of the tag and
upload them to Play Open testing and TestFlight External, as "Shipping
Beta" in `docs/release_quickstart.md` describes.

While a candidate is under test, the beta channel carries candidates
alone. A beta cut from the head of `dev` would replace the candidate on the
testers' phones and take a build number the line may need. Betas from
`dev` resume when the release is tagged or the candidate is abandoned.

### 3. Test the candidate

Evidence lands on the tracking issue as comments. A report is positive and
named: who ran what, on which platform, against which tag, and that it
passed. Both Android and iOS need a report. The Maestro nightly that ran at
the candidate's commit counts as evidence when it is green.

The candidate becomes the release when the mobile lead judges the evidence
sufficient. Silence is no report, and a candidate without reports is no
release.

### 4. A candidate needs a fix

Create the release line from the candidate's tag:

```sh
git switch -c release/zingo-X.Y.Z zingo-beta-X.Y.Z-B
git push -u origin release/zingo-X.Y.Z
```

Every fix is a pull request into the line, reviewed and checked as a pull
request into `dev`. Nothing enters the line from `dev` except the fix
itself. A fix that already merged on `dev` comes over as a cherry-pick pull
request that names the original. The label `backport` marks a pull request
into `dev` that a line wants.

The pull request that closes the round bumps the beta build to the next
free number and leaves the prod version and build as they are. Tag the
line's head `zingo-beta-X.Y.Z-B'`, ship it as in step 2, and test it as in
step 3. Then merge the line into `dev` with a merge commit. A squash or a
rebase would rewrite the fixes into commits that the tag does not name. The
merge resolves every version and build number to the higher of the two
sides.

A fix that needs a zingolib change follows zingolib SOP001, step 6: the
change lands on a zingolib release line, that line merges into zingolib
`dev`, and zingolib publishes the candidate's own commit. A pull request
into the mobile line then moves `binding-layer.json` to that commit. A line
never pins the head of zingolib `dev`, which carries what the line
excludes.

### 5. Tag the release

Tag the commit of the last candidate, the one the evidence closed on:

```sh
git tag -a zingo-X.Y.Z-P -m "release zingo X.Y.Z (P)" <candidate commit>
git push origin refs/tags/zingo-X.Y.Z-P
```

The tag starts `android-release.yaml`, which publishes the prod APKs as the
latest release with notes since the previous prod release. Build the store
binaries from a clean checkout of the tag and submit them, as "Shipping
Production" in `docs/release_quickstart.md` describes.

### 6. Close the cycle

- Confirm that the line's last merge into `dev` has landed, then delete the
  line.
- Close the tracking issue with the prod tag.
- Open the beta channel to `dev` again.

## A hotfix after the release

A defect in production starts a patch cycle on a line created from the prod
tag:

```sh
git switch -c release/zingo-X.Y.(Z+1) zingo-X.Y.Z-P
git push -u origin release/zingo-X.Y.(Z+1)
```

The first pull request into the line bumps both channels to `X.Y.(Z+1)`,
with the next free prod and beta builds. The fixes follow as in step 4,
and every other step runs as written: the candidate is tagged on the line,
tested, and released on the same commit, and the line merges into `dev`
after each candidate.

The test window of a hotfix covers the fixes and a smoke test of send,
receive and sync on both platforms. The tracking issue says which.

## Cadence

A release from `dev` every two weeks keeps the lines short. A candidate is
cut on schedule even when nothing large landed, and a hotfix line is for a
fix that cannot wait for the next one. The longer production sits behind
`dev`, the more a cherry-pick conflicts with code the line does not have.

zingo-adrs zingo-mobile/0011, still proposed, would give each prod build an
81-day lifetime, which this cadence keeps far away.

## What dev has to hold

Any merge commit of `dev` can become a candidate. Every pull request is
judged on whether `dev` could ship the moment it merges.

- A pull request merges into `dev` only when the work it describes is
  complete. A screen or flow that users cannot finish does not merge.
- A larger feature lands as increments that each hold that bar. An arc
  with no such increment lives on `integration/<name>`, which merges `dev`
  into itself and merges into `dev` when the arc is whole.
- The Maestro flows of a changed screen match it, and the visual review is
  accepted, in the pull request that changes the screen.
- `binding-layer.json` moves on `dev` only to a Published Commit the team
  accepts shipping.

## Not yet in place

These are recorded for review. Each one is its own change.

- `scripts/zm_descriptor.mjs` picks the highest tag at `HEAD` by version
  sort. With both tags on one commit it picks `zingo-beta-…`, and a prod
  build would read `zm_beta-X.Y.Z-B` on the About screen. The descriptor
  needs the channel being built before the first release under this
  procedure.
- `android-release.yaml` accepts a prod tag on any commit. It could refuse
  one whose commit carries no `zingo-beta-*` tag.
- `ci.yaml` runs on pushes to `main`, `dev` and `stable`. It needs
  `release/**`. Pull requests into a line already run CI.
- The tags `zingo-*` need a ruleset that forbids moving or deleting them,
  and `release/**` needs the protection `dev` has.
- The label `backport` and an issue template for the tracking issue.
- `release-prep` bumps one channel per run, and the next free build number
  is found by hand.
- `stable` is retired under zingo-mobile/0026. Its protection and its entry
  in `ci.yaml` go with it.
