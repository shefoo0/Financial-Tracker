// A small money box for lists (the budget setup's amounts): "AED 1,200" right-aligned, empty shows "AED —".
// Like MoneyField it keeps its own text, so give it a new `key` to show an amount set from outside.
import { useId, useState } from 'react';
import { Platform, StyleSheet, TextInput, View } from 'react-native';

import { T } from '@/components/ui';
import { DoneBar } from '@/components/ui/KeyboardDoneBar';
import { FontFamily, Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { formatAmount, parseAmount } from '@/lib/money';
import type { Fils } from '@/types';

export function AmountInput({
  value,
  onChange,
  currency,
  accessibilityLabel,
  testID,
}: {
  value: Fils | null;
  onChange: (fils: Fils | null) => void;
  currency: string;
  accessibilityLabel: string;
  testID?: string;
}) {
  const c = useTheme();
  const [text, setText] = useState(value == null || value === 0 ? '' : formatAmount(value).replace(/\.00$/, ''));
  const [focused, setFocused] = useState(false);
  const ios = Platform.OS === 'ios';
  const barId = 'amt' + useId().replace(/[^a-zA-Z0-9]/g, '');
  const empty = text.trim() === '';
  return (
    <View style={[styles.box, { borderColor: focused || empty ? c.accent : c.border, backgroundColor: c.backgroundElement }]}>
      {ios ? <DoneBar nativeID={barId} /> : null}
      {!empty && (
        <T variant="label" tone="secondary" maxFontSizeMultiplier={1.2}>
          {currency}
        </T>
      )}
      <TextInput
        value={text}
        onChangeText={(t) => {
          setText(t);
          const parsed = parseAmount(t);
          onChange(parsed == null ? null : Math.abs(parsed));
        }}
        placeholder={`${currency} —`}
        placeholderTextColor={c.textSecondary}
        keyboardType="decimal-pad"
        returnKeyType="done"
        inputAccessoryViewID={ios ? barId : undefined}
        accessibilityLabel={accessibilityLabel}
        testID={testID}
        onFocus={() => {
          setFocused(true);
          setText((t) => t.replace(/,/g, ''));
        }}
        onBlur={() => setFocused(false)}
        style={[styles.input, { color: c.text }]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  box: { width: 136, flexShrink: 0, overflow: 'hidden', minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: Spacing.one, borderWidth: 1.5, borderRadius: Radius.sm, justifyContent: 'center', paddingHorizontal: Spacing.two },
  input: { flex: 1, minWidth: 0, width: '100%', fontSize: 17, fontFamily: FontFamily.medium, textAlign: 'right', paddingVertical: Spacing.two, fontVariant: ['tabular-nums'] },
});
