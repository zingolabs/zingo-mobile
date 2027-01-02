/**
 * Handles the two-phase send flow: propose → confirm.
 *
 * sendTransaction clears the sync timer and runs propose and confirm with the
 * sync engine stopped (withSyncStopped), then restarts the timer via
 * SyncCoordinator.configure; the next tick launches the engine again. Swap
 * deposits run the same way. The inSend flag is exposed so the UI can gate
 * actions that must not run during a send.
 */
import { SendJsonToTypeType } from '@app/AppState';
import RPCModule from '@app/RPCModule';
import { RPCSendProposeType } from '@app/walletBackend/types/RPCSendProposeType';
import { RPCSendType } from '@app/walletBackend/types/RPCSendType';
import { WalletBackendConfig } from '@app/walletBackend/config/WalletBackendConfig';
import { depositSpendsSourceAddress } from '@app/swap/depositRouting';
import {
  depositAfterDeshieldError,
  holdDeshield,
} from '@app/swap/depositAfterDeshield';
import { FfiError, FfiFailure, toFfiError } from '@app/walletBackend/ffi';
import { SendAllAmountChanged } from '@app/walletBackend/transforms/sendFailureTransform';
import { SyncCoordinator } from './SyncCoordinator';
import { withSyncStopped } from '@app/walletBackend/utils/syncBracket';
import { Buffer } from 'buffer';

// What a swap deposit needs: where, how much, and the memo or source address
// rule that decides its shape.
export type SwapDepositArgs = {
  depositAddress: string;
  amountAtomic: number;
  memoBytes?: Uint8Array;
  viaSourceAddress?: boolean;
  shieldedMemoAddress?: string;
};

export class TransactionService {
  config: WalletBackendConfig;
  syncCoordinator: SyncCoordinator;
  inSend: boolean = false;

  constructor(config: WalletBackendConfig, syncCoordinator: SyncCoordinator) {
    this.config = config;
    this.syncCoordinator = syncCoordinator;
  }

  setInSend(value: boolean): void {
    this.inSend = value;
  }

  getInSend(): boolean {
    return this.inSend;
  }

  /** Proposes a MAX amount through `sendAllProcess`, which an ordinary send can refuse. A send-all leaves behind the notes that do not fit one transaction. */
  async sendTransaction(
    sendJson: Array<SendJsonToTypeType>,
    sendAll: boolean = false,
  ): Promise<string> {
    const sendTxPromise = new Promise<string>(async (resolve, reject) => {
      await this.syncCoordinator.clearTimers();
      this.setInSend(true);
      this.config.keepAwake(true);

      let sendError: string = '';
      /** The typed rejection of the native send, when the native call rejected. */
      let sendFailure: FfiError | undefined;
      let sendTxids: string = '';
      /** A proposal is stored and `confirm`, which always consumes it, has not run. */
      let stored = false;
      let amountChanged = false;
      try {
        await withSyncStopped(async () => {
          // sendProcess and confirmProcess reject on failure (typed FFI
          // errors); the catch owns that path. Only an empty resolution — a
          // programming error — is classified here.
          const proposeStr: string = sendAll
            ? await RPCModule.sendAllProcess(
                sendJson[0].address,
                sendJson[0].memo ?? '',
              )
            : await RPCModule.sendProcess(JSON.stringify(sendJson));
          stored = true;
          if (!proposeStr) {
            console.log('Internal Error propose');
            sendError = 'Error: Internal RPC Error: propose';
          }
          if (!sendError) {
            const proposeJSON: RPCSendProposeType =
              await JSON.parse(proposeStr);
            if (proposeJSON.error) {
              console.log(`Error propose ${proposeJSON.error}`);
              sendError = proposeJSON.error;
            }
            amountChanged =
              sendAll &&
              !sendError &&
              proposeJSON.amount !== sendJson[0].amount;
            if (!sendError && !amountChanged) {
              stored = false;
              const sendStr: string = await RPCModule.confirmProcess();
              if (!sendStr) {
                console.log('Internal Error confirm');
                sendError = 'Error: Internal RPC Error: confirm';
              }
              if (!sendError) {
                const sendJSON: RPCSendType = await JSON.parse(sendStr);
                if (sendJSON.error) {
                  console.log(`Error confirm ${sendJSON.error}`);
                  sendError = sendJSON.error;
                } else if (sendJSON.txids && sendJSON.txids.length > 0) {
                  sendTxids = sendJSON.txids.join(', ');
                }
              }
            }
          }
        });
      } catch (error) {
        console.log(`Critical Error send ${error}`);
        sendFailure = toFfiError(error);
      }
      // Left stored, the proposal would hold continuous sync paused (#3104).
      if (stored) {
        await RPCModule.declineProcess().catch(error =>
          console.log(`Error decline ${error}`),
        );
      }

      await this.syncCoordinator.configure();
      this.setInSend(false);

      if (sendTxids) {
        resolve(sendTxids);
        return;
      }
      if (sendFailure) {
        reject(new FfiFailure(sendFailure));
        return;
      }
      if (amountChanged) {
        reject(new SendAllAmountChanged());
        return;
      }
      if (sendError) {
        reject(sendError);
        return;
      }
    });

    return sendTxPromise;
  }

