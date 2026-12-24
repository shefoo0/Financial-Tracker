import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

import ProScreen from '@/app/pro';
import { renderWithRepo } from '../../../test-support/render';
import { ProProvider, REVIEW_CODE_KEY } from '../pro';
import type { ProStore } from '../purchases';
import { cleanCode, isReviewCode } from '../reviewCode';

// eslint-disable-next-line @typescript-eslint/no-require-imports
jest.mock('expo-router', () => require('../../../test-support/expo-router-mock'));
const mockMem = new Map<string, string>();
jest.mock('expo-secure-store', () => ({
  getItemAsync: jest.fn(async (k: string) => mockMem.get(k) ?? null),
  setItemAsync: jest.fn(async (k: string, v: string) => void mockMem.set(k, v)),
  deleteItemAsync: jest.fn(async (k: string) => void mockMem.delete(k)),
}));

// The store answers that nothing was bought: that must not lock the code's unlock.
const store: ProStore = { connect: async () => true, products: async () => [], owned: async () => null, buy: async () => {}, restore: async () => null, listen: () => () => {}, disconnect: async () => {} };
const checkCode = (c: string | null) => cleanCode(c ?? '') === 'GOOD1';
const realOS = Platform.OS;
const show = async () => {
  await renderWithRepo(
    <ProProvider store={store} checkCode={checkCode}>
      <ProScreen />
    </ProProvider>,
  );
  await act(async () => {});
};
beforeEach(() => {
  mockMem.clear();
  Platform.OS = 'android';
});
afterEach(() => {
  Platform.OS = realOS;
});

it('a wrong code changes nothing; the right one unlocks Pro and is remembered', async () => {
  await show();
  await fireEvent.press(screen.getByTestId('pro-code-open'));
  await fireEvent.changeText(screen.getByTestId('pro-code'), 'nope');
  await fireEvent.press(screen.getByTestId('pro-code-use'));
  await waitFor(() => expect(screen.getByText(/not right/)).toBeTruthy());
  expect(SecureStore.setItemAsync).not.toHaveBeenCalledWith(REVIEW_CODE_KEY, expect.anything());
  await fireEvent.changeText(screen.getByTestId('pro-code'), 'go-od 1');
  await fireEvent.press(screen.getByTestId('pro-code-use'));
  await waitFor(() => expect(screen.getByText('Pro is unlocked')).toBeTruthy());
  await screen.unmount();

  await show();
  await waitFor(() => expect(screen.getByText('Pro is unlocked')).toBeTruthy());
  await screen.unmount();

  mockMem.set(REVIEW_CODE_KEY, 'an old code');
  await show();
  expect(screen.queryByText('Pro is unlocked')).toBeNull();
});

it('is not on the iPhone, where Apple does not allow it', async () => {
  Platform.OS = 'ios';
  mockMem.set(REVIEW_CODE_KEY, 'GOOD1');
  await show();
  expect(screen.queryByTestId('pro-code-open')).toBeNull();
  expect(screen.queryByText('Pro is unlocked')).toBeNull();
});

it('the real check refuses empty and made-up codes', () => {
  for (const c of [null, '', 'GOOD1', 'AAAAA-AAAAA-AAAAA-AAAAA']) expect(isReviewCode(c)).toBe(false);
});
