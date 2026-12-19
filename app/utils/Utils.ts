import { getNumberFormatSettings } from 'react-native-localize';
import {
  format as dateFnsFormat,
  differenceInMinutes,
  formatDistanceStrict,
} from 'date-fns';
import type { Locale } from 'date-fns';
import {
  enUS,
  es as esLocale,
  pt as ptLocale,
  ru as ruLocale,
  tr as trLocale,
} from 'date-fns/locale';

import { ZecAmountSplitType } from './types/ZecAmountSplitType';
import { TRIM_KEEP_DEFAULT, chunks, trim } from './reveal';
import {
  ChainNameEnum,
  ErrorKeyed,
  GateFailure,
  GlobalConst,
  LanguageEnum,
  SendJsonToTypeType,
  SendPageStateClass,
  TranslateType,
  BlockExplorerEnum,
} from '@app/AppState';

import randomColor from 'randomcolor';
import { parseAddress } from '@app/walletBackend';
import { Buffer } from 'buffer';
import { RPCParseAddressType } from '@app/walletBackend/types/RPCParseAddressType';
import { RPCParseAddressStatusEnum } from '@app/walletBackend/enums/RPCParseAddressStatusEnum';
import { RPCAddressKindEnum } from '@app/walletBackend/enums/RPCAddressKindEnum';
import { RPCReceiversEnum } from '@app/walletBackend/enums/RPCReceiversEnum';
import { themeTokens } from '@app/theme';

/** How a payment from this wallet reaches an address from NU8 on. */
export type RecipientReach =
  | 'payable'
  | 'ironwoodOverSapling'
  | 'saplingPoolClosed'
  | 'transparentOnly'
  | 'expired'
  | 'unsupported';

/** The chain tip and the clock an address expiry is checked against. */
export type ExpiryCheck = { readonly height: number; readonly seconds: number };

/** Whether the address carries a ZIP 316 expiry that the tip or the clock has passed. */
export function addressExpired(
  parsed: RPCParseAddressType,
  now: ExpiryCheck,
): boolean {
  const { expiry_height, expiry_time } = parsed;
  return (
    (typeof expiry_height === 'number' &&
      now.height > 0 &&
      now.height >= expiry_height) ||
    (typeof expiry_time === 'number' && now.seconds >= expiry_time)
  );
}

/** What a payment to an address is, as the screens name it. */
export type AddressKind =
  'unified' | 'transparent' | 'pqTransparent' | 'tex' | 'sapling';

/** The kind of a parsed address: a unified address without Orchard is named by the transparent receiver it is paid on. */
export function addressKindOf(parsed: RPCParseAddressType): AddressKind {
  switch (parsed.address_kind) {
    case RPCAddressKindEnum.texAddressKind:
      return 'tex';
    case RPCAddressKindEnum.transparentAddressKind:
      return 'transparent';
    case RPCAddressKindEnum.saplingAddressKind:
      return 'sapling';
  }
  if (recipientReach(parsed) !== 'transparentOnly') {
    return 'unified';
  }
  return parsed.transparent_receiver === 'pq_p2sh'
    ? 'pqTransparent'
    : 'transparent';
}

/** The reach of a parsed address: Sapling takes no payment, a unified address with Orchard pays it, and one without Orchard pays its transparent receiver or nothing. */
export function recipientReach(parsed: RPCParseAddressType): RecipientReach {
  if (parsed.address_kind === RPCAddressKindEnum.saplingAddressKind) {
    return 'saplingPoolClosed';
  }
  if (parsed.address_kind !== RPCAddressKindEnum.unifiedAddressKind) {
    return 'payable';
  }
  const receivers = parsed.receivers_available ?? [];
  if (receivers.includes(RPCReceiversEnum.orchardRPCReceiver)) {
    return receivers.includes(RPCReceiversEnum.saplingRPCReceiver)
      ? 'ironwoodOverSapling'
      : 'payable';
  }
  if (receivers.includes(RPCReceiversEnum.transparentRPCReceiver)) {
    return 'transparentOnly';
  }
  return receivers.includes(RPCReceiversEnum.saplingRPCReceiver)
    ? 'saplingPoolClosed'
    : 'unsupported';
}

