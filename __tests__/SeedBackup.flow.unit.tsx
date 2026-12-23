import 'react-native';
import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import {
  ContextAppLoadedProvider,
  defaultAppContextLoaded,
} from '@app/context';
import { Route } from '@app/AppState';
import { SeedBackupEntry } from '@app/types';
import Clipboard from '@react-native-clipboard/clipboard';

import SeedBackup from '@screens/SeedBackup';
import { pickPositions } from '@screens/SeedBackup/components/ConfirmStep';
import mockNavigation from '../__mocks__/dataMocks/mockNavigation';

const WORDS = Array.from({ length: 24 }, (_, i) =>
  'abcdefghijklmnopqrstuvwx'[i].repeat(3 + (i % 6)),
);

let mockKeyboardVisible = false;
jest.mock('react-native-keyboard-controller', () => ({
  ...jest.requireActual('../__mocks__/react-native-keyboard-controller'),
  useKeyboardState: (select: (state: { isVisible: boolean }) => boolean) =>
    select({ isVisible: mockKeyboardVisible }),
}));

jest.mock('@app/services/recoveryWalletInfo', () => ({
  getRecoveryWalletInfo: jest.fn(async () => ({
    seed: Array.from({ length: 24 }, (_, i) =>
      'abcdefghijklmnopqrstuvwx'[i].repeat(3 + (i % 6)),
    ).join(' '),
    birthday: 1,
  })),
  hasRecoveryWalletInfo: jest.fn(async () => true),
}));

const CARD: SeedBackupEntry = {
  kind: 'card',
  from: { x: 20, y: 200, width: 360, height: 80 },
};

const flow = (
  setSeedBackedUp = jest.fn(async () => {}),
  entry: SeedBackupEntry = CARD,
) => (
  <ContextAppLoadedProvider
    value={{
      ...defaultAppContextLoaded,
      translate: (k: string) => (k === 'seedbackup.word-n' ? '#{n}' : k),
      biometrics: false,
      setSeedBackedUp,
    }}
  >
    <SeedBackup
      navigation={mockNavigation}
      route={{
        key: 'k',
        name: Route.SeedBackup,
        params: { entry },
      }}
    />
  </ContextAppLoadedProvider>
);

const renderFlow = (
  setSeedBackedUp = jest.fn(async () => {}),
  entry: SeedBackupEntry = CARD,
) => render(flow(setSeedBackedUp, entry));

const typeShown = (word: (n: number) => string) => {
  const label = screen.getByTestId('seedbackup.word').props
    .accessibilityLabel as string;
  const n = Number(label.replace(/\D/g, ''));
  fireEvent.changeText(screen.getByTestId('seedbackup.word'), word(n));
  fireEvent.press(screen.getByTestId('seedbackup.confirm.primary'));
};

beforeEach(() => {
  mockKeyboardVisible = false;
  jest.useFakeTimers();
});
afterEach(() => jest.useRealTimers());

test('Tests that pickPositions returns distinct ascending positions inside the phrase when asked for three of 24.', () => {
  const rolls = [0.5, 0.5, 0.01, 0.99];
  const picked = pickPositions(24, 3, () => rolls.shift() ?? 0);
  expect(picked).toEqual([1, 13, 24]);
});

test('Tests that the flow marks the seed as backed up when the three asked words are typed back.', async () => {
  const setSeedBackedUp = jest.fn(async () => {});
  renderFlow(setSeedBackedUp);
  await act(async () => {
    fireEvent.press(screen.getByTestId('seedbackup.info.primary'));
  });
  expect(screen.getByText(WORDS[0])).toBeTruthy();
  fireEvent.press(screen.getByTestId('seedbackup.check'));
  fireEvent.press(screen.getByTestId('seedbackup.words.primary'));
  for (let i = 0; i < 3; i++) {
    typeShown(n => WORDS[n - 1]);
    act(() => {
      jest.advanceTimersByTime(700);
    });
  }
  expect(setSeedBackedUp).toHaveBeenCalledWith(true);
  expect(screen.getByText('seedbackup.done-title')).toBeTruthy();
});

test('Tests that a wrong word shows the error line and leaves the seed unconfirmed.', async () => {
  const setSeedBackedUp = jest.fn(async () => {});
  renderFlow(setSeedBackedUp);
  await act(async () => {
    fireEvent.press(screen.getByTestId('seedbackup.info.primary'));
  });
  fireEvent.press(screen.getByTestId('seedbackup.check'));
  fireEvent.press(screen.getByTestId('seedbackup.words.primary'));
  typeShown(() => 'zcash');
  expect(screen.getByText('seedbackup.word-wrong')).toBeTruthy();
  act(() => {
    jest.advanceTimersByTime(2000);
  });
  expect(setSeedBackedUp).not.toHaveBeenCalled();
});

