import {
  providerShortLabel,
  shieldedPool,
  SwapKitProviderEnum,
} from '@app/swap';

export type PurchaseRoute =
  | { kind: 'none' }
  | { kind: 'route'; provider: SwapKitProviderEnum; shielded: boolean };

/** Says what address a purchase lands on: a unified one when the route pays shielded, a transparent one otherwise, either before a route is chosen. */
export function purchaseAddressTip(
  route: PurchaseRoute,
  t: (key: string) => string,
): string {
  if (route.kind === 'none') {
    return t('swap.tip-derived-any');
  }
  return route.shielded
    ? t('swap.tip-derived-shielded')
        .replace('{provider}', providerShortLabel(route.provider))
        .replace('{pool}', shieldedPool(route.provider))
    : t('swap.tip-derived');
}
