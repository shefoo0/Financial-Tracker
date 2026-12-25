import { HeaderShownContext } from 'expo-router/react-navigation';
import { createContext, type ReactNode, useContext, useMemo, useState } from 'react';
import { type LayoutChangeEvent, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';

import { MaxContentWidth, Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { hiddenFromA11y } from './internal';
import { ScrollLockContext } from './scrollLock';
import { T } from './text';

/** The height of the coloured top on screen now, for the opening to land on. */
export const fieldNow = { height: 0 };

/** Told the height of a tab's coloured top, so the tabs layout can keep one field behind the tabs and resize it. */
export const FieldHeightContext = createContext<((height: number) => void) | null>(null);

/**
 * A full screen: the status bar strip in the app colour, then the sheet, with optional scrolling and a centred max
 * width. `hero` is content on the coloured field at the top (give text the field inks); the sheet then has round
 * corners and slides up over it. `footer` stays below the scrolling part, always in view (a wizard's Next button).
 */
export function Screen({
  children,
  scroll = true,
  footer,
  hero,
  testID,
}: {
  children: ReactNode;
  scroll?: boolean;
  footer?: ReactNode;
  hero?: ReactNode;
  testID?: string;
}) {
  const c = useTheme();
  const insets = useSafeAreaInsets();
  const reportHeight = useContext(FieldHeightContext);
  // A header above the screen already fills the status bar strip: adding it again left an empty band under the header
  // that hid the top of the list.
  const underHeader = useContext(HeaderShownContext);
  // How many children (charts being scrubbed) hold the scroll still; it scrolls again when none do.
  const [holds, setHolds] = useState(0);
  const lock = useMemo(() => ({ lock: () => setHolds((n) => n + 1), unlock: () => setHolds((n) => Math.max(0, n - 1)) }), []);
  const inner = (
    <ScrollLockContext.Provider value={lock}>
      {hero ? (
        <View style={{ backgroundColor: c.field }} onLayout={(e: LayoutChangeEvent) => reportHeight?.(e.nativeEvent.layout.height + insets.top)}>
          {/* Pulling down past the top shows more of the same colour. */}
          <View style={[styles.above, { backgroundColor: c.field }]} {...hiddenFromA11y} pointerEvents="none" />
          <View style={styles.hero}>{hero}</View>
        </View>
      ) : null}
      <View style={hero ? [styles.sheet, { backgroundColor: c.background }] : undefined}>
        <View style={[styles.screenInner, hero ? styles.sheetInner : null]}>{children}</View>
      </View>
    </ScrollLockContext.Provider>
  );
  return (
    <SafeAreaView style={[styles.screen, { backgroundColor: c.field }]} edges={underHeader ? ['left', 'right'] : ['top', 'left', 'right']} testID={testID}>
      <View style={[styles.screen, { backgroundColor: c.background }]}>
        {scroll ? (
          <ScrollView
            contentContainerStyle={styles.scrollContent}
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode="on-drag"
            automaticallyAdjustKeyboardInsets
            scrollEnabled={holds === 0}
            testID={testID ? `${testID}-scroll` : undefined}>
            {inner}
          </ScrollView>
        ) : (
          inner
        )}
        {footer ? <View style={[styles.footer, { paddingBottom: Spacing.two + insets.bottom }]}>{footer}</View> : null}
      </View>
    </SafeAreaView>
  );
}

/** Big title row: small subtitle above the title and an optional right element. `onField` for use inside a hero. */
export function ScreenHeader({ title, subtitle, right, testID, onField = false, small = false }: { title: string; subtitle?: string; right?: ReactNode; testID?: string; onField?: boolean; /** A smaller title, to keep it on one line beside several buttons on a narrow phone. */ small?: boolean }) {
  const c = useTheme();
  return (
    <View style={styles.screenHeader} testID={testID}>
      <View style={{ flex: 1 }}>
        {subtitle ? (
          <T variant="label" tone="secondary" style={onField ? { color: c.fieldSub, fontWeight: '400' } : { fontWeight: '400' }} numberOfLines={1}>
            {subtitle}
          </T>
        ) : null}
        <T variant="title" accessibilityRole="header" style={[onField && { color: c.fieldInk }, small && styles.smallTitle]} numberOfLines={2}>
          {title}
        </T>
      </View>
      {right}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  smallTitle: { fontSize: 24, lineHeight: 32 },
  screenHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: Spacing.two, minHeight: 48 },
  above: { position: 'absolute', left: 0, right: 0, top: -600, height: 600 },
  hero: { width: '100%', maxWidth: MaxContentWidth, alignSelf: 'center', paddingHorizontal: Spacing.gutter, paddingTop: Spacing.one, paddingBottom: Radius.sheet + Spacing.three },
  sheet: { flexGrow: 1, marginTop: -Radius.sheet, borderTopLeftRadius: Radius.sheet, borderTopRightRadius: Radius.sheet },
  screenInner: { width: '100%', maxWidth: MaxContentWidth, alignSelf: 'center', paddingHorizontal: Spacing.gutter, paddingTop: Spacing.three, gap: Spacing.four },
  sheetInner: { paddingTop: Spacing.four },
  scrollContent: { flexGrow: 1, paddingBottom: 56 },
  footer: { width: '100%', maxWidth: MaxContentWidth, alignSelf: 'center', paddingHorizontal: Spacing.gutter, paddingTop: Spacing.two },
});

/** A round button on the coloured field. */
export function FieldButton({ onPress, label, testID, children }: { onPress: () => void; label: string; testID?: string; children: ReactNode }) {
  const c = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      testID={testID}
      hitSlop={2}
      style={({ pressed }) => ({ width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: c.fieldFill, opacity: pressed ? 0.7 : 1 })}>
      {children}
    </Pressable>
  );
}
