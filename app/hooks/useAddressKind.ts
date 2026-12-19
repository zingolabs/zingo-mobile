import { useEffect, useState } from 'react';

import Utils, { AddressKind } from '@app/utils/Utils';

/** The catalog key naming each address kind. */
export const ADDRESS_KIND_KEY: Record<AddressKind, string> = {
  unified: 'addressbook.kind-unified',
  transparent: 'addressbook.kind-transparent',
  pqTransparent: 'addressbook.kind-pq',
  tex: 'addressbook.kind-tex',
  sapling: 'addressbook.kind-sapling',
};

/** Whether a payment to this kind of address is public on chain. */
export const isPublicKind = (kind: AddressKind | 'unknown'): boolean =>
  kind === 'transparent' || kind === 'pqTransparent' || kind === 'tex';

/** The kind of the address as the wallet parses it, `unknown` until it answers. */
export function useAddressKind(address: string): AddressKind | 'unknown' {
  const [kind, setKind] = useState<AddressKind | 'unknown'>('unknown');
  useEffect(() => {
    let cancelled = false;
    setKind('unknown');
    if (address) {
      Utils.addressKind(address).then(parsed => {
        if (!cancelled) {
          setKind(parsed);
        }
      });
    }
    return () => {
      cancelled = true;
    };
  }, [address]);
  return kind;
}
