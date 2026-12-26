// The real SDK's CommonJS build requires `@noble/ed25519`, which ships ESM
// only, so loading it under jest throws before any test runs. Nothing in the
// suite wants a live name lookup anyway: the resolver is a network call.
//
// `resolveName` answers "no such name" and `events` an empty history by
// default. The app sends the SDK's JSON-RPC over Nym itself, so a test routes
// `nymHttpPost` here with `__mocks__/znsOverNym.ts` and overrides a method for
// a hit:
//
//   import { ZNS } from 'zcashname-sdk';
//   ZNS.prototype.resolveName = jest.fn().mockResolvedValue({ address: 'u1...' });

const NETWORKS = {
  testnet: { url: 'https://light.zcash.me/zns-testnet' },
  mainnet: { url: 'https://light.zcash.me/zns-mainnet' },
};

class ZNS {
  constructor(options = {}) {
    this.network = options.network ?? 'testnet';
  }

  async resolveName() {
    return null;
  }

  async events() {
    return { events: [], total: 0 };
  }
}

module.exports = { NETWORKS, ZNS };
