// The budget's shared pictures (research/budgeting-plan.md section 6, design/budget/): the ring with a today tick,
// the pace bar (tick for today, overspend striped so it reads without colour), the pace chip, the Left to plan
// stacked bar, and line icons for categories. All decorative parts are hidden from screen readers; the caller gives
// the row one label that says the same in words.
import { useEffect, useId, useState } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';
import Svg, { Circle, Defs, Line, Path, Pattern, Rect } from 'react-native-svg';

import { T, useReduceMotion } from '@/components/ui';
import { hiddenFromA11y, withAlpha } from '@/components/ui/internal';
import { Palette, Radius, Spacing } from '@/constants/theme';
import type { PaceStatus } from '@/engine';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { useTheme } from '@/hooks/use-theme';

// ---- Motion (UX polish U1) ----

const AnimatedCircle = Animated.createAnimatedComponent(Circle);

/**
 * 0 → `to` over ~0.6 s when shown and each time `to` changes (from where it was), so rings and bars fill in instead of
 * jumping. With reduced motion it is simply `to`.
 */
export function useGrow(to: number): Animated.Value {
  const reduce = useReduceMotion();
  const [v] = useState(() => new Animated.Value(0));
  useEffect(() => {
    if (reduce) {
      v.setValue(to);
      return;
    }
    const anim = Animated.timing(v, { toValue: to, duration: 600, easing: Easing.out(Easing.cubic), useNativeDriver: false });
    anim.start();
    return () => anim.stop();
  }, [to, reduce, v]);
  return v;
}

// ---- Icons ----

const PATHS = {
  cart: 'M3 4h2l2.2 10.5h10.6L20 7H6.3M9 19.5a1 1 0 1 0 0 .01M17 19.5a1 1 0 1 0 0 .01',
  dining: 'M7 3v18M4.5 3v5a2.5 2.5 0 0 0 5 0V3M17 21V3c-2.5 1.5-3.5 4.5-3.5 8h3.5',
  car: 'M4 16v-3.5L6 7.5h12l2 5V16M4 16h16M4 16v2.5h2.5V16M17.5 16v2.5H20V16M7 12.5h2M15 12.5h2',
  bag: 'M5 8h14l-1.2 13H6.2L5 8zM9 8V6.5a3 3 0 0 1 6 0V8',
  home: 'M3.5 11 12 4l8.5 7M6 9.5V20h12V9.5M10 20v-5h4v5',
  bolt: 'M13 2 4.5 13.5H11L10 22l8.5-11.5H12L13 2z',
  school: 'M2 9.5 12 5l10 4.5-10 4.5L2 9.5zM6 11.5v4.5c3.5 2.5 8.5 2.5 12 0v-4.5M22 9.5V15',
  plane: 'M10.5 13.5 3 11l1.5-1.5 8 1L17 6c1-1 2.8-1.3 3.3-.8.5.5.2 2.3-.8 3.3l-4.5 4.5 1 8L14.5 22.5 12 15z',
  shield: 'M12 3 19.5 6v6c0 4.6-3.2 7.8-7.5 9-4.3-1.2-7.5-4.4-7.5-9V6L12 3zM9 12l2 2 4-4',
  phone: 'M7 2.5h10v19H7zM11 18.5h2',
  heart: 'M12 20s-7.5-4.6-7.5-10A4.3 4.3 0 0 1 12 7.4 4.3 4.3 0 0 1 19.5 10c0 5.4-7.5 10-7.5 10z',
  gift: 'M4 11h16v10H4zM3 7h18v4H3zM12 7v14M12 7c-1.5-3-5-3-5-1s3.5 1 5 1zM12 7c1.5-3 5-3 5-1s-3.5 1-5 1z',
  loan: 'M4 10h16M5 10l7-6 7 6M6 10v8M10 10v8M14 10v8M18 10v8M4 20h16',
  piggy: 'M5 11a6 5 0 0 1 11-2.5h2.5v3l1.5 1v3l-2 .5-1.5 3H14v-2h-4v2H7.5l-1-3A5 5 0 0 1 5 11zM14.5 11h.01',
  dot: 'M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z',
  check: 'M5 12.5 10 17.5 19 7',
  fast: 'M13 3 6 13h5l-1 8 7-10h-5l1-8z',
  over: 'M12 8v5M12 16.5h.01M10.3 3.9 2.4 18a2 2 0 0 0 1.7 3h15.8a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z',
  down: 'M6 9l6 6 6-6',
  up: 'M6 15l6-6 6 6',
  left: 'M15 5l-7 7 7 7',
  right: 'M9 5l7 7-7 7',
  lock: 'M6 11h12v10H6zM8.5 11V8a3.5 3.5 0 0 1 7 0v3',
  key: 'M14.5 4a5.5 5.5 0 1 1-4.3 8.9L3.5 19.6V21H6v-2h2v-2h2l1.6-1.6A5.5 5.5 0 0 1 14.5 4zM16 8h.01',
  moon: 'M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z',
  plus: 'M12 5v14M5 12h14',
} as const;
export type IconName = keyof typeof PATHS;