export default class Utils {
  static trimToSmall(addr?: string, numChars?: number): string {
    return addr ? trim(addr, numChars || TRIM_KEEP_DEFAULT) : '';
  }

  static splitZecAmountIntoBigSmall(zecValue?: number): ZecAmountSplitType {
    if (typeof zecValue === 'undefined') {
      return { bigPart: '--', smallPart: '' };
    }

    const { decimalSeparator } = getNumberFormatSettings();

    const intPart = parseInt(
      Utils.parseNumberFloatToStringLocale(zecValue, 8),
      10,
    );
    let bigPart = Utils.parseNumberFloatToStringLocale(zecValue, 8);
    let smallPart = '';
    let decimalPart = '';

    if (bigPart.indexOf(`${decimalSeparator}`) >= 0) {
      decimalPart = bigPart.slice(bigPart.indexOf(`${decimalSeparator}`) + 1);
      if (decimalPart.length > 4) {
        smallPart = decimalPart.slice(4);
        decimalPart = decimalPart.slice(
          0,
          decimalPart.length - smallPart.length,
        );

        // Pad the small part with trailing 0s
        while (smallPart.length < 4) {
          smallPart += '0';
        }
      } else {
        while (decimalPart.length < 4) {
          decimalPart += '0';
        }
        smallPart = '0000';
      }
    } else {
      decimalPart = '0000';
      smallPart = '0000';
    }

    // Trim trailing zeros from decimalPart only when smallPart has no significant digits.
    // When smallPart is non-zero we preserve all four positions for visual alignment.
    if (smallPart === '0000') {
      decimalPart = decimalPart.replace(/0+$/, '') || '0';
    }

    // Drop the "0." suffix entirely when the value is exactly zero — show plain "0".
    if (intPart === 0 && smallPart === '0000' && decimalPart === '0') {
      return { bigPart: '0', smallPart };
    }

    return { bigPart: intPart + decimalSeparator + decimalPart, smallPart };
  }

  static splitStringIntoChunks(s: string, numChunks: number): string[] {
    return chunks(s, numChunks);
  }

  // NYM
  static utf16Split(s: string, chunksize: number): string[] {
    const ans = [];

    let current = '';
    let currentLen = 0;
    const a = [...s];
    for (let i = 0; i < a.length; i++) {
      // Each UTF-16 char will take up to 4 bytes when encoded
      const utf8len = a[i].length > 1 ? 4 : 1;

      // Test if adding it will exceed the size
      if (currentLen + utf8len > chunksize) {
        ans.push(current);
        current = '';
        currentLen = 0;
      }

      current += a[i];
      currentLen += utf8len;
    }

    if (currentLen > 0) {
      ans.push(current);
    }

    return ans;
  }

  static parseStringLocaleToNumberFloat(stringValue: string): number {
    const { decimalSeparator } = getNumberFormatSettings();

    return Number(
      stringValue.replace(new RegExp(`\\${decimalSeparator}`), '.'),
    );
  }

  static parseNumberFloatToStringLocale(
    numberValue: number,
    toFixed: number,
  ): string {
    const { decimalSeparator } = getNumberFormatSettings();

    let stringValue = numberValue.toFixed(toFixed);

    return stringValue.replace(new RegExp('\\.'), `${decimalSeparator}`);
  }