test('Tests that I saved it stays on the words when the paper box is unchecked.', async () => {
  renderFlow();
  await act(async () => {
    fireEvent.press(screen.getByTestId('seedbackup.info.primary'));
  });
  fireEvent.press(screen.getByTestId('seedbackup.words.primary'));
  expect(screen.queryByTestId('seedbackup.word')).toBeNull();
  expect(screen.getByText(WORDS[0])).toBeTruthy();
});

test('Tests that the screenshot warning covers the words when a screenshot is taken on iOS.', async () => {
  const { DeviceEventEmitter, NativeModules } =
    jest.requireActual('react-native');
  NativeModules.PrivacyGuard = {
    isCaptured: jest.fn(async () => false),
    addListener: jest.fn(),
    removeListeners: jest.fn(),
  };
  renderFlow();
  await act(async () => {
    fireEvent.press(screen.getByTestId('seedbackup.info.primary'));
  });
  await act(async () => {});
  act(() => {
    DeviceEventEmitter.emit('screenshot');
  });
  expect(screen.getByText('seedbackup.shot-title')).toBeTruthy();
  delete NativeModules.PrivacyGuard;
});

test('Tests that the placeholder shows one dash per letter of the asked word.', async () => {
  renderFlow();
  await act(async () => {
    fireEvent.press(screen.getByTestId('seedbackup.info.primary'));
  });
  fireEvent.press(screen.getByTestId('seedbackup.check'));
  fireEvent.press(screen.getByTestId('seedbackup.words.primary'));
  const label = screen.getByTestId('seedbackup.word').props
    .accessibilityLabel as string;
  const n = Number(label.replace(/\D/g, ''));
  expect(screen.getAllByTestId('seedbackup.dash')).toHaveLength(
    WORDS[n - 1].length,
  );
});

const openWords = async () => {
  renderFlow();
  await act(async () => {
    fireEvent.press(screen.getByTestId('seedbackup.info.primary'));
  });
};

test('Tests that the words start hidden when the step opens.', async () => {
  await openWords();
  expect(screen.getByText('seedbackup.show')).toBeTruthy();
});

test('Tests that Copy puts the words and the birthday on the clipboard.', async () => {
  await openWords();
  fireEvent.press(screen.getByTestId('seedbackup.copy'));
  expect(Clipboard.setString).toHaveBeenLastCalledWith(
    `${WORDS.join(' ')}\nseedbackup.birthday: 1`,
  );
});

test('Tests that typing stops at the length of the asked word.', async () => {
  await openWords();
  fireEvent.press(screen.getByTestId('seedbackup.check'));
  fireEvent.press(screen.getByTestId('seedbackup.words.primary'));
  const field = screen.getByTestId('seedbackup.word');
  const n = Number(
    (field.props.accessibilityLabel as string).replace(/\D/g, ''),
  );
  fireEvent.changeText(field, 'abcdefghijkl');
  expect(screen.getByTestId('seedbackup.word').props.value).toHaveLength(
    WORDS[n - 1].length,
  );
});

test('Tests that the verify entry opens straight on the word check when Wallet Seed asks for it.', async () => {
  renderFlow(
    jest.fn(async () => {}),
    { kind: 'verify' },
  );
  await act(async () => {});
  expect(screen.getByTestId('seedbackup.word')).toBeTruthy();
  expect(screen.queryByTestId('seedbackup.info.primary')).toBeNull();
});

test('Tests that the word field lets go of the focus when the keyboard is dismissed, so a tap raises it again.', async () => {
  mockKeyboardVisible = true;
  const setSeedBackedUp = jest.fn(async () => {});
  const view = renderFlow(setSeedBackedUp, { kind: 'verify' });
  await act(async () => {});
  // The jest TextInput mock takes its blur from these shared native methods.
  const { blur } = jest.requireActual('react-native/jest/MockNativeMethods')
    .default as { blur: jest.Mock };
  blur.mockClear();
  mockKeyboardVisible = false;
  view.rerender(flow(setSeedBackedUp, { kind: 'verify' }));
  expect(blur).toHaveBeenCalled();
});