export function LineIcon({ name, size = 20, color, strokeWidth = 2 }: { name: IconName; size?: number; color: string; strokeWidth?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" {...hiddenFromA11y}>
      <Path d={PATHS[name]} fill="none" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}

const CATEGORY_ICONS: Record<string, IconName> = {
  housing: 'home',
  utilities: 'bolt',
  transport: 'car',
  groceries: 'cart',
  dining: 'dining',
  insurance: 'shield',
  subscriptions: 'phone',
  health: 'heart',
  shopping: 'bag',
  entertainment: 'plane',
  'loans-cards': 'loan',
  family: 'gift',
  education: 'school',
  savings: 'piggy',
};

/** The icon of a starting category; categories the user made get a dot. */
export const categoryIcon = (categoryId: string): IconName => CATEGORY_ICONS[categoryId] ?? 'dot';

/** Rounded tile with the category's colour behind its line icon. */
export function CategoryTile({ categoryId, index, size = 40 }: { categoryId: string; index: number; size?: number }) {
  return <IconTile icon={categoryIcon(categoryId)} index={index} size={size} />;
}

/** Rounded tile in palette colour `index` behind a line icon (categories, goals). */
export function IconTile({ icon, index, size = 40 }: { icon: IconName; index: number; size?: number }) {
  const dark = useColorScheme() === 'dark';
  const col = Palette[((index % Palette.length) + Palette.length) % Palette.length];
  // Dark mode: lighten the icon so it keeps its contrast on the tinted tile.
  const ink = dark ? mix(col, '#FFFFFF', 0.45) : col;
  return (
    <View
      style={{ width: size, height: size, borderRadius: size * 0.3, backgroundColor: withAlpha(col, dark ? 0.28 : 0.16), alignItems: 'center', justifyContent: 'center' }}
      {...hiddenFromA11y}>
      <LineIcon name={icon} size={size * 0.5} color={ink} />
    </View>
  );
}

/** Mixes two '#RRGGBB' colours (t = share of b). */
function mix(a: string, b: string, t: number): string {
  const ch = (h: string, i: number) => parseInt(h.slice(1 + i * 2, 3 + i * 2), 16);
  return (
    '#' +
    [0, 1, 2]
      .map((i) => Math.round(ch(a, i) * (1 - t) + ch(b, i) * t)
        .toString(16)
        .padStart(2, '0'))
      .join('')
  );
}

// ---- Pace ----

export function paceColor(status: PaceStatus, c: ReturnType<typeof useTheme>): string {
  return status === 'over' ? c.negative : status === 'fast' ? c.warning : c.accent;
}

export const PACE_WORDS: Record<PaceStatus, string> = { ok: 'On track', fast: 'Spending fast', over: 'Over budget' };

/** Small rounded chip: icon and words, so the state never depends on colour alone. */
export function PaceChip({ status, compact = false, testID }: { status: PaceStatus; compact?: boolean; testID?: string }) {
  const c = useTheme();
  const col = status === 'ok' ? c.positive : paceColor(status, c);
  return (
    <View style={[styles.chip, { backgroundColor: withAlpha(col, 0.14) }]} testID={testID}>
      <LineIcon name={status === 'ok' ? 'check' : status} size={14} color={col} strokeWidth={2.6} />
      {compact && status === 'over' ? null : (
        <T variant="caption" style={{ color: col, fontWeight: '700' }} maxFontSizeMultiplier={1.4}>
          {PACE_WORDS[status]}
        </T>
      )}
    </View>
  );
}

/**
 * The ring: the arc is what is used (spent and known costs), the tick is today. An arc behind the tick is on track.
 * Over budget fills the ring in the negative colour.
 */
export function ProgressRing({
  used,
  available,
  progress,
  status,
  size = 140,
  stroke = 12,
  children,
}: {
  used: number;
  available: number;
  /** Share of the period passed (0..1), or null for no tick. */
  progress: number | null;
  status: PaceStatus;
  size?: number;
  stroke?: number;
  children?: React.ReactNode;
}) {
  const c = useTheme();
  const r = (size - stroke) / 2;
  const circ = 2 * Math.PI * r;
  const share = available > 0 ? Math.max(0, Math.min(1, used / available)) : used > 0 ? 1 : 0;
  const grow = useGrow(share);
  const col = paceColor(status, c);
  const mid = size / 2;
  // Tick across the ring at the angle of today (0 = top, clockwise).
  const angle = (progress ?? 0) * 2 * Math.PI - Math.PI / 2;
  const tick = (d: number) => ({ x: mid + Math.cos(angle) * d, y: mid + Math.sin(angle) * d });
  const a = tick(r - stroke * 0.9);
  const b = tick(r + stroke * 0.9);
  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <Svg width={size} height={size} style={StyleSheet.absoluteFill} {...hiddenFromA11y}>
        <Circle cx={mid} cy={mid} r={r} stroke={c.backgroundSelected} strokeWidth={stroke} fill="none" />
        {share > 0 && (
          <AnimatedCircle
            cx={mid}
            cy={mid}
            r={r}
            stroke={col}
            strokeWidth={stroke}
            fill="none"
            strokeLinecap="round"
            strokeDasharray={`${circ} ${circ}`}
            strokeDashoffset={grow.interpolate({ inputRange: [0, 1], outputRange: [circ, 0] })}
            transform={`rotate(-90 ${mid} ${mid})`}
          />
        )}
        {progress != null && progress > 0 && progress < 1 && (
          <Line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke={c.text} strokeWidth={3} strokeLinecap="round" />
        )}
      </Svg>
      {children}
    </View>
  );
}

