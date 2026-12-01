import 'react-native';
import React from 'react';
import { render } from '@testing-library/react-native';
import MixnetIcon from '@ui/primitives/Icons/MixnetIcon';

const { Animated, AppState } =
  jest.requireActual<typeof import('react-native')>('react-native');

test('Tests that the connecting arc stops when the app leaves the foreground and starts again when it returns.', () => {
  const start = jest.fn();
  const stop = jest.fn();
  const loop = jest
    .spyOn(Animated, 'loop')
    .mockImplementation(() => ({ start, stop, reset: jest.fn() }));
  AppState.currentState = 'active';

  const icon = render(<MixnetIcon phase="connecting" />);
  const [[, onAppState]] = jest
    .mocked(AppState.addEventListener)
    .mock.calls.slice(-1);
  expect(start).toHaveBeenCalledTimes(1);

  onAppState('background');
  expect(stop).toHaveBeenCalledTimes(1);

  onAppState('active');
  expect(loop).toHaveBeenCalledTimes(2);
  expect(start).toHaveBeenCalledTimes(2);

  icon.unmount();
  expect(stop).toHaveBeenCalledTimes(2);

  loop.mockRestore();
});
