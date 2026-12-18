/** The native network status JSON for a Nym client in `state`, beside a fast indexer link. */
export function networkStatusPayload(
  state: string,
  reconnect: { attempt: number; cause: string } | undefined = undefined,
): string {
  return JSON.stringify({
    indexer: { status: 'fast', label: 'Fast', severity: 'good' },
    nym: { state, ...reconnect },
  });
}
