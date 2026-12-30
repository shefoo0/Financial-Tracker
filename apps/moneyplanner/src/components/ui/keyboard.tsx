// What keeps a field above the keyboard (iPhone and web; keyboard.android.tsx has Android's own way).
import { type ReactNode } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, type ScrollViewProps } from 'react-native';

/** Around the whole app: follows the keyboard. Only Android needs it. */
export function KeyboardRoot({ children }: { children: ReactNode }) {
  return <>{children}</>;
}

/** A full screen's scroll view: moves so the field being typed in stays above the keyboard. */
export function KeyboardScroll(props: ScrollViewProps) {
  return <ScrollView automaticallyAdjustKeyboardInsets {...props} />;
}

/** Fills a pop-up's window and gives up the part under the keyboard, so what is inside moves up. */
export function KeyboardSpace({ children }: { children: ReactNode }) {
  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
      {children}
    </KeyboardAvoidingView>
  );
}