  static getBlockExplorerTxIDURL(
    txid: string,
    chainName: ChainNameEnum,
    blockExplorer: BlockExplorerEnum,
  ): string {
    // Regtest is a local dev chain no public explorer can index — never link,
    // regardless of the selected explorer. Returning '' makes every caller
    // hide the affordance.
    if (chainName === ChainNameEnum.regtestChainName) {
      return '';
    }
    if (blockExplorer === BlockExplorerEnum.Zcashexplorer) {
      if (chainName === ChainNameEnum.testChainName) {
        return `https://testnet.zcashexplorer.app/transactions/${txid}`;
      } else {
        return `https://mainnet.zcashexplorer.app/transactions/${txid}`;
      }
    } else if (blockExplorer === BlockExplorerEnum.ZecBlock) {
      if (chainName === ChainNameEnum.testChainName) {
        return `https://testnet.zecblock.com/tx/${txid}`;
      } else {
        return `https://zecblock.com/tx/${txid}`;
      }
    } else if (blockExplorer === BlockExplorerEnum.Zexplorer) {
      if (chainName === ChainNameEnum.testChainName) {
        return `https://zexplorer.app/testnet/tx/${txid}`;
      } else {
        return `https://zexplorer.app/mainnet/tx/${txid}`;
      }
    } else if (blockExplorer === BlockExplorerEnum.ZecBlockPrivate) {
      // The txid rides in the fragment, which the browser never sends: the
      // lookup stays in the page. It indexes Mainnet only; Testnet takes
      // ZecBlock's regular explorer.
      return chainName === ChainNameEnum.testChainName
        ? `https://testnet.zecblock.com/tx/${txid}`
        : `https://private.zecblock.com/#tx=${txid}`;
    } else if (blockExplorer === BlockExplorerEnum.ShieldedScan) {
      if (chainName === ChainNameEnum.testChainName) {
        return `https://testnet.shieldedscan.xyz/tx/${txid}`;
      } else {
        return `https://shieldedscan.xyz/tx/${txid}`;
      }
    } else {
      // BlockExplorerEnum.None (or any unknown value) → no explorer link.
      return '';
    }
  }

  static generateColorList(numColors: number): string[] {
    const colorList: string[] = [];

    for (let i = 0; i < numColors; i++) {
      const color = randomColor({
        luminosity: 'bright', // Define la luminosidad de los colores generados
        format: 'hex', // Formato de color en hexadecimal
      });

      colorList.push(color);
    }

    return colorList;
  }

  // Deterministic bright colour keyed by an arbitrary string (e.g. a token
  // ticker). Same seed always yields the same colour, so a per-asset avatar
  // keeps a stable identity across re-renders instead of flickering a new
  // random colour each time. Mirrors `generateColorList`'s options; only the
  // `seed` makes it reproducible.
  static generateColorFromSeed(seed: string): string {
    return randomColor({
      seed,
      luminosity: 'bright',
      format: 'hex',
    });
  }

  static getLabelColor(bgColor: string): string {
    // Remove the '#' if present.
    if (bgColor.startsWith('#')) {
      bgColor = bgColor.slice(1);
    }

    // Convert the hexadecimal color to its red, green, and blue components.
    const r: number = parseInt(bgColor.substring(0, 2), 16);
    const g: number = parseInt(bgColor.substring(2, 4), 16);
    const b: number = parseInt(bgColor.substring(4, 6), 16);

    // Calculate the brightness using the standard luminance formula.
    const brightness: number = (r * 299 + g * 587 + b * 114) / 1000;

    // If the brightness is greater than 128, return dark text (black); otherwise, return light text (white).
    return brightness > 128 ? themeTokens.fgOnAccent : themeTokens.fgDefault;
  }

