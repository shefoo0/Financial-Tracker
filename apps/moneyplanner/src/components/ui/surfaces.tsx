import { type ReactNode } from 'react';
import { StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';

import { FontFamily, Palette, Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { hiddenFromA11y, Panel, withAlpha } from './internal';
import { T, type Tone } from './text';

/** A group of content: a soft panel, or `flat` straight on the sheet (lists). */
export function Card({ children, style, testID, flat = false }: { children: ReactNode; style?: StyleProp<ViewStyle>; testID?: string; flat?: boolean }) {
  return flat ? (
    <View style={[styles.flat, style]} testID={testID}>
      {children}
    </View>
  ) : (
    <Panel style={[styles.card, style]} testID={testID}>
      {children}
    </Panel>
  );
}

/** A solid card in the app colour for the one big number of a screen. Put text in it with tone="onHero". */
export function HeroCard({ children, testID, accessibilityLabel, style }: { children: ReactNode; testID?: string; accessibilityLabel?: string; style?: StyleProp<ViewStyle> }) {
  const c = useTheme();
  return (
    <View style={[styles.hero, { backgroundColor: c.panel }, style]} testID={testID} accessible={accessibilityLabel ? true : undefined} accessibilityLabel={accessibilityLabel}>
      {children}
    </View>
  );
}

/** Rounded-square tile with `color` at about 20% opacity behind the glyph or emoji. */
export function IconBadge({ glyph, color, size = 38 }: { glyph: string; color: string; size?: number }) {
  return (
    <View
      style={{ width: size, height: size, borderRadius: size * 0.32, backgroundColor: withAlpha(color, 0.2), alignItems: 'center', justifyContent: 'center' }}
      {...hiddenFromA11y}>
      <Text style={{ fontSize: size * 0.48, lineHeight: size * 0.62, color }} maxFontSizeMultiplier={1.2}>
        {glyph}
      </Text>
    </View>
  );
}

/** Circle in the profile colour with the white initial of the name. */
export function Avatar({ name, color, size = 32 }: { name: string; color: number; size?: number }) {
  const c = useTheme();
  const i = ((color % Palette.length) + Palette.length) % Palette.length;
  const initial = (name.trim().charAt(0) || '?').toUpperCase();
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: Palette[i], alignItems: 'center', justifyContent: 'center' }} {...hiddenFromA11y}>
      <Text style={{ color: c.onHero.ink, fontFamily: FontFamily.semibold, fontSize: size * 0.44, lineHeight: size * 0.6 }} maxFontSizeMultiplier={1.2}>
        {initial}
      </Text>
    </View>
  );
}

/** Small soft tile: tinted icon on top, a secondary label and a bold value in the tone colour. */
export function StatTile({
  label,
  value,
  tone = 'default',
  icon,
  testID,
  accessibilityLabel,
}: {
  label: string;
  value: string;
  tone?: 'positive' | 'negative' | 'accent' | 'warning' | 'default';
  icon?: string;
  testID?: string;
  accessibilityLabel?: string;
}) {
  const c = useTheme();
  const color = { positive: c.positive, negative: c.negative, accent: c.accent, warning: c.warning, default: c.text }[tone];
  return (
    <Panel
      style={styles.tile}
      radius={Radius.md}
      testID={testID}
      accessible
      accessibilityLabel={accessibilityLabel ?? `${label}: ${value}`}>
      {icon ? <IconBadge glyph={icon} color={color} /> : null}
      <T variant="caption" tone="secondary" numberOfLines={1}>
        {label}
      </T>
      <T variant="number" tone={tone === 'default' ? 'default' : tone} style={styles.tileValue} numberOfLines={1}>
        {value}
      </T>
    </Panel>
  );
}

/** Small rounded label, tinted by tone. */
export function Pill({ label, tone = 'default' }: { label: string; tone?: Tone }) {
  const c = useTheme();
  const color = { default: c.text, secondary: c.textSecondary, accent: c.accent, positive: c.positive, negative: c.negative, warning: c.warning, onHero: c.onHero.ink }[tone];
  const bg = tone === 'onHero' ? c.onHero.badge : withAlpha(tone === 'default' || tone === 'secondary' ? c.textSecondary : color, 0.16);
  return (
    <View style={[styles.pill, { backgroundColor: bg }]}>
      <T variant="caption" tone={tone} style={{ fontWeight: '700' }}>
        {label}
      </T>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { padding: Spacing.three, gap: Spacing.two },
  flat: { gap: Spacing.two },
  hero: { borderRadius: Radius.xl, padding: 20, gap: Spacing.two },
  // minWidth 0: three tiles share a 320-point phone without running off the edge.
  tile: { flex: 1, minWidth: 0, padding: 12, gap: 4 },
  tileValue: { fontSize: 18, lineHeight: 24, fontWeight: '800' },
  pill: { alignSelf: 'flex-start', paddingHorizontal: 10, paddingVertical: 3, borderRadius: Radius.pill },
});
