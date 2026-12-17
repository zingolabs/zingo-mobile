import { SwapDirectionEnum } from '@app/swap/enums/SwapDirectionEnum';
import { SwapKitProviderEnum } from '@app/swap/enums/SwapKitProviderEnum';
import { routeIsShielded, swapAddressOf } from '@app/swap/shieldedPurchase';

const maya = SwapKitProviderEnum.MayachainStreaming;
const buy = SwapDirectionEnum.Inbound;
const sell = SwapDirectionEnum.Outbound;

describe('routeIsShielded', () => {
  it('Tests that a route lands shielded when NEAR carries it, in either direction', () => {
    for (const direction of [buy, sell]) {
      expect(
        routeIsShielded({ provider: SwapKitProviderEnum.Near, direction }),
      ).toBe(true);
    }
  });

  it('Tests that a route keeps a transparent address when Maya or THORChain carries it, in either direction', () => {
    for (const provider of [maya, SwapKitProviderEnum.ThorchainStreaming]) {
      for (const direction of [buy, sell]) {
        expect(routeIsShielded({ provider, direction })).toBe(false);
      }
    }
  });
});

describe('swapAddressOf', () => {
  it('Tests that a purchase paid to a unified address made that address', () => {
    expect(swapAddressOf({ direction: buy, destinationAddress: 'u1new' })).toBe(
      'u1new',
    );
    expect(
      swapAddressOf({ direction: buy, destinationAddress: 't1old' }),
    ).toBeUndefined();
  });

  it('Tests that a sale made its refund address and nothing else', () => {
    expect(
      swapAddressOf({
        direction: sell,
        destinationAddress: '0xabc',
        refundAddress: 'u1refund',
      }),
    ).toBe('u1refund');
    expect(
      swapAddressOf({ direction: sell, destinationAddress: '0xabc' }),
    ).toBeUndefined();
  });
});
