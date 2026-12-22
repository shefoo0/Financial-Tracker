// Small shared pieces for the Dashboard and Month screens.
import type { ReactNode } from 'react';
import { Pressable, Text, View, type TextStyle } from 'react-native';

import { Button, EmptyState, Screen, SkeletonScreen, T } from '@/components/ui';
import { FontFamily, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

/** "‹  Mar 2026  ›" stepper. */
export function Stepper({
  label,
  onPrev,
  onNext,
  prevTestID,
  nextTestID,
  prevLabel,
  nextLabel,
  extra,
}: {
  label: string;
  onPrev: () => void;
  onNext: () => void;
  prevTestID: string;
  nextTestID: string;
  prevLabel: string;
  nextLabel: string;
  extra?: ReactNode;
}) {
  const c = useTheme();
  const btn = {
    minWidth: 44,
    minHeight: 44,
    borderRadius: 10,
    alignItems: 'center' as const,
    justifyContent: 'center' as const,
    backgroundColor: c.backgroundSelected,
  };
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: Spacing.two }}>
      <Pressable onPress={onPrev} accessibilityRole="button" accessibilityLabel={prevLabel} testID={prevTestID} style={btn}>
        <T variant="heading">‹</T>
      </Pressable>
      <T variant="label" style={{ flex: 1, textAlign: 'center' }} accessibilityLabel={label}>
        {label}
      </T>
      <Pressable onPress={onNext} accessibilityRole="button" accessibilityLabel={nextLabel} testID={nextTestID} style={btn}>
        <T variant="heading">›</T>
      </Pressable>
      {extra}
    </View>
  );
}

/** A loading placeholder in the shape of the screen that is coming (UX polish U2). */
export function LoadingScreen({ layout = 'list' }: { layout?: 'home' | 'budget' | 'list' }) {
  return <SkeletonScreen layout={layout} />;
}

export function ErrorScreen({ onRetry }: { onRetry: () => void }) {
  return (
    <Screen>
      <EmptyState
        title="Couldn't load your plan"
        message="Something went wrong reading the data on this device. Try again."
        action={<Button label="Try again" onPress={onRetry} testID="retry-load" />}
      />
    </Screen>
  );
}

/** Text for the year table: capped scaling so big numbers do not blow up the columns. */
export function TableText({
  children,
  bold,
  negative,
  right,
  style,
}: {
  children: ReactNode;
  bold?: boolean;
  negative?: boolean;
  right?: boolean;
  style?: TextStyle;
}) {
  const c = useTheme();
  return (
    <Text
      maxFontSizeMultiplier={1.6}
      style={[
        { fontSize: 13, lineHeight: 18, color: negative ? c.negative : c.text, fontFamily: bold ? FontFamily.semibold : FontFamily.regular, fontVariant: ['tabular-nums'] },
        right ? { textAlign: 'right' } : null,
        style,
      ]}>
      {children}
    </Text>
  );
}