  static async getSendManyJSON(
    sendPageState: SendPageStateClass,
    uAddress: string,
  ): Promise<SendJsonToTypeType[]> {
    const to = sendPageState.toaddr;

    const memo = Utils.buildMemo(to.memo, to.includeUAMemo, uAddress);
    const amount = parseInt(
      (Utils.parseStringLocaleToNumberFloat(to.amount) * 10 ** 8).toFixed(0),
      10,
    );

    let jsonFlat: SendJsonToTypeType[];
    if (memo === '') {
      jsonFlat = [{ address: to.to, amount } as SendJsonToTypeType];
    } else if (
      Buffer.byteLength(memo, GlobalConst.utf8 as BufferEncoding) <=
      GlobalConst.memoMaxLength
    ) {
      jsonFlat = [{ address: to.to, amount, memo } as SendJsonToTypeType];
    } else {
      // If the memo is more than 511 bytes, then we split it into multiple transactions.
      // Each memo will be `(xx/yy)memo part`. The prefix "(xx/yy)" is 7 bytes long, so
      // we'll split the memo into 511-7 = 505 bytes length
      // this make sense if we make long memos... in the future.
      const splits = Utils.utf16Split(memo, GlobalConst.memoMaxLength - 7);
      jsonFlat = [
        {
          address: to.to,
          amount,
          memo: `(1/${splits.length})${splits[0]}`,
        } as SendJsonToTypeType,
      ];
      for (let i = 1; i < splits.length; i++) {
        jsonFlat.push({
          address: to.to,
          amount: 0,
          memo: `(${i + 1}/${splits.length})${splits[i]}`,
        } as SendJsonToTypeType);
      }
    }

    return jsonFlat;
  }

  /** Parses the address, checks it is on the server's chain, and says how a payment reaches it, its expiry checked when `now` is given. */
  static async isValidAddress(
    address: string,
    serverChainName: string,
    now?: ExpiryCheck,
  ): Promise<{
    isValid: boolean;
    shieldedOnlyUA: string;
    reach: RecipientReach;
  }> {
    const result = await parseAddress(address);
    let isValid: boolean = false;
    let isFullUA: boolean = false;
    let shieldedOnlyUA: string = '';

    if (!result.ok || !result.value) {
      return { isValid, shieldedOnlyUA, reach: 'payable' };
    }
    let resultJSON = {} as RPCParseAddressType;
    try {
      resultJSON = await JSON.parse(result.value);
    } catch {
      return { isValid, shieldedOnlyUA, reach: 'payable' };
    }

    isValid =
      resultJSON.status === RPCParseAddressStatusEnum.successAddressParse &&
      resultJSON.chain_name === serverChainName;
    if (isValid) {
      isFullUA =
        resultJSON.address_kind === RPCAddressKindEnum.unifiedAddressKind &&
        !!resultJSON.receivers_available &&
        resultJSON.receivers_available.includes(
          RPCReceiversEnum.orchardRPCReceiver,
        ) &&
        resultJSON.receivers_available.includes(
          RPCReceiversEnum.saplingRPCReceiver,
        ) &&
        resultJSON.receivers_available.includes(
          RPCReceiversEnum.transparentRPCReceiver,
        );
      if (isFullUA) {
        // the only use case for this is: if the UA is full (3 receivers)
        shieldedOnlyUA = resultJSON.shielded_only_ua
          ? resultJSON.shielded_only_ua
          : '';
      }
    }

    const reach =
      now && addressExpired(resultJSON, now)
        ? 'expired'
        : recipientReach(resultJSON);
    return { isValid, shieldedOnlyUA, reach };
  }

  /** The kind of a parsed address, or `unknown` when the wallet cannot parse it. */
  static async addressKind(address: string): Promise<AddressKind | 'unknown'> {
    try {
      const result = await parseAddress(address);
      if (!result.ok || !result.value) {
        return 'unknown';
      }
      const parsed: RPCParseAddressType = JSON.parse(result.value);
      return parsed.status === RPCParseAddressStatusEnum.successAddressParse
        ? addressKindOf(parsed)
        : 'unknown';
    } catch {
      return 'unknown';
    }
  }

  /** Whether the address is paid on an Orchard receiver, the only one a memo reaches. */
  static async takesMemo(
    address: string,
    serverChainName: string,
  ): Promise<boolean> {
    const result = await parseAddress(address);
    if (!result.ok || !result.value) {
      return false;
    }
    let resultJSON = {} as RPCParseAddressType;
    try {
      resultJSON = await JSON.parse(result.value);
    } catch {
      return false;
    }

    return (
      resultJSON.status === RPCParseAddressStatusEnum.successAddressParse &&
      resultJSON.address_kind === RPCAddressKindEnum.unifiedAddressKind &&
      !!resultJSON.receivers_available?.includes(
        RPCReceiversEnum.orchardRPCReceiver,
      ) &&
      resultJSON.chain_name === serverChainName
    );
  }

