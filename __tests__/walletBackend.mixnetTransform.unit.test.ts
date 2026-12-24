import { RPCMixnetIndicatorEnum } from '@app/walletBackend/enums/RPCMixnetIndicatorEnum';
import {
  STARTING_REPORT,
  describeRejection,
  transformNetworkStatus,
} from '@app/walletBackend/transforms/mixnetTransform';
import { networkStatusPayload } from '../__mocks__/dataMocks/mockMixnetStatus';

const FAST = { kind: 'linked', link: 'fast', label: 'Fast' };

describe('describeRejection', () => {
  it('Tests that the Error message is carried when the native call rejects with an Error', () => {
    expect(describeRejection(new Error('network_status: gone'))).toEqual({
      reason: 'nativeRejection',
      message: 'network_status: gone',
    });
  });

  it('Tests that the rejection is stringified when it is not an Error', () => {
    expect(describeRejection('bridge gone')).toEqual({
      reason: 'nativeRejection',
      message: 'bridge gone',
    });
    expect(describeRejection(undefined)).toEqual({
      reason: 'nativeRejection',
      message: 'unknown',
    });
  });
});

describe('transformNetworkStatus', () => {
  it('Tests that a wallet reads as starting when the native answer is null', () => {
    expect(transformNetworkStatus('null')).toEqual(STARTING_REPORT);
  });

  it.each([
    ['starting', RPCMixnetIndicatorEnum.bootstrapping, false],
    ['ready', RPCMixnetIndicatorEnum.ready, false],
    ['stalled', RPCMixnetIndicatorEnum.bootstrapping, true],
    ['stopped', RPCMixnetIndicatorEnum.died, false],
  ])(
    'Tests that the Nym state %s maps to its indicator when the wallet reports it',
    (state, indicator, reconnecting) => {
      expect(transformNetworkStatus(networkStatusPayload(state))).toEqual({
        kind: 'status',
        indicator,
        detail: null,
        reconnecting,
        indexer: FAST,
      });
    },
  );

  it('Tests that a reconnect carries its attempt and cause when Nym lost its connection', () => {
    expect(
      transformNetworkStatus(
        networkStatusPayload('reconnecting', {
          attempt: 3,
          cause: 'gateway closed',
        }),
      ),
    ).toEqual({
      kind: 'status',
      indicator: RPCMixnetIndicatorEnum.bootstrapping,
      detail: 'attempt 3: gateway closed',
      reconnecting: true,
      indexer: FAST,
    });
  });

  it('Tests that the client reads as starting when the status carries no Nym part', () => {
    expect(
      transformNetworkStatus(
        JSON.stringify({
          indexer: {
            status: 'connecting',
            label: 'Connecting',
            severity: 'warn',
          },
          nym: null,
        }),
      ),
    ).toMatchObject({
      indicator: RPCMixnetIndicatorEnum.bootstrapping,
      indexer: {
        kind: 'linked',
        link: 'connecting',
        label: 'Connecting',
      },
    });
  });

  it('Tests that error prose lands in the failure arm when it reaches the data channel', () => {
    const prose = 'Error: [Native] network status: something';
    expect(transformNetworkStatus(prose)).toEqual({
      kind: 'failure',
      failure: { reason: 'malformedPayload', payload: prose },
    });
    expect(transformNetworkStatus('').kind).toBe('failure');
  });

  it('Tests that an unknown Nym state lands in the failure arm when the wallet names one', () => {
    expect(transformNetworkStatus(networkStatusPayload('hibernating'))).toEqual(
      {
        kind: 'failure',
        failure: { reason: 'unrecognizedIndicator', claimed: 'hibernating' },
      },
    );
  });
});
