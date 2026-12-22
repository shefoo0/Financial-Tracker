import { fontFor } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { formatMoney, formatMoneyTrim } from '@/lib/money';
import { T } from './text';

/** The one big number of a screen, on the coloured field: a small currency and a large amount. Long amounts shrink. */
export function HeroAmount({
  fils,
  currency,
  size = 46,
  suffix = '',
  accessibilityLabel,
  testID,
}: {
  fils: number;
  currency: string;
  size?: number;
  /** Small words after the number ("saved"). */
  suffix?: string;
  accessibilityLabel?: string;
  testID?: string;
}) {
  const c = useTheme();
  const text = formatMoneyTrim(fils, currency);
  const at = text.indexOf(currency) + currency.length + 1;
  const digits = text.length - at;
  const fitted = Math.round(size * Math.min(1, 7.5 / digits));
  const small = { fontSize: Math.round(12 + size * 0.17), letterSpacing: 0, fontWeight: '400' as const };
  const color = fils < 0 ? c.fieldOver : c.fieldInk;
  return (
    <T
      variant="title"
      numberOfLines={1}
      maxFontSizeMultiplier={1.15}
      accessibilityLabel={accessibilityLabel ?? formatMoney(fils, currency)}
      testID={testID}
      style={{ color, fontSize: fitted, lineHeight: Math.round(size * 1.2), letterSpacing: -0.03 * fitted, fontVariant: ['tabular-nums'], fontFamily: fontFor('500') }}>
      <T style={[small, { color, lineHeight: Math.round(size * 1.2) }]}>{text.slice(0, at)}</T>
      {text.slice(at)}
      {suffix ? <T style={[small, { color, lineHeight: Math.round(size * 1.2) }]}>{` ${suffix}`}</T> : null}
    </T>
  );
}
