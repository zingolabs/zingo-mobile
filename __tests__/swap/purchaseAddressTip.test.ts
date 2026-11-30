jest.mock('@app/RPCModule', () =>
  require('../../__mocks__/rpcModuleProxy').rpcModuleProxyMock(),
);

import { SwapKitProviderEnum } from '@app/swap/enums/SwapKitProviderEnum';
import { purchaseAddressTip } from '@screens/Swap/purchaseAddressTip';

const en = require('@app/translations/en.json');
const t = (key: string) => en.swap[key.replace('swap.', '')];

test('Tests that the tip names a unified address and the Ironwood pool when NEAR pays the purchase shielded', () => {
  const tip = purchaseAddressTip(
    { kind: 'route', provider: SwapKitProviderEnum.Near, shielded: true },
    t,
  );
  expect(tip).toContain('unified address');
  expect(tip).toContain('NEAR');
  expect(tip).toContain('Ironwood');
});

test('Tests that the tip names the Sapling pool when Maya pays the purchase shielded', () => {
  expect(
    purchaseAddressTip(
      {
        kind: 'route',
        provider: SwapKitProviderEnum.MayachainStreaming,
        shielded: true,
      },
      t,
    ),
  ).toContain('Sapling');
});

test('Tests that the tip names a transparent address when the route pays transparent', () => {
  expect(
    purchaseAddressTip(
      {
        kind: 'route',
        provider: SwapKitProviderEnum.ThorchainStreaming,
        shielded: false,
      },
      t,
    ),
  ).toBe(en.swap['tip-derived']);
});

test('Tests that the tip leaves the pool to the provider when no route is chosen yet', () => {
  expect(purchaseAddressTip({ kind: 'none' }, t)).toBe(
    en.swap['tip-derived-any'],
  );
});
