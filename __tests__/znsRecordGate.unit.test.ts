/**
 * The record signature gate on a name lookup. A record that carries a
 * signature passes only when it verifies against the pinned operator key; a
 * tampered address, a signature from another key, or a signature that cannot
 * be verified is refused, and the refusal is not cached.
 */
import * as ed from '@noble/ed25519';
import { ZNS } from 'zcashname-sdk';
import { AddressBookFileClass, ChainNameEnum } from '@app/AppState';
import { clearZnsCache, resolveZnsName } from '@app/uris/resolveZnsName';
import { ZNS_OPERATOR_KEY, gateRecord } from '@app/uris/znsRecordGate';
import { recheckZnsContact } from '@app/uris/recheckZnsContact';

// The vectors of znsRecordSignature.unit.test.ts, made with zcashname-sdk 0.12.0.
const OPERATOR = 'ebVWLo/mVPlAeLES6KmLp5AfhTrmlb7X4OORC60ElmQ=';
const UA =
  'utest17ax7n7shdzechufvzt5k6cmke0t92l7elfyl0qldcnrjxfmhjejts8rtatvdh0ph96c2uhlxmnpkpnlw8ux4a89dshu29fh6nquutq2g';
const SIG =
  'DCyocQzbpvi3vCgLYZZeUx/RzpB4+bMezkhqQBt03Vqnj8JZk4y2AmhFe4haus5GK6h0bXxj2l/1six5Rjv1CQ==';
const OTHER_UA = UA.replace('q', 'p');
const TESTNET = ChainNameEnum.testChainName;

/** A contact saved from the name, holding the address the operator signed. */
const saved = new AddressBookFileClass(
  'Aigerim',
  UA,
  '#e35f36',
  false,
  TESTNET,
  'ZEC',
  'aigerimcakes.zec',
);

const otherKeySignature = (): string => {
  const secret = ed.etc.concatBytes(new Uint8Array(31), new Uint8Array([9]));
  const message = new TextEncoder().encode(`CLAIM:aigerimcakes:${UA}`);
  return btoa(String.fromCharCode(...ed.sign(message, secret)));
};

const signed = {
  name: 'aigerimcakes',
  address: UA,
  nonce: 0,
  txid: 'b'.repeat(64),
  height: 4764759,
  last_action: 'claim',
  signature: SIG,
};
const tampered = { ...signed, address: OTHER_UA };
const forged = { ...signed, signature: otherKeySignature() };
const unsigned = { ...signed, signature: null };

/** Makes the SDK answer `resolveName` with `record`. */
const serve = (record: unknown) =>
  jest.spyOn(ZNS.prototype, 'resolveName').mockResolvedValue(record as never);

beforeEach(() => {
  ZNS_OPERATOR_KEY.testnet = OPERATOR;
  clearZnsCache();
});

afterEach(() => {
  ZNS_OPERATOR_KEY.testnet = undefined;
  jest.restoreAllMocks();
  clearZnsCache();
});

describe('the signature gate on resolveZnsName', () => {
  test('Tests that a record signed by the pinned operator key passes and reads as verified.', async () => {
    serve(signed);
    await expect(
      resolveZnsName('aigerimcakes.zec', TESTNET),
    ).resolves.toMatchObject({ ok: true, address: UA, signature: 'verified' });
  });

  test('Tests that a record whose address differs from the signed one is refused.', async () => {
    serve(tampered);
    await expect(
      resolveZnsName('aigerimcakes.zec', TESTNET),
    ).resolves.toEqual({ ok: false, reason: 'bad-signature' });
  });

  test('Tests that a record signed by another key is refused.', async () => {
    serve(forged);
    await expect(
      resolveZnsName('aigerimcakes.zec', TESTNET),
    ).resolves.toEqual({ ok: false, reason: 'bad-signature' });
  });

  test('Tests that a signed record is refused when no operator key is pinned, so an unverifiable signature is never accepted.', async () => {
    ZNS_OPERATOR_KEY.testnet = undefined;
    serve(signed);
    await expect(
      resolveZnsName('aigerimcakes.zec', TESTNET),
    ).resolves.toEqual({ ok: false, reason: 'bad-signature' });
  });

  test('Tests that a record with no signature passes without the verified mark. The live indexers serve such records.', async () => {
    serve(unsigned);
    const found = await resolveZnsName('aigerimcakes.zec', TESTNET);
    expect(found).toMatchObject({ ok: true, address: UA });
    expect(found).not.toHaveProperty('signature');
  });

  test('Tests that a refused record is not cached: the next lookup asks again and is refused again.', async () => {
    const sdk = serve(tampered);
    await resolveZnsName('aigerimcakes.zec', TESTNET);
    await expect(
      resolveZnsName('aigerimcakes.zec', TESTNET),
    ).resolves.toEqual({ ok: false, reason: 'bad-signature' });
    expect(sdk).toHaveBeenCalledTimes(2);
  });

  test('Tests that the check right before a payment to a contact saved from the name stops the payment when the record now fails its signature.', async () => {
    serve(tampered);
    await expect(
      recheckZnsContact(UA, '', [saved], TESTNET),
    ).resolves.toEqual({ kind: 'refused', alias: 'aigerimcakes.zec' });
  });
});

describe('gateRecord', () => {
  test('Tests that an absent or null signature reads as unsigned and an empty or non-text one is refused.', () => {
    expect(gateRecord({ ...signed, signature: undefined }, 'testnet')).toEqual({
      kind: 'unsigned',
    });
    expect(gateRecord(unsigned, 'testnet')).toEqual({ kind: 'unsigned' });
    expect(gateRecord({ ...signed, signature: '' }, 'testnet')).toEqual({
      kind: 'refused',
      why: 'malformed',
    });
    expect(gateRecord({ ...signed, signature: 7 }, 'testnet')).toEqual({
      kind: 'refused',
      why: 'malformed',
    });
  });

  test('Tests that the key pinned for one network does not verify a record on the other.', () => {
    expect(gateRecord(signed, 'testnet')).toEqual({ kind: 'verified' });
    expect(gateRecord(signed, 'mainnet')).toEqual({
      kind: 'refused',
      why: 'noOperatorKey',
    });
  });

  test('Tests that a signed record with an action the operator never signs is refused.', () => {
    expect(gateRecord({ ...signed, last_action: 'LIST' }, 'testnet')).toEqual({
      kind: 'refused',
      why: 'unknownAction',
    });
  });
});
