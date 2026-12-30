import React from 'react';
import type { Meta, StoryObj } from '@storybook/react-native';
import { ChainNameEnum, remoteServer } from '@app/AppState';
import NoticeStack from './NoticeStack';
import SeedBackupNotice from '@screens/History/components/SeedBackupNotice';
import UpdateNotice from '@screens/History/components/UpdateNotice';
import { PriceCard } from './Header/components/PriceRow';
import { mockInfo, mockZecPrice } from '../../.storybook/storyMocks';
import {
  mockTranslate,
  withAppContext,
} from '../../.storybook/storyDecorators';

const seed = {
  key: 'seed',
  node: <SeedBackupNotice covered={false} onBackUp={() => {}} />,
};
const price = {
  key: 'price',
  node: (
    <PriceCard
      translate={mockTranslate}
      zecPrice={mockZecPrice}
      info={mockInfo}
      server={remoteServer(mockInfo.serverUri, ChainNameEnum.mainChainName)}
    />
  ),
};
const update = {
  key: 'updates',
  node: (
    <UpdateNotice
      release={{
        version: '3.2.0',
        build: 350,
        url: 'https://github.com/zingolabs/zingo-mobile/releases/tag/zingo-3.2.0-350',
      }}
      onUpdate={() => {}}
      onDismiss={() => {}}
    />
  ),
};

const meta: Meta<typeof NoticeStack> = {
  title: 'History/NoticeStack',
  component: NoticeStack,
  decorators: [withAppContext()],
  args: { notices: [seed, price], onHeight: () => {} },
};

export default meta;
type Story = StoryObj<typeof NoticeStack>;

export const Pile: Story = {};
export const Single: Story = { args: { notices: [price] } };
/** A short notice in front of taller ones, whose cards behind still show their bottom edge. */
export const ShortFront: Story = { args: { notices: [price, seed, update] } };
