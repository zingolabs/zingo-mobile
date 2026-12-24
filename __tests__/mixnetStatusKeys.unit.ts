import {
  MIXNET_STATUS_KEYS,
  INITIAL_MIXNET_VIEW,
  deriveMixnetView,
} from '@app/walletBackend/transforms/mixnetView';
import { RPCMixnetIndicatorEnum } from '@app/walletBackend/enums/RPCMixnetIndicatorEnum';

test('R10: the closed status-key set derives from the indicator enum', () => {
  const derivedKeys = new Set([
    ...Object.values(RPCMixnetIndicatorEnum).map(s => `mixnet.status.${s}`),
    'mixnet.status.unknown',
  ]);
  expect(new Set(MIXNET_STATUS_KEYS)).toEqual(derivedKeys);
});

test('F10: every derivable view stays inside the closed key set', () => {
  const keys = new Set<string>(MIXNET_STATUS_KEYS);
  const derived = [
    INITIAL_MIXNET_VIEW,
    deriveMixnetView({
      kind: 'failure',
      failure: { reason: 'unrecognizedIndicator', claimed: 'sideways' },
    }),
    deriveMixnetView({
      kind: 'status',
      indicator: RPCMixnetIndicatorEnum.bootstrapping,
      detail: null,
      reconnecting: false,
      indexer: { kind: 'unlinked' },
    }),
    deriveMixnetView({
      kind: 'status',
      indicator: RPCMixnetIndicatorEnum.ready,
      detail: null,
      reconnecting: false,
      indexer: { kind: 'unlinked' },
    }),
    deriveMixnetView({
      kind: 'status',
      indicator: RPCMixnetIndicatorEnum.off,
      detail: null,
      reconnecting: false,
      indexer: { kind: 'unlinked' },
    }),
    deriveMixnetView({
      kind: 'status',
      indicator: RPCMixnetIndicatorEnum.died,
      detail: null,
      reconnecting: false,
      indexer: { kind: 'unlinked' },
    }),
  ];
  derived.forEach(view => expect(keys.has(view.statusKey)).toBe(true));
});