  // Pays a swap deposit, answering every txid in order, the vault payment
  // last. A memo rides in an OP_RETURN, which a shielded spend cannot carry:
  // a memo-bearing deposit is a deshield to a wallet-owned transparent
  // address and that address paying the vault, through its own native entry
  // point. The same pair, carrying no memo, serves a provider that checks the
  // deposit came from the declared source address. Otherwise it is one
  // ordinary send, with Maya's shielded memo as a 0 ZEC note beside it.
  async sendSwapDeposit(args: SwapDepositArgs): Promise<string[]> {
    const carriesMemo = !!args.memoBytes && args.memoBytes.length > 0;
    if (!depositSpendsSourceAddress(args)) {
      const sendJson: Array<SendJsonToTypeType> = [
        { address: args.depositAddress, amount: args.amountAtomic },
      ];
      if (args.shieldedMemoAddress && args.memoBytes && carriesMemo) {
        sendJson.push({
          address: args.shieldedMemoAddress,
          amount: 0,
          memo: utf8Text(args.memoBytes),
        });
      }
      const joined = await this.sendTransaction(sendJson);
      return joined
        .split(',')
        .map(s => s.trim())
        .filter(s => s.length > 0);
    }

    await this.syncCoordinator.clearTimers();
    this.setInSend(true);
    this.config.keepAwake(true);
    try {
      const answer = await withSyncStopped(() =>
        RPCModule.sendSwapDepositProcess(
          args.depositAddress,
          String(args.amountAtomic),
          args.memoBytes && carriesMemo ? bytesToHex(args.memoBytes) : '',
        ),
      ).catch(rejection => {
        throw asDepositAfterDeshield(rejection);
      });
      const parsed: RPCSendType = JSON.parse(answer);
      if (parsed.error) {
        throw new Error(parsed.error);
      }
      return parsed.txids ?? [];
    } finally {
      await this.syncCoordinator.configure();
      this.setInSend(false);
    }
  }

  // Transmits the stored OP_RETURN step of a deposit whose deshield already
  // went out, which zingolib keeps until this is called. Answers the vault
  // payment's txid alone.
  async resumeSwapDeposit(): Promise<string[]> {
    await this.syncCoordinator.clearTimers();
    this.setInSend(true);
    this.config.keepAwake(true);
    try {
      const parsed: RPCSendType = JSON.parse(
        await withSyncStopped(() => RPCModule.confirmProcess()).catch(
          rejection => {
            throw asDepositAfterDeshield(rejection);
          },
        ),
      );
      if (parsed.error) {
        throw new Error(parsed.error);
      }
      holdDeshield(undefined);
      return parsed.txids ?? [];
    } finally {
      await this.syncCoordinator.configure();
      this.setInSend(false);
    }
  }
}

/**
 * A deposit rejection as zingolib's held-deposit case when the FFI code says
 * so, remembering which deshield it holds; any other rejection as it came.
 */
function asDepositAfterDeshield(rejection: unknown): unknown {
  const error = toFfiError(rejection);
  if (error.code !== 'SendAfterDeshield') {
    return rejection;
  }
  const typed = depositAfterDeshieldError(error.message);
  holdDeshield(typed.deshieldTxId);
  return typed;
}

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('');
}

/** Hermes has TextEncoder but no TextDecoder. */
function utf8Text(bytes: Uint8Array): string {
  return Buffer.from(bytes).toString('utf8');
}
