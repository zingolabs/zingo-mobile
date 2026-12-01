import React from 'react';
import type { Meta, StoryObj } from '@storybook/react-native';
import ReleaseVersion from './ReleaseVersion';

const meta: Meta = {
  title: 'Components/ReleaseVersion',
  render: () => <ReleaseVersion version="v3.1.0" />,
};
export default meta;
type Story = StoryObj;

export const Default: Story = {};
/** A character without a leaf glyph falls back to the gradient text. */
export const Fallback: Story = {
  tags: ['loop'],
  render: () => <ReleaseVersion version="v3.1.0-rc.1" />,
};
