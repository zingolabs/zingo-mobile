import { useContext } from 'react';
import { ContextAppLoaded, useSwapService } from '@app/context';

/** Whether the open wallet can swap now, which is when the Swap tab exists. */
export function useCanSwap(): boolean {
  const { readOnly, server } = useContext(ContextAppLoaded);
  const swapService = useSwapService();
  return !readOnly && server.kind === 'remote' && !!swapService;
}
