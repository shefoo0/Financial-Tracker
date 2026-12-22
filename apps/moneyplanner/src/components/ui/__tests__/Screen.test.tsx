import { HeaderShownContext } from 'expo-router/react-navigation';
import { render, screen } from '@testing-library/react-native';
import type { ReactNode } from 'react';
import { Text } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { Screen } from '../Screen';

const phone = { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 47, left: 0, right: 0, bottom: 34 } };
const Phone = ({ children }: { children: ReactNode }) => <SafeAreaProvider initialMetrics={phone}>{children}</SafeAreaProvider>;
/** Which sides keep clear of the phone's edges: the native view gets { top: 'additive' | 'off', ... }. */
const edges = () => screen.getByTestId('s').props.edges as Record<string, string>;

it('fills the status bar strip only when no header above it does', async () => {
  const page = (
    <Screen testID="s">
      <Text>page</Text>
    </Screen>
  );
  const alone = await render(page, { wrapper: Phone });
  expect(edges().top).toBe('additive');
  await alone.unmount();
  await render(<HeaderShownContext.Provider value>{page}</HeaderShownContext.Provider>, { wrapper: Phone });
  expect(edges().top).toBe('off');
  expect(edges().left).toBe('additive');
});
