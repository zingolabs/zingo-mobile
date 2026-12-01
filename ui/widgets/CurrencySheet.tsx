import React, { forwardRef, useEffect, useRef, useState } from 'react';
import { BottomSheetModal } from '@gorhom/bottom-sheet';
import { getCurrencies } from 'react-native-localize';
import { TranslateType } from '@app/AppState';
import {
  FiatCode,
  fiatLabel,
  fiatsFor,
  isFiatCode,
} from '@app/price/fiatCurrencies';
import SelectBottomSheet from '@ui/widgets/SelectBottomSheet';

type CurrencySheetProps = {
  translate: (key: string) => TranslateType;
  value: FiatCode;
  onChange: (currency: FiatCode) => void;
  testID?: string;
};

/** The searchable currency picker, with the device region's currencies first and tagged. */
const CurrencySheet = forwardRef<BottomSheetModal, CurrencySheetProps>(
  ({ translate, value, onChange, testID }, ref) => {
    const fiats = fiatsFor(getCurrencies());
    const label = (code: FiatCode) =>
      fiatLabel(code, translate(`fiat.${code}`) as string);
    return (
      <SelectBottomSheet
        ref={ref}
        testID={testID}
        title={translate('settings.select-currency-placeholder') as string}
        items={[
          ...fiats.recommended.map(code => ({
            label: label(code),
            value: code,
            tag: translate('settings.currency-recommended') as string,
          })),
          ...fiats.rest.map(code => ({ label: label(code), value: code })),
        ]}
        value={value}
        onChange={v => isFiatCode(v) && onChange(v)}
        searchable
        searchPlaceholder={
          translate('settings.search-currency-placeholder') as string
        }
      />
    );
  },
);

/** A sheet mounted on its first opening, so a screen that never opens it never renders its list. */
export const useLazySheet = () => {
  const ref = useRef<BottomSheetModal>(null);
  const [mounted, setMounted] = useState(false);
  useEffect(() => {
    if (mounted) ref.current?.present();
  }, [mounted]);
  return {
    ref,
    mounted,
    open: () => (mounted ? ref.current?.present() : setMounted(true)),
  };
};

export default CurrencySheet;