/**
 * A category's bar. Solid is spent, lighter is known costs still to come, the tick is today. When the costs pass
 * the budget, the bar's end is the total and the part over the budget is striped.
 */
export function PaceBar({
  spent,
  upcoming,
  available,
  progress,
  status,
  height = 8,
}: {
  spent: number;
  upcoming: number;
  available: number;
  progress: number | null;
  status: PaceStatus;
  height?: number;
}) {
  const c = useTheme();
  const id = 'st' + useId().replace(/[^a-zA-Z0-9]/g, '');
  const used = Math.max(0, spent + upcoming);
  const scale = Math.max(available, used, 1);
  const inBudget = Math.min(used, Math.max(available, 0));
  const spentIn = Math.min(Math.max(spent, 0), inBudget);
  const over = used - inBudget;
  const col = paceColor(status, c);
  const pct = (v: number) => (v / scale) * 100;
  const tickAt = progress == null || available <= 0 ? null : pct(available * progress);
  const grow = useGrow(1);
  return (
    <View style={{ height: height + 8, justifyContent: 'center' }} {...hiddenFromA11y}>
      <View style={[styles.track, { height, backgroundColor: c.backgroundSelected }]}>
        <Animated.View style={[styles.fill, { transform: [{ scaleX: grow }] }]}>
          <View style={{ width: `${pct(spentIn)}%`, backgroundColor: col }} />
          <View style={{ width: `${pct(inBudget - spentIn)}%`, backgroundColor: withAlpha(col, 0.4) }} />
          {over > 0 && (
            <View style={{ width: `${pct(over)}%` }}>
              <Svg width="100%" height={height}>
                <Defs>
                  <Pattern id={id} width={6} height={6} patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
                    <Rect width={6} height={6} fill={withAlpha(c.negative, 0.35)} />
                    <Rect width={3} height={6} fill={c.negative} />
                  </Pattern>
                </Defs>
                <Rect width="100%" height={height} fill={`url(#${id})`} />
              </Svg>
            </View>
          )}
        </Animated.View>
      </View>
      {tickAt != null && progress! > 0 && progress! < 1 && (
        <View style={[styles.tick, { left: `${tickAt}%`, height: height + 8, backgroundColor: c.text }]} />
      )}
    </View>
  );
}

// ---- Left to plan ----

export interface StackPart {
  key: string;
  label: string;
  value: number;
  color: string;
}

/** The colours of the Left to plan parts (design/budget: bills slate, budgets accent, goals blue, free = track). */
export function usePlanColors() {
  const c = useTheme();
  const dark = useColorScheme() === 'dark';
  return { bills: dark ? '#8C98B8' : '#5E6B85', budgets: c.accent, goals: dark ? '#6EA8FF' : '#1E4FA8', free: c.backgroundSelected };
}

/** One bar split into parts, with a thin gap between them. */
export function StackBar({ parts, height = 14 }: { parts: StackPart[]; height?: number }) {
  const c = useTheme();
  const total = parts.reduce((s, p) => s + Math.max(0, p.value), 0);
  const shown = parts.filter((p) => p.value > 0);
  return (
    <View style={[styles.track, { height, backgroundColor: c.backgroundSelected, gap: 2 }]} {...hiddenFromA11y}>
      {total > 0 && shown.map((p) => <View key={p.key} style={{ flex: p.value / total, backgroundColor: p.color }} />)}
    </View>
  );
}

const styles = StyleSheet.create({
  chip: { flexDirection: 'row', alignItems: 'center', gap: Spacing.one, alignSelf: 'flex-start', paddingHorizontal: 10, paddingVertical: 3, borderRadius: Radius.pill },
  track: { flexDirection: 'row', borderRadius: Radius.pill, overflow: 'hidden' },
  // Grows from the left edge (UX polish U1).
  fill: { flex: 1, flexDirection: 'row', transformOrigin: 'left' },
  tick: { position: 'absolute', width: 3, marginLeft: -1.5, borderRadius: 2, top: 0 },
});
