# Zingo Android and iOS apps

Zingo Mobile is a shielded Zcash light-client wallet for Android and iOS, built with React Native and powered by the [Zingolib](https://github.com/zingolabs/zingolib) Rust SDK.

App Store: [https://apps.apple.com/app/zingo/id1668209531](https://apps.apple.com/app/zingo/id1668209531)

Google Play: [https://play.google.com/store/apps/details?id=org.ZingoLabs.Zingo](https://play.google.com/store/apps/details?id=org.ZingoLabs.Zingo)

## Security Vulnerability Disclosure

If you believe you have discovered a security issue, please contact us at:

zingodisclosure@proton.me

## Features

**Wallet**

- Light client: no full chain download, it syncs from a `lightwalletd` server through zingolib
- Follows the chain while it is open, so a payment shows up when it lands
- Background sync while the app is closed: once a day on Android, around 3 a.m., on an unmetered
  network while charging; when iOS grants a background processing task. Each night visits every wallet,
  the open one first, within 8 minutes 30 seconds on Android
- Create from a new seed, restore from a seed, or import a Unified Full Viewing Key (view-only)
- Several wallets, each with its own name, network and server. The header switches between them, and the
  Wallets sheet adds, renames or deletes one. Order list sorts each network's wallets, with arrows or by
  dragging a row after a long press, and every list of wallets follows that order. With more than six
  wallets the sheet gets a filter by name
- Wallets left on the device by a previous install are found and imported again
- Mainnet, Testnet and Regtest, fixed when the wallet is created; a server on another network is caught
  on opening, with a switch to the right one
- Offline mode: create or restore a wallet with no server, and sync once one is chosen. No swap is quoted or tracked
  while the wallet is Offline, and a swap in progress says it waits for a server. A sale whose deshield went out cannot be
  deleted until its vault payment is sent
- Seed backup flow (the words, a check that they are on paper, three words to confirm), with a reminder
  in History until it is done; a restored wallet counts as backed up
- Seed phrase and viewing key screens, behind device authentication
- Sync report with a scanning map, the last background sync, and Rescan
- A birthday below Sapling activation is raised to it, and the app says so once
- A wallet file that cannot be opened is classified (missing, encrypted…) and explained; Try Again
  retries without changing any setting
- After an update, What's New lists the release's changes once over History, and About opens it again. A
  fresh install gets a guided tour instead, replayed from Settings

**Transactions**

- Unified, Sapling, Transparent and TEX addresses; a TEX send goes out as two transactions through a
  temporary transparent address. History shows the first as "TEX first step" and names the
  `tex1…` address as the recipient of the second
- Shielded by default: new addresses are Ironwood unless Transparent is chosen
- From NU8, Sapling takes no new payments. Send refuses a Sapling recipient, and a unified address
  without Ironwood warns that the payment is public. A unified address with Ironwood and Sapling
  says the funds go to Ironwood. Receive and the address book mark Sapling
  addresses as legacy. The address book refuses new Sapling contacts. A saved one shows dimmed,
  offers only Copy and Delete, and an info icon says why
- The kind of a recipient comes from the wallet's own parse of the address, never its prefix. A
  `tu1…` address with Ironwood is unified and paid shielded. One whose only receiver is post-quantum
  shows as "Post-quantum transparent" in Send, the review, the contact sheet and the transaction
  detail, which also gains an "Address type" row. Send refuses an address whose expiry has passed
- Only the Max button sends the maximum: an amount typed by hand is sent as typed, the maximum included. A Max
  send whose amount changed after the review sends nothing and asks for a new review
- Max sends what fits one transaction. A wallet with more notes keeps the rest, which a later send
  can move
- Encrypted memos, with a byte counter
- Shield the transparent balance from History or Pools
- Any amount can be typed in the chosen fiat currency instead of ZEC (mainnet); what is sent is always
  ZEC, and Available follows the unit being typed
- Scan a QR into the recipient field
- `zcash:` payment links open the app and fill Send, as payment QR codes do (ZIP-321, first recipient).
  Unknown parameters are skipped, and a `req-` parameter the app does not know refuses the link
- Send progress in steps (build, mixnet, mempool, confirmations), with what to do when one fails. A
  failed send is never sent again on its own
- History with filters (received, sent, shielded, failed, memos, swaps), and Messages for transfers
  carrying memos, each with its amount
- Receive: every address grouped by pool, with tags, pins, ownership check and new addresses by type
- Pools: the balance per pool (Ironwood, Orchard (legacy), Sapling (legacy), Transparent); the legacy
  pools show only when they hold funds
- Financial Insight: activity over time and amounts per recipient; failed sends, which never left the wallet, are not counted

**Servers**

- Automatic, from a list, custom (with a test that shows each step) or offline, chosen per wallet. Zingo's
  zingod servers (zec.global, testnet.zec.global) are recommended on the main screen
- A server chosen for the open wallet, or Offline, takes over in place: the wallet stays open, the sync restarts
  on the new server, and one that does not answer leaves the wallet where it was. Automatic is kept even when the default
  server does not answer: the wallet reopens on it and syncs once it does. A wallet on a network with no
  default server (regtest) leaves Offline by typing a custom one
- Live list from the community registry ([hosh.zec.rocks](https://hosh.zec.rocks)), without servers under
  95% uptime over 30 days, followed by the built-in servers it lacks. Each server is timed from the device, and once every one has answered or
  timed out the list sorts quickest first, silent ones last. A server behind the chain tip is marked
- Server health in the sync line, the menu and a status sheet: slow, down, or answering without
  syncing. The sheet offers the best other server it measured, never one it moved away from in this
  session. The app never changes server on its own
- A sync session that fails twice in a row shows the server as not syncing, with the cause in the sheet. After six
  failures over two minutes the wallet launches no more sessions until a server change or a rescan, both offered in the sheet
- In Automatic on another server, the default server is checked every 10 minutes, and the way back is
  offered once it answers up to date
- A wallet that cannot open because of its server offers Change server and Retry connection

**Privacy**

- Nym mixnet client inside zingolib (Nym 4), started with the wallet. It is always on: the app has no
  switch to turn it off
- Sending fails closed: a payment goes out over the mixnet or not at all
- What travels the mixnet, and what does not:

  | Over the mixnet                                                                 | Not over the mixnet (direct connection)                                                                                           |
  | ------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
  | Every payment: sends, shielding, the Ironwood migration and swap deposits       | Wallet sync with the `lightwalletd` server (a system VPN such as NymVPN can cover it)                                             |
  | The ZEC price in USD (zingolib) and in any other currency (CoinGecko, Coinbase) | Server checks: the latency and tip of each server, the server health and the custom server test                                   |
  | Midgard and Mayanode, for Maya and THORChain swaps                              | SwapKit: quotes, orders and tracking (its key travels in a header, which zingolib cannot send over the mixnet yet, zingolib#3481) |
  | Zcash Names lookups                                                             | Explorer links, which open in the browser                                                                                         |
  | Token logos in the swap picker                                                  |                                                                                                                                   |
  | The server list from hosh.zec.rocks, once a wallet is open                      |                                                                                                                                   |

- A request that needs the mixnet waits for it and never falls back to a direct connection: while the
  mixnet starts or reconnects, the price is missing, token logos show their letters and Zcash Names
  lookups fail. Before a wallet opens there is no mixnet, so the last list fetched over it applies
  (kept for 6 hours, then asked again), or the built-in server list when there is none
- On Android every change of network (Wi-Fi to mobile data, a new address) is reported to the wallet,
  which moves the Nym client to the new network at once. Other platforms watch the network themselves
- Mixnet Doctor: shows the Nym client and indexer state, the reconnect attempt and its cause, and a
  journal, checks the server directly on request, and gives a redacted report to copy
- Hide sensitive values from the header: amounts, addresses and contact names (only their first letter
  shows) are masked across History, Messages, Insight and the transaction detail until a tap reveals them
- Flip to hide (Settings, off by default): turning the phone face down and back up within half a second
  hides or shows the amounts
- Screenshots and screen recording blocked on the seed and key screens (Android `FLAG_SECURE`, capture
  detection on iOS); a copied seed or viewing key is cleared from the clipboard after 60 seconds

**Swaps**

- Swap ZEC to and from assets on other chains through SwapKit (NEAR Intents, Maya, THORChain and Flashnet)
- Reversing a swap keeps the coin chosen and sells what the quote would have bought (1 ZEC → 800 USDT
  becomes 800 USDT → ZEC). With no quote yet the amount is cleared
- A quote that fails with no route on screen offers Try again, which can be pressed again every five seconds
  and counts the seconds left beside it
- Routes compared against the market rate, with the slippage tolerance chosen
- Swap history, detail and tracking, with links to each chain's explorer and refund tracking. A completed
  swap shows what it cost, and Swap more starts a new one the same way
- When a provider offers no route, its own reason is given (a minimum to reach, a pair it does not
  trade…); a provider that refuses to start a swap it has just quoted is set aside, with its reason
- Deposit QR and payment link for paying a purchase from another wallet; a token deposit that needs a
  memo gets no QR, since no payment link can carry it
- Buying ZEC with a token (USDT, USDC…) from another wallet never goes through Maya or THORChain: their
  memo travels only through the router contract, which no wallet's Send calls, and a plain token transfer
  to their vault is neither seen nor refunded. Those routes are listed as unavailable, with the reason;
  paying with a chain's own coin (BTC, ETH…) keeps them
- The address field reads a QR code and checks each chain's format
- A Maya deposit is paid in one shielded transaction, with its memo in a 0 ZEC note to Maya's memo
  address, when Maya takes it; otherwise, and for THORChain, the memo rides in an OP_RETURN after a
  deshield. A deposit whose second transaction did not go out is finished by Try Again
- From NU8, Maya pays purchases and refunds to transparent addresses only
- A NEAR purchase lands shielded, in Ironwood, from any chain, and a NEAR sale's refund goes to a new
  unified address
- When SwapKit refuses the unified address, the swap goes ahead with the transparent one
- Buying ZEC through NEAR for less than $300 first warns that NEAR refunds no mistake (wrong coin, wrong
  network) under that line. The warning can be hidden for good
- An expired purchase is still watched for a late payment
- The addresses made for swaps have their own group in Receive
- When the swap service is busy (it rate-limits the app's key), quotes pause with a countdown and resume
  by themselves
- Swap records are kept per wallet and cleared with it
- Midgard and Mayanode go over the mixnet, SwapKit over a direct connection. The ZEC deposit itself is a
  payment and goes through the mixnet
- Live values (the amount typed, routes, fees, the review) show in the chosen fiat currency; a finished
  swap keeps the USD values it was recorded with, shown only when the currency is USD

**Ironwood migration**

- Meet Ironwood, then a choice: migrate now or not; the migration sends the Orchard funds to Ironwood
  in self-transactions that confirm together

**Address book**

- Contacts per network, searchable, shared by every wallet on the device. A contact that holds an
  address of the open wallet is listed in the other wallets only
- Tags name addresses of one wallet (yours from Receive, and the address a swap makes). They live with
  that wallet and leave with it
- An address of the open wallet with a tag and a contact shows both names, as `tag / contact`
- Other wallets: the recipient picker lists the user's other wallets of the network, each with the newest
  unified address no swap made. Each wallet saves that address when it opens, and the first launch after
  an update reads it from the wallets offline. Send marks such an address as `Wallet · name` and never
  offers it as a contact, the review before sending names the wallet, and its transaction reads as sent
  to that wallet, with Send more
- Contacts on other chains too, with Swap To / Swap From
- Scan a QR into a contact, or save one from Send, Swap or a transaction's detail
- Zcash Names: type `alice`, `alice.zcash` or `alice.zec` in Send, or a full name in a contact, and it
  resolves to the address. Right before the review, the name a payment was reached by is asked again.
  That is a typed name, or the name of a contact picked in the book or in Send. When the owner moved
  the name, the review shows the old and the new address, and the button sends to the new one. A
  move to a transparent address carries the public payment warning. A contact saved from the name
  then keeps the new address. When the name moved, its history is read too. A name registered again,
  bought, sold or released since the address you had stops the payment, even after a later update.
  A name nobody holds, or a move to an address on another network, also stops the payment. A change
  to the recipient during the lookup opens no review, and a notice asks for the next press. A typed,
  pasted or scanned address is paid as it is, and the review says when a contact saved from a name
  holds it. A ZNS name proves nothing about the address behind it. Answers are kept for five
  minutes, a lookup goes over the mixnet and waits at most 45 s, and a lookup that fails says so apart
  from a name nobody holds

**Settings**

- Languages: English, Spanish, Portuguese, Russian and Turkish
- Currency for the ZEC price: 32 fiat currencies (the ECB reference set, RUB and ARS), searchable by name
  or code, with the device region's currencies first as recommended. USD comes from zingolib; any other
  currency comes from CoinGecko and Coinbase over the mixnet, the first valid answer winning, and only the
  chosen one is asked for. Past transactions keep their USD price, so their fiat shows only when the currency is USD
- The currency can also be changed from Home, by tapping the fiat value under the balance (a pill whose
  edge counts down to the next price), and from the start menu's chip; a choice there applies at once.
  A fresh install starts in the device region's currency, and an existing one keeps USD until changed
- Block explorer for transactions and addresses (ZcashExplorer, ZecBlock, ZecBlock Private, ShieldedScan,
  ZExplorer or none)
- Device authentication (biometrics or the device PIN, Android 9 and 10 included) to open the app, and again
  before a send, a swap deposit, the seed or the viewing key, importing or deleting a wallet, and turning it off.
  A return after a minute away asks again, with the lock screen over the open wallet
- Support email with redacted diagnostics
- New version notice, for an APK installed from GitHub only (never on iOS, Play or another store): once
  a session, 30 to 180 s after Nym is ready, the app reads GitHub's releases feed over Nym (at most once a
  day, never over clearnet). A newer release of the same channel (prod or beta) shows a card at the end of
  Home's notices, hidden until the next release with its X. Its Update button opens a sheet that warns the
  browser leaves Nym, names the official repository, and offers Copy link and Open on GitHub. About shows
  the new release or when the app was last found up to date. Nothing is downloaded or installed by the app.
  On by default, with a switch in Settings

## Building The App

Please see the platform-specific [iOS](./docs/ios_developer_quickstart.md) and [Android](./docs/android_developer_quickstart.md) quickstarts.

- Node is pinned in `.nvmrc` (`nvm install` reads it), and the package manager is Yarn 1.
- Swaps need a SwapKit API key. Set `SWAPKIT_API_KEY` before `yarn install`: its `postinstall` writes
  `app/swap/swapKitSecrets.ts`, which is gitignored. Without the variable a placeholder is written, so
  TypeScript and Jest still run, but every swap call fails.
- The first build fetches the Binding Layer (see below), which needs network access to `ghcr.io`.

## The Binding Layer

The Rust wallet, with its Nym client and its Kotlin and Swift bindings,
live in [zingolabs/zingolib](https://github.com/zingolabs/zingolib), which
publishes them as Prebuilt Bundles. This repository pins one published
zingolib commit in `binding-layer.json`, the Bundle Pin (ADR
zingo-mobile/0020). The Android and iOS builds fetch the pinned bundles
through the `fetch:binding-layer` script. A build host needs Node and
network access to `ghcr.io` the first time. `yarn pin <commit>` moves the
pin to another published commit. The tests that read zingolib's source
run in zingolib.

## Releasing

Zingo ships as two parallel apps from this repo:

- **Production** (`org.ZingoLabs.Zingo`): App Store and Play Production.
- **Beta** (`org.ZingoLabs.Zingo.Beta`): TestFlight External and Play Open Testing.

Both share the same JS bundle and Rust libs; only the native shell differs
(bundle ID, display name, icon with `BETA` band). Version/build bumps are
scoped per channel via:

```bash
yarn release:prod:prep <version> <build>
yarn release:beta:prep <version> <build>
```

Create the tag **before** building the app: the About screen shows the
zingo-mobile descriptor that the app build computes, so an app built before the
tag ships naming its commit instead of the tag.
See [Release order](./docs/release_quickstart.md#release-order-tag-first-then-build).

Pushing a `zingo-<version>-<build>` or `zingo-beta-<version>-<build>` tag
triggers a CI workflow that builds the 4 ABI APKs and a universal APK on the
tagged commit, against the Binding Layer AAR that the Bundle Pin names, and
publishes them to a fresh GitHub Release.

Full step-by-step for both stores, signing setup, and the underlying iOS/Android
flavor architecture: see [docs/release_quickstart.md](./docs/release_quickstart.md).

## Architecture decision records

Architecture decision records live in
[zingo-adrs](https://github.com/zingolabs/zingo-adrs), and zingo-mobile's own
records sit under `docs/adr/zingo-mobile/` once the submodule is initialised.
The [zingo-adrs README](https://github.com/zingolabs/zingo-adrs#pointing-a-code-repository-at-zingo-adrs) explains how to read them, advance the
pointer, and propose a record.

[CONTEXT.md](./CONTEXT.md) is the glossary of the terms this repository uses,
and [docs/agents/](./docs/agents/) holds the notes for coding agents (domain,
security practices, wallet file states, issue triage).

## Testing

### JavaScript checks

These run on every pull request:

- `yarn test`: the Jest suite
- `yarn typecheck`: TypeScript
- `yarn lint:check`: ESLint
- `yarn prettier:check`: Prettier over every JS/TS file in the repository, so one unformatted file fails it
- `yarn check:compiler:changed --base=origin/dev`: the React Compiler ratchet; a changed file may not
  add bailouts over its version in the base

### Memory Benchmark

Peak heap per wallet-file path, on a connected Android device or emulator.

- `yarn bench:memory`: measure and compare against `scripts/wallet_memory_baseline.json`, non-zero exit on a regression
- `yarn bench:memory --report`: measure only
- `yarn bench:memory:accept`: record a new baseline

### Device Tests

The device tests exercise the Binding Layer through Kotlin and Swift on an
emulator or a simulator. An annotation on each Android test class names its
kind (`CONTEXT.md` defines the terms).

- An offline device test (`@OfflineDeviceTest`) opens a wallet with an empty
  server URI and reads no chain.
- A public-chain test (`@PublicChainTest`) reads mainnet or testnet through a
  public server. A test that needs funds reads a testnet fixture wallet
  (`docs/testnet_fixture_wallets.md`).

The `android-ubuntu-integration-test-ci` workflow runs both kinds on every
pull request, and `ios-integration-test` runs the XCTest classes of
`ios/ZingoTests`.

To run the Android tests, boot an emulator and run these commands from the
`android` directory. Replace `x86_64` with the ABI of the emulator.

```sh
./gradlew :app:connectedProdDebugAndroidTest \
  -PreactNativeArchitectures=x86_64 \
  -Pandroid.testInstrumentationRunnerArguments.annotation=org.ZingoLabs.Zingo.OfflineDeviceTest

./gradlew :app:connectedProdDebugAndroidTest \
  -PreactNativeArchitectures=x86_64 \
  -Pandroid.testInstrumentationRunnerArguments.annotation=org.ZingoLabs.Zingo.PublicChainTest \
  -Pandroid.testInstrumentationRunnerArguments.timeout_msec=420000
```

To run the iOS tests, open `ios/Zingo.xcworkspace` in Xcode and run the
`ZingoTests` target on a simulator.

### End-to-End Tests (Maestro UI flows)

[Maestro](https://maestro.mobile.dev/) drives the released app from the
outside, asserting on the rendered UI. Flows live in `.maestro/` as YAML
(`01_new_wallet.yaml` to `09_screen_awake.yaml`). They run nightly in CI via
`.github/workflows/maestro-nightly.yaml` against both Android and iOS;
this is the e2e suite that PR reviewers and releases lean on.

To run locally:

1. Install the Maestro CLI: <br />
   `curl -Ls "https://get.maestro.mobile.dev" | bash` (puts the binary in `~/.maestro/bin`)

2. Boot an emulator/simulator and install the app you want to test against
   (debug or release). Maestro talks to whatever device is currently
   selected by `adb` / `xcrun simctl`.

3. From the repo root: <br />
   `maestro test --exclude-tags=screen-awake .maestro/`
   Or run a single flow: <br />
   `maestro test .maestro/01_new_wallet.yaml`

The flows restore or create their wallets on mainnet, and need network
access. The `screen-awake` flow runs alone in CI, after a step that
shortens the device's screen-off timeout. New e2e coverage lands as
Maestro flows.

## Storybook & visual review

Browse components in isolation with Storybook (on-device via
`yarn storybook:ios`/`storybook:android`, web via `yarn storybook:web`).

The web build powers per-PR visual regression: `yarn visual` captures and
diffs components and animations against a baseline. On a pull request whose
captures changed, a comment of `/visual-accept` by someone with write access
records the new baseline. See [visual/README.md](./visual/README.md) for the
harness, and [.github/CLOUDFLARE.md](./.github/CLOUDFLARE.md) for the
Cloudflare Pages deploy that publishes the review site.

## Troubleshooting

For notes on known issues and problems, see the [trouble-shooting notes](./TROUBLESHOOTING.md).
