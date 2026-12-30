// What keeps a field above the keyboard on Android. Since Android 15 the app is drawn behind the keyboard and the
// system no longer makes the window smaller for it, so the field being typed in was hidden.
import { type ReactNode } from 'react';
import { type ScrollViewProps } from 'react-native';
import { KeyboardAvoidingView, KeyboardAwareScrollView, KeyboardProvider } from 'react-native-keyboard-controller';

/** Room kept under the field, for its hint or error. */
const BELOW_FIELD = 48;

/** Around the whole app: follows the keyboard. The bars stay see-through, as Expo draws the app behind them. */
export function KeyboardRoot({ children }: { children: ReactNode }) {
  return (
    <KeyboardProvider statusBarTranslucent navigationBarTranslucent preserveEdgeToEdge>
      {children}
    </KeyboardProvider>
  );
}

/** A full screen's scroll view: moves so the field being typed in stays above the keyboard. */
export function KeyboardScroll(props: ScrollViewProps) {
  return <KeyboardAwareScrollView bottomOffset={BELOW_FIELD} {...props} />;
}

/** Fills a pop-up's window and gives up the part under the keyboard, so what is inside moves up. */
export function KeyboardSpace({ children }: { children: ReactNode }) {
  return (
    <KeyboardAvoidingView behavior="padding" automaticOffset style={{ flex: 1 }}>
      {children}
    </KeyboardAvoidingView>
  );
}
