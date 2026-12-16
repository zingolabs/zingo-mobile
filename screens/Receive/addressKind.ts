import {
  AddressKindEnum,
  TransparentAddressClass,
  UnifiedAddressClass,
} from '@app/AppState';

/** The catalog key naming one of the wallet's own addresses by its pools. */
export function addressKindKey(
  address: UnifiedAddressClass | TransparentAddressClass,
): string {
  if (address.addressKind === AddressKindEnum.t) {
    return 'receive.kind-transparent';
  }
  if (address.has_orchard && address.has_sapling) {
    return 'receive.shielded-ironwood-sapling';
  }
  return address.has_orchard
    ? 'receive.shielded-ironwood'
    : 'receive.shielded-sapling';
}

/** Whether the address has a Sapling receiver alone, which takes no payment from NU8 on. */
export function isSaplingOnly(
  address: UnifiedAddressClass | TransparentAddressClass,
): boolean {
  return (
    address.addressKind !== AddressKindEnum.t &&
    address.has_sapling &&
    !address.has_orchard
  );
}
