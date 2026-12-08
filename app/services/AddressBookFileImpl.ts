import { isWalletAddress } from '@app/walletBackend';
import { readAppFile, writeAppFile } from '@app/services/appFiles';
import Utils from '@app/utils';
import { canonicalChainAddress } from '@app/swap';
import { isSameZnsAlias } from '@app/uris/znsName';

import {
  AddressBookFileClass,
  ChainNameEnum,
  GlobalConst,
} from '@app/AppState';

export default class AddressBookFileImpl {
  static async updateColorAndOwnItem(
    label: string,
    address: string,
    color: string,
    own: boolean,
    znsAlias?: string,
  ): Promise<AddressBookFileClass[]> {
    const addressBook = await this.readAddressBook();
    const existing = addressBook.find(
      item => item.label === label && item.address === address,
    );
    if (!existing) {
      // no exists, do nothing
      return addressBook;
    }
    // Spread the existing entry so the multi-chain fields (chain, swapChain)
    // survive a color/own-only refresh.
    const newItem: AddressBookFileClass = {
      ...existing,
      label,
      address,
      color,
      own,
      ...(znsAlias ? { znsAlias } : {}),
    };
    const newAddressBook: AddressBookFileClass[] = [
      ...addressBook.filter(
        item => item.label !== label && item.address !== address,
      ),
      newItem,
    ];
    return await this.writeAddressBook(newAddressBook);
  }

  // Write only one item
  static async writeAddressBookItem(
    label: string,
    typedAddress: string,
    color: string,
    own: boolean,
    // Default to a mainnet Zcash contact — the common case and what the
    // existing Zcash-only callers expect. Chain-aware callers (the swap flow /
    // the AbDetail chain selector) pass explicit values.
    chain: ChainNameEnum = ChainNameEnum.mainChainName,
    swapChain: string = GlobalConst.zecSwapChain,
    znsAlias?: string,
  ): Promise<AddressBookFileClass[]> {
    const address = canonicalChainAddress(swapChain, typedAddress);
    const addressBook = await this.readAddressBook();
    if (
      addressBook.filter(
        item => item.label === label && item.address === address,
      ).length > 0
    ) {
      // already exists the combination of label & address -> update fields
      // (updateColorAndOwnItem preserves chain/swapChain via spread).
      return await this.updateColorAndOwnItem(
        label,
        address,
        color,
        own,
        znsAlias,
      );
    }

    let newAddressBook: AddressBookFileClass[];
    const newItem: AddressBookFileClass = {
      label,
      address,
      color,
      own,
      chain,
      swapChain,
      ...(znsAlias ? { znsAlias } : {}),
    };

    if (addressBook.filter(item => item.label === label).length > 0) {
      // already exists the label -> update the address
      newAddressBook = [
        ...addressBook.filter(item => item.label !== label),
        newItem,
      ];
    } else if (
      addressBook.filter(item => item.address === address).length > 0
    ) {
      // already exists the address -> update the label
      newAddressBook = [
        ...addressBook.filter(item => item.address !== address),
        newItem,
      ];
    } else {
      // this is new item -> add it
      newAddressBook = [...addressBook, newItem];
    }
    return await this.writeAddressBook(newAddressBook);
  }

  // remove one item
  /** Removes every entry of the given addresses, whatever its label. */
  static async removeAddresses(
    addresses: string[],
  ): Promise<AddressBookFileClass[]> {
    const book = await this.readAddressBook();
    const kept = book.filter(item => !addresses.includes(item.address));
    return kept.length === book.length
      ? book
      : await this.writeAddressBook(kept);
  }

  static async removeAddressBookItem(
    label: string,
    address: string,
  ): Promise<AddressBookFileClass[]> {
    const addressBook = await this.readAddressBook();
    // the rest of the items
    let newAddressBook: AddressBookFileClass[] = addressBook.filter(
      item => !(item.label === label && item.address === address),
    );
    return await this.writeAddressBook(newAddressBook);
  }