  static splitMemo = (
    memos: string[] | undefined,
  ): { memo: string; memoUA: string } => {
    const memoTotal = memos && memos.length > 0 ? memos.join('\n') : '';
    if (memoTotal.includes(GlobalConst.replyTo)) {
      let memoArray = memoTotal.split(GlobalConst.replyTo);
      const memoUA = memoArray.pop();
      const memo = memoArray.join('');
      return { memo, memoUA: memoUA ? memoUA : '' };
    }
    return { memo: memoTotal, memoUA: '' };
  };

  static buildMemo = (
    memo: string | undefined,
    includeUAMemo: boolean,
    uAddress: string,
  ): string => {
    return `${memo || ''}${includeUAMemo ? GlobalConst.replyTo + uAddress : ''}`;
  };

  static countMemoBytes = (
    memo: string | undefined,
    includeUAMemo: boolean,
    uAddress: string,
  ): number => {
    const memoTotal = Utils.buildMemo(memo, includeUAMemo, uAddress);
    const len = Buffer.byteLength(
      memoTotal,
      GlobalConst.utf8 as BufferEncoding,
    );
    return len;
  };

  private static getDateFnsLocale(language: LanguageEnum) {
    const locales = {
      [LanguageEnum.es]: esLocale,
      [LanguageEnum.pt]: ptLocale,
      [LanguageEnum.ru]: ruLocale,
      [LanguageEnum.tr]: trLocale,
    } as Partial<Record<LanguageEnum, Locale>>;
    return locales[language] ?? enUS;
  }

  static formatDate(
    timestamp: number,
    pattern: string,
    language: LanguageEnum,
  ): string {
    return dateFnsFormat(new Date(timestamp), pattern, {
      locale: Utils.getDateFnsLocale(language),
    });
  }

  static diffInMinutes(from: Date, to: Date): number {
    return differenceInMinutes(from, to);
  }

  // Localized rough duration ("2 hours", "45 minutes") for a span in ms.
  static formatDurationMs(ms: number, language: LanguageEnum): string {
    return formatDistanceStrict(0, ms, {
      locale: Utils.getDateFnsLocale(language),
    });
  }

  /**
   * zingolib surfaces chain-mismatch errors with the raw `ChainNameEnum`
   * values ("main" / "test" / "regtest") embedded in the message (e.g.
   * "Wallet chain name main doesn't match expected test"). This helper
   * rewrites any standalone occurrence of those tokens with the matching
   * `settings.value-chainname-*` translation (Mainnet / Testnet / Regtest)
   * so error alerts and snackbars read naturally to the user.
   *
   * The match is word-bounded, so the substitution is safe for messages
   * that don't contain a chain reference at all.
   */
  static humanizeChainTokens(
    text: string,
    translate: (key: string) => TranslateType,
  ): string {
    return text.replace(
      /\b(main|test|regtest)\b/g,
      token => translate(`settings.value-chainname-${token}`) as string,
    );
  }

  /**
   * Renders an ErrorKeyed failure for display: the translated catalog
   * entry, followed by the offending fragment when the error carries one.
   * This is the display-edge counterpart of the ErrorKey convention
   * (zingo-adrs zingo-mobile/0009).
   */
  static renderErrorKeyed(
    failure: ErrorKeyed<string>,
    translate: (key: string) => TranslateType,
  ): string {
    const text = translate(failure.errorKey) as string;
    return failure.param ? `${text} "${failure.param}"` : text;
  }

  /** Renders a gate failure for user copy, translating its catalog key and keeping the raw diagnostic out. */
  static renderGateFailure(
    failure: GateFailure,
    translate: (key: string) => TranslateType,
  ): string {
    return translate(failure.errorKey) as string;
  }
}
