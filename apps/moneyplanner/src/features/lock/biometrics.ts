// Face ID / fingerprint through expo-local-authentication. Never throws.
import * as LocalAuthentication from 'expo-local-authentication';
import { Platform } from 'react-native';

/** True when the phone has biometrics and the user has enrolled one. */
export async function biometricsAvailable(): Promise<boolean> {
  if (Platform.OS === 'web') return false;
  try {
    return (await LocalAuthentication.hasHardwareAsync()) && (await LocalAuthentication.isEnrolledAsync());
  } catch {
    return false;
  }
}

export async function authenticateWithBiometrics(profileName: string): Promise<boolean> {
  try {
    const r = await LocalAuthentication.authenticateAsync({
      promptMessage: `Unlock ${profileName}`,
      cancelLabel: 'Use PIN',
      disableDeviceFallback: true,
    });
    return r.success;
  } catch {
    return false;
  }
}

/** Asks for the phone's own lock: fingerprint, face, or its PIN, pattern or password. False when the phone has none. */
export async function proveOwner(): Promise<boolean> {
  if (Platform.OS === 'web') return false;
  try {
    if ((await LocalAuthentication.getEnrolledLevelAsync()) === LocalAuthentication.SecurityLevel.NONE) return false;
    return (await LocalAuthentication.authenticateAsync({ promptMessage: 'Confirm it is you to restore this profile', disableDeviceFallback: false })).success;
  } catch {
    return false;
  }
}