  /**
   * Saves a contact on its chain, replacing the one it edits, and returns the
   * book in name order. Only a Zcash address can be one of the wallet's own.
   */
  static async saveContact(
    previous: AddressBookFileClass | undefined,
    label: string,
    address: string,
    chain: ChainNameEnum,
    swapChain: string = GlobalConst.zecSwapChain,
    znsAlias?: string,
  ): Promise<AddressBookFileClass[]> {
    if (previous) {
      await this.removeAddressBookItem(previous.label, previous.address);
    }
    const zcash = swapChain === GlobalConst.zecSwapChain;
    const own = zcash && (await isWalletAddress(address));
    const book = await this.writeAddressBookItem(
      label,
      address,
      previous ? previous.color : Utils.generateColorList(1)[0],
      own,
      zcash ? chain : ChainNameEnum.mainChainName,
      swapChain,
      zcash ? znsAlias : undefined,
    );
    const sorted = [...book].sort((a, b) => a.label.localeCompare(b.label));
    return await this.writeAddressBook(sorted);
  }

  /**
   * Moves every Zcash contact on `chain` saved from `alias` to `address`, the
   * address the name points to now and the payment went to.
   */
  static async followZnsAlias(
    chain: ChainNameEnum,
    alias: string,
    address: string,
  ): Promise<AddressBookFileClass[]> {
    const book = await this.readAddressBook();
    const follows = (entry: AddressBookFileClass) =>
      entry.chain === chain &&
      entry.swapChain === GlobalConst.zecSwapChain &&
      !!entry.znsAlias &&
      isSameZnsAlias(entry.znsAlias, alias) &&
      entry.address !== address;
    if (!book.some(follows)) {
      return book;
    }
    return await this.writeAddressBook(
      book.map(entry => (follows(entry) ? { ...entry, address } : entry)),
    );
  }

  /** Saves another chain's address from a swap, and returns the book in name order. */
  static async saveChainContact(
    label: string,
    address: string,
    swapChain: string,
  ): Promise<AddressBookFileClass[]> {
    const book = await this.writeAddressBookItem(
      label,
      address,
      Utils.generateColorList(1)[0],
      false,
      ChainNameEnum.mainChainName,
      swapChain,
    );
    const sorted = [...book].sort((a, b) => a.label.localeCompare(b.label));
    return await this.writeAddressBook(sorted);
  }

  /**
   * Marks as own the entries that hold an address of the open wallet, and keeps
   * the marks of the other wallets that share the book.
   */
  static async markWalletAddresses(): Promise<AddressBookFileClass[]> {
    const book = await this.readAddressBook();
    const marked = await Promise.all(
      book.map(async entry =>
        !entry.own && !!entry.address && (await isWalletAddress(entry.address))
          ? { ...entry, own: true }
          : entry,
      ),
    );
    return marked.some((entry, i) => entry !== book[i])
      ? await this.writeAddressBook(marked)
      : book;
  }

  // Read the entire address book
  static async readAddressBook(): Promise<AddressBookFileClass[]> {
    try {
      const file = await readAppFile('addressbook.json');
      if (file.kind === 'missing') {
        console.log('address book read file: The file does not exists');
        return [] as AddressBookFileClass[];
      }
      const addressBook: AddressBookFileClass[] = JSON.parse(file.text);
      return addressBook;
    } catch {
      // The File doesn't exist, so return nothing
      return [] as AddressBookFileClass[];
    }
  }

  // Write the entire address book
  static async writeAddressBook(
    newAddressBook: AddressBookFileClass[],
  ): Promise<AddressBookFileClass[]> {
    try {
      await writeAppFile('addressbook.json', JSON.stringify(newAddressBook));
      return newAddressBook;
    } catch {
      return [] as AddressBookFileClass[];
    }
  }
}
