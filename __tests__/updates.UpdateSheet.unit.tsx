import 'react-native';
import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react-native';
import Clipboard from '@react-native-clipboard/clipboard';
import {
  ContextAppLoadedProvider,
  defaultAppContextLoaded,
} from '@app/context';
import UpdateNotice from '@screens/History/components/UpdateNotice';
import UpdateSheet from '@screens/History/components/UpdateSheet';
import { REPO } from '@app/updates/release';

jest.mock('@gorhom/bottom-sheet', () => {
  const ReactActual = jest.requireActual('react');
  const { View } = jest.requireActual('react-native');
  return {
    __esModule: true,
    BottomSheetModal: ReactActual.forwardRef(
      ({ children }: { children: React.ReactNode }, _ref: unknown) => (
        <View>{children}</View>
      ),
    ),
    BottomSheetView: ({ children }: { children: React.ReactNode }) => (
      <View>{children}</View>
    ),
    BottomSheetScrollView: ({ children }: { children: React.ReactNode }) => (
      <View>{children}</View>
    ),
    BottomSheetBackdrop: () => null,
    useBottomSheetInternal: () => ({
      animatedLayoutState: { modify: () => {} },
    }),
  };
});

const release = {
  version: '3.2.0',
  build: 350,
  url: 'https://github.com/zingolabs/zingo-mobile/releases/tag/zingo-3.2.0-350',
};

const withContext = (node: React.ReactNode, addLastSnackbar = jest.fn()) =>
  render(
    <ContextAppLoadedProvider
      value={{
        ...defaultAppContextLoaded,
        translate: (k: string) => k,
        addLastSnackbar,
      }}
    >
      {node}
    </ContextAppLoadedProvider>,
  );

test('Tests that the notice leaves Home only through the sheet when Update is pressed.', () => {
  const onUpdate = jest.fn();
  const openURL = jest.spyOn(require('react-native').Linking, 'openURL');
  withContext(
    <UpdateNotice
      release={release}
      onUpdate={onUpdate}
      onDismiss={jest.fn()}
    />,
  );
  fireEvent.press(screen.getByTestId('updates.update'));
  expect(onUpdate).toHaveBeenCalledTimes(1);
  expect(openURL).not.toHaveBeenCalled();
});

test('Tests that the sheet names the official repository and opens the release when Open on GitHub is pressed.', () => {
  const openURL = jest
    .spyOn(require('react-native').Linking, 'openURL')
    .mockResolvedValue(undefined);
  withContext(<UpdateSheet ref={React.createRef()} release={release} />);
  expect(screen.getByText(REPO)).toBeTruthy();
  fireEvent.press(screen.getByTestId('updates.open'));
  expect(openURL).toHaveBeenCalledWith(release.url);
});

test('Tests that the sheet copies the release link and says so when Copy link is pressed.', () => {
  const addLastSnackbar = jest.fn();
  withContext(
    <UpdateSheet ref={React.createRef()} release={release} />,
    addLastSnackbar,
  );
  fireEvent.press(screen.getByTestId('updates.copy'));
  expect(Clipboard.setString).toHaveBeenCalledWith(release.url);
  expect(addLastSnackbar).toHaveBeenCalledWith('linkcopied');
});

test('Tests that the sheet draws nothing when no release is offered.', () => {
  withContext(<UpdateSheet ref={React.createRef()} release={undefined} />);
  expect(screen.queryByTestId('updates.sheet')).toBeNull();
});
