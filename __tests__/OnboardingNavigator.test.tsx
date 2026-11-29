import 'react-native';
import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { NavigationContainer } from '@react-navigation/native';
import { createOnboardingNavigator } from '@app/navigation/OnboardingNavigator';
import { Route } from '@app/AppState';
import RegText from '@ui/primitives/RegText';
import { withTiming } from 'react-native-reanimated';

jest.unmock('@react-navigation/native');

// `__mocks__/react-native.js` only registers the real module for later
// importers, so a top-level `import { Pressable }` here lands on the empty
// shim.
const { Pressable }: typeof import('react-native') =
  jest.requireActual('react-native');

/** The leaving route unmounts when its exit ends, here at once. */
jest.mocked(withTiming).mockImplementation((v, _config, done) => {
  done?.(true);
  return v;
});

type Routes = {
  [Route.Welcome]: undefined;
  [Route.ImportWallet]: undefined;
};

const Onboarding = createOnboardingNavigator<Routes>();

const Tree: React.FC = () => (
  <NavigationContainer>
    <Onboarding.Navigator initialRouteName={Route.Welcome}>
      <Onboarding.Screen name={Route.Welcome}>
        {({ navigation }) => (
          <Pressable
            testID="go"
            onPress={() => navigation.navigate(Route.ImportWallet)}
          >
            <RegText>welcome</RegText>
          </Pressable>
        )}
      </Onboarding.Screen>
      <Onboarding.Screen name={Route.ImportWallet}>
        {({ navigation }) => (
          <Pressable testID="back" onPress={() => navigation.goBack()}>
            <RegText>form</RegText>
          </Pressable>
        )}
      </Onboarding.Screen>
    </Onboarding.Navigator>
  </NavigationContainer>
);

test('Tests that only the focused route is on stage and the branches outlive a push and a pop', () => {
  render(<Tree />);
  act(() => {
    fireEvent(screen.getByTestId('onboarding.stage'), 'layout', {
      nativeEvent: { layout: { width: 390, height: 800 } },
    });
  });
  expect(screen.getByText('welcome')).toBeOnTheScreen();
  expect(screen.getByTestId('welcome.left.stem')).toBeOnTheScreen();

  fireEvent.press(screen.getByTestId('go'));
  expect(screen.getByText('form')).toBeOnTheScreen();
  expect(screen.queryByText('welcome')).toBeNull();
  expect(screen.getByTestId('welcome.left.stem')).toBeOnTheScreen();

  fireEvent.press(screen.getByTestId('back'));
  expect(screen.getByText('welcome')).toBeOnTheScreen();
  expect(screen.queryByText('form')).toBeNull();
});
