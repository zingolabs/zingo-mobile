import 'react-native';
import React from 'react';
import { render } from '@testing-library/react-native';
import HistoryRowBody from '@screens/History/components/HistoryRowBody';
import {
  ContextAppLoadedProvider,
  defaultAppContextLoaded,
} from '@app/context';
import type { RowText } from '@screens/History/historyRowText';

const row = (over: Partial<RowText>): RowText => ({
  title: 'Panga',
  titleMono: false,
  line: 'Sent · Nov 28',
  top: '−0.0069 ZEC',
  topTone: 'default',
  bottom: '',
  ...over,
});

const renderRow = (text: RowText, privacy: boolean) =>
  render(
    <ContextAppLoadedProvider value={{ ...defaultAppContextLoaded, privacy }}>
      <HistoryRowBody text={text} hairline={false} />
    </ContextAppLoadedProvider>,
  );

test('Tests that a row names its contact by the first letter only when privacy is on.', () => {
  const view = renderRow(row({ titleHides: 'name' }), true);
  expect(view.getByText('P.....')).toBeTruthy();
  expect(view.queryByText('Panga')).toBeNull();
});

test('Tests that a row shows its contact in full when privacy is off.', () => {
  const view = renderRow(row({ titleHides: 'name' }), false);
  expect(view.getByText('Panga')).toBeTruthy();
});

test('Tests that a row keeps a title that names no one when privacy is on.', () => {
  const view = renderRow(row({ title: 'Received' }), true);
  expect(view.getByText('Received')).toBeTruthy();
});
