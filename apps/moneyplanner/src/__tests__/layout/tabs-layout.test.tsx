// The tabs must stay mounted while data reloads after a save: unmounting them (to show a spinner) reset the app to
// Home after every saved item.
import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import { Text } from 'react-native';

import TabLayout from '@/app/(tabs)/_layout';
import { useRepoMutation } from '@/data/DataProvider';
import { defaultSettings } from '@/data/defaults';
import { renderWithRepo } from '../../../test-support/render';

jest.mock('expo-router', () => {
  const { View } = jest.requireActual('react-native');
  const { useEffect } = jest.requireActual('react');
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const base = require('../../../test-support/expo-router-mock');
  const mounts = { count: 0 };
  function Tabs() {
    useEffect(() => {
      mounts.count += 1;
    }, []);
    return <View testID="tabs" />;
  }
  Tabs.Screen = function Screen() {
    return null;
  };
  return { ...base, Tabs, __mounts: mounts };
});
jest.mock('@/global.css', () => ({}));

function Saver() {
  const write = useRepoMutation((r) => r.updateSettings({ buffer: 12345 }));
  return <Text onPress={() => write()}>save now</Text>;
}

it('keeps the tabs mounted (no spinner) while settings reload after a save', async () => {
  const { __mounts } = jest.requireMock('expo-router') as { __mounts: { count: number } };
  await renderWithRepo(
    <>
      <TabLayout />
      <Saver />
    </>,
    { settings: { ...defaultSettings(), onboarded: true } },
  );
  expect(await screen.findByTestId('tabs')).toBeTruthy();
  const before = __mounts.count;
  await act(async () => {
    fireEvent.press(screen.getByText('save now'));
  });
  await waitFor(() => expect(screen.queryByLabelText('Loading')).toBeNull());
  expect(screen.getByTestId('tabs')).toBeTruthy();
  expect(__mounts.count).toBe(before);
});
