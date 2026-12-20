import * as ed from '@noble/ed25519';
import {
  checkRecordSignature,
  recordSigningPayload,
  verifyEd25519,
} from '@app/uris/znsRecordSignature';

// Vectors made with zcashname-sdk 0.12.0 in Node: its verifyRegistration and verifyProof return true for them.
const OPERATOR = 'ebVWLo/mVPlAeLES6KmLp5AfhTrmlb7X4OORC60ElmQ=';
const UA =
  'utest17ax7n7shdzechufvzt5k6cmke0t92l7elfyl0qldcnrjxfmhjejts8rtatvdh0ph96c2uhlxmnpkpnlw8ux4a89dshu29fh6nquutq2g';
const SIG =
  'DCyocQzbpvi3vCgLYZZeUx/RzpB4+bMezkhqQBt03Vqnj8JZk4y2AmhFe4haus5GK6h0bXxj2l/1six5Rjv1CQ==';
const signed = {
  name: 'aigerimcakes',
  address: UA,
  nonce: 0,
  last_action: 'claim',
  signature: SIG,
};
describe('checkRecordSignature', () => {
  test('Tests that a record signed by the operator key reads as valid. The signed text is CLAIM, the name and the address.', () => {
    expect(checkRecordSignature(signed, { offeredKey: OPERATOR })).toEqual({
      kind: 'valid',
      payload: `CLAIM:aigerimcakes:${UA}`,
    });
  });

  test('Tests that a record reads as invalid when its address differs from the signed one.', () => {
    expect(
      checkRecordSignature(
        { ...signed, address: UA.replace('q', 'p') },
        { offeredKey: OPERATOR },
      ).kind,
    ).toBe('invalid');
  });

  test('Tests that a record reads as invalid when another key signed it.', () => {
    const other = ed.etc.concatBytes(new Uint8Array(31), new Uint8Array([9]));
    const key = btoa(String.fromCharCode(...ed.getPublicKey(other)));
    expect(checkRecordSignature(signed, { offeredKey: key }).kind).toBe('invalid');
  });

  test('Tests that a record reads as unsigned when the answer has no signature. The live light.zcash.me answer of 20 Dec 2026 is used.', () => {
    const live = {
      name: 'aaron',
      address:
        'u12zsp6tdmy0h7qn3n5f24alvlg8luyzumgp3qpprcltuhwge2rs7xfm7g6524jvjf4v4sutlndp9jmrr72cyvwapx9n9rlx94zqa7s5td',
      txid: 'd7f30d03c6499439fa5bca5ac8b662bf3eecea007c588f969da3d8d9fcbe3a67',
      height: 3575826,
      last_action: 'claim',
      expires_at: '1824339371',
    };
    expect(checkRecordSignature(live, { offeredKey: OPERATOR })).toEqual({
      kind: 'unsigned',
    });
  });

  test('Tests that the pinned key wins over a new key the indexer offers. The check stops before any signature math.', () => {
    expect(
      checkRecordSignature(signed, {
        pinnedKey: OPERATOR,
        offeredKey: 'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=',
      }).kind,
    ).toBe('operatorKeyChanged');
  });

  test('Tests that a signed record reads as noOperatorKey when no key is known.', () => {
    expect(checkRecordSignature(signed, {}).kind).toBe('noOperatorKey');
  });

  test('Tests that a LIST record reads as unknownAction. The indexer keeps a LIST signature on the listing.', () => {
    expect(
      checkRecordSignature({ ...signed, last_action: 'LIST' }, { offeredKey: OPERATOR }),
    ).toEqual({ kind: 'unknownAction', action: 'LIST' });
  });
});

describe('recordSigningPayload', () => {
  test('Tests that UPDATE, DELIST and RELEASE carry the nonce in the signed text, as the indexer signs them.', () => {
    expect(
      recordSigningPayload({ name: 'a', address: 'u1x', nonce: 4, lastAction: 'UPDATE' }),
    ).toBe('UPDATE:a:u1x:4');
    expect(recordSigningPayload({ name: 'a', nonce: 2, last_action: 'delist' })).toBe(
      'DELIST:a:2',
    );
    expect(recordSigningPayload({ name: 'a', last_action: 'RELEASE' })).toBeUndefined();
  });
});

describe('verifyEd25519', () => {
  test('Tests that malformed base64 and wrong lengths read as false.', () => {
    expect(verifyEd25519('x', 'not base64!', OPERATOR)).toBe(false);
    expect(verifyEd25519('x', SIG, 'AAAA')).toBe(false);
  });
});
