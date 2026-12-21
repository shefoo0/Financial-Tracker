import { fireEvent, screen, waitFor } from '@testing-library/react-native';

import { resetRouterMock, router } from '../../../../test-support/expo-router-mock';
import { renderWithRepo } from '../../../../test-support/render';
import ImportScreen from '../ImportScreen';
import ReviewScreen from '../ReviewScreen';
import { resetSession } from '../session';
import { defaultSettings } from '@/data/defaults';
import * as SecureStore from 'expo-secure-store';
import { primeFreeImport } from '@/features/import/access';


// The free import (research: import must be free to try): one read-and-save, then Pro.

// eslint-disable-next-line @typescript-eslint/no-require-imports
jest.mock('expo-router', () => require('../../../../test-support/expo-router-mock'));
jest.mock('@/global.css', () => ({}));
jest.mock('expo-secure-store', () => ({ getItemAsync: jest.fn(async () => null), setItemAsync: jest.fn(async () => undefined), deleteItemAsync: jest.fn() }));
let mockPro = false;
jest.mock('@/lib/pro', () => ({ usePro: () => ({ isPro: mockPro, loading: false }), isProPreviewBuild: () => mockPro }));
jest.mock('@/import/read', () => {
  const actual = jest.requireActual('@/import/read');
  return { ...actual, readImport: jest.fn(actual.readImport) };
});
jest.mock('@/import/ocr/native', () => ({ ocrNative: {} }));
jest.mock('@/import/pdf/native', () => ({ pdfNative: {} }));
jest.mock('@/import/read/files', () => ({ readBytes: jest.fn(), fileSize: jest.fn(async () => null) }));
jest.mock('expo-document-picker', () => ({ getDocumentAsync: jest.fn() }));
jest.mock('expo-image-picker', () => ({
  requestCameraPermissionsAsync: jest.fn(async () => ({ granted: false })),
  launchCameraAsync: jest.fn(),
  launchImageLibraryAsync: jest.fn(),
}));

const settings = { ...defaultSettings(), onboarded: true };
const SMS = 'Purchase of AED 45.00 at CAREEM on 21-11-2026 12:30 using card ending 1234. Avl Bal AED 2,345.10.';

beforeEach(() => {
  resetRouterMock();
  resetSession();
  mockPro = false;
  primeFreeImport(false);
  jest.clearAllMocks();
});

describe('the one free import', () => {
  it('lets a free user read and save one import, then locks import', async () => {
    const first = await renderWithRepo(<ImportScreen />, { settings });
    expect(await screen.findByTestId('import-trial')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('import-paste-sms'));
    await fireEvent.changeText(screen.getByTestId('import-sms-input'), SMS);
    await fireEvent.press(screen.getByTestId('import-read'));
    await waitFor(() => expect(router.push).toHaveBeenCalledWith('/import/review'));
    await first.unmount();

    const review = await renderWithRepo(<ReviewScreen />, { settings });
    await fireEvent.press(await screen.findByTestId('review-import'));
    await waitFor(async () => expect(await review.repo.listTransactions()).toHaveLength(1));
    // Stored at once, and the summary still shows.
    expect(SecureStore.setItemAsync).toHaveBeenCalledWith('moneyplanner.freeimport.v1', '1');
    expect(screen.queryByTestId('import-unlock')).toBeNull();
    await review.unmount();

    await renderWithRepo(<ImportScreen />, { settings });
    expect(await screen.findByTestId('import-unlock')).toBeTruthy();
    expect(screen.getByTestId('import-free-used')).toBeTruthy();
    expect(screen.queryByTestId('import-paste-sms')).toBeNull();
  });

  it('is not used up by only reading a file', async () => {
    await renderWithRepo(<ImportScreen />, { settings });
    await fireEvent.press(await screen.findByTestId('import-paste-sms'));
    await fireEvent.changeText(screen.getByTestId('import-sms-input'), SMS);
    await fireEvent.press(screen.getByTestId('import-read'));
    await waitFor(() => expect(router.push).toHaveBeenCalledWith('/import/review'));
    expect(SecureStore.setItemAsync).not.toHaveBeenCalled();
  });

  it('remembers a used free import after a restart (read from secure storage)', async () => {
    primeFreeImport(null);
    (SecureStore.getItemAsync as jest.Mock).mockResolvedValueOnce('1');
    await renderWithRepo(<ImportScreen />, { settings });
    expect(await screen.findByTestId('import-unlock')).toBeTruthy();
  });

  it('does not show the free-import note to Pro users', async () => {
    mockPro = true;
    await renderWithRepo(<ImportScreen />, { settings });
    expect(await screen.findByTestId('import-choose-file')).toBeTruthy();
    expect(screen.queryByTestId('import-trial')).toBeNull();
  });
});
