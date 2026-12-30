import {
  AddressKindEnum,
  GlobalConst,
  UnifiedAddressClass,
} from '@app/AppState';
import RPCModule from '@app/RPCModule';
import { callFfi } from '@app/walletBackend/ffi';
import { RPCUnifiedAddressType } from '@app/walletBackend/types/RPCUnifiedAddressType';
import {
  WalletEntry,
  loadWallet,
  updateWalletMeta,
  walletsOnDevice,
} from '@app/walletBackend/utils/walletStore';
import { SwapStore } from '@app/swap/SwapStore';
import { DEFAULT_PERFORMANCE_LEVEL } from '@app/walletBackend/enums/RPCPerformanceLevelEnum';
import SettingsFileImpl from './SettingsFileImpl';
import { pickSavedAddress } from './savedAddress';

/** Opens the wallet with no server, on its own network. */
const openOffline = async (wallet: WalletEntry) => {
  const { server } = await SettingsFileImpl.serverOf(wallet.meta);
  return loadWallet(
    wallet.id,
    '',
    server.chainName,
    DEFAULT_PERFORMANCE_LEVEL,
    GlobalConst.minConfirmations.toString(),
  );
};

/** zingolib's unified addresses, none when the answer is not their JSON. */
function parseUnified(json: string): RPCUnifiedAddressType[] {
  try {
    const parsed: unknown = JSON.parse(json);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

/** The open wallet's unified addresses, none when they cannot be read. */
async function unifiedAddresses(): Promise<UnifiedAddressClass[]> {
  const read = await callFfi(RPCModule.getUnifiedAddressesInfo());
  if (!read.ok || !read.value) {
    return [];
  }
  const parsed = parseUnified(read.value);
  return parsed.map(
    u =>
      new UnifiedAddressClass(
        u.address_index,
        u.encoded_address,
        AddressKindEnum.u,
        u.has_orchard,
        u.has_sapling,
        u.has_transparent,
      ),
  );
}

/**
 * Before the app opens its wallet, each other wallet with no saved address
 * opens offline for its address, then the active one opens again to stay the
 * active one. A wallet that will not open is left for the next launch.
 */
export async function readSavedAddresses(): Promise<void> {
  const listed = await walletsOnDevice();
  if (!listed.ok || listed.value.active.kind === 'none') {
    return;
  }
  const activeId = listed.value.active.id;
  const active = listed.value.wallets.find(w => w.id === activeId);
  const missing = listed.value.wallets.filter(
    w => w.id !== activeId && w.hasFile && !w.meta.savedAddress,
  );
  if (!active || missing.length === 0) {
    return;
  }
  for (const wallet of missing) {
    const opened = await openOffline(wallet);
    if (!opened.ok) {
      continue;
    }
    const pick = pickSavedAddress(
      await unifiedAddresses(),
      new Set(await SwapStore.madeAddressesFor(wallet.id)),
    );
    if (pick.kind === 'address') {
      await updateWalletMeta(wallet.id, { savedAddress: pick.address });
    }
  }
  await openOffline(active);
}
