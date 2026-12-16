import { useCallback } from 'react';
import {
  SwapDirectionEnum,
  SwapKitProviderEnum,
  routeIsShielded,
} from '@app/swap';

/** What the routes sheet says about shielded routes under its list. */
export type ShieldedNoteType = 'purchase' | 'refund' | null;

/** Which routes land shielded, and the note that goes with them. */
export function useShieldedRoutes(args: {
  direction: SwapDirectionEnum;
  providers: readonly SwapKitProviderEnum[];
}): {
  isShielded: (provider: SwapKitProviderEnum) => boolean;
  note: ShieldedNoteType;
} {
  const { direction, providers } = args;
  const sale = direction === SwapDirectionEnum.Outbound;

  const isShielded = useCallback(
    (provider: SwapKitProviderEnum) => routeIsShielded({ provider, direction }),
    [direction],
  );

  const note: ShieldedNoteType = providers.some(isShielded)
    ? sale
      ? 'refund'
      : 'purchase'
    : null;

  return { isShielded, note };
}
