// Small pictures of what Pro adds, for the Pro screen: drawn with the app's own parts and colours from example numbers,
// so they follow the app colour and dark mode. Decorative: the card's words say the same to screen readers.
import { type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { T } from '@/components/ui';
import { hiddenFromA11y } from '@/components/ui/internal';
import { Looks, Spacing, type LookName } from '@/constants/theme';
import { IconTile, LineIcon, PaceBar, type IconName } from '@/features/budget/visuals';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { useTheme } from '@/hooks/use-theme';

export type PreviewName = 'widgets' | 'budget' | 'reports' | 'colours' | 'import' | 'accounts';

/** Example text keeps one size: the picture must not grow out of its frame. */
const Small = ({ children, color, bold = false, size = 12 }: { children: ReactNode; color: string; bold?: boolean; size?: number }) => (
  <T numberOfLines={1} maxFontSizeMultiplier={1} style={{ color, fontSize: size, lineHeight: Math.round(size * 1.35), fontWeight: bold ? '600' : '400' }}>
    {children}
  </T>
);

/** Home-screen widgets: safe to spend, and the budget. */
function Widgets() {
  const c = useTheme();
  return (
    <View style={styles.row}>
      <View style={[styles.widget, { backgroundColor: c.panel }]}>
        <Small color="#FFFFFF" size={11}>Safe today</Small>
        <Small color="#FFFFFF" bold size={23}>
          1,240
        </Small>
        <View style={{ flex: 1 }} />
        <View style={[styles.payday, { backgroundColor: c.gold }]} />
        <Small color="#FFFFFF" size={11}>
          6 days left
        </Small>
      </View>
      <View style={[styles.widget, { backgroundColor: c.background }]}>
        <Small color={c.textSecondary}>Budget</Small>
        {[0.5, 0.8, 0.3].map((v, i) => (
          <View key={i} style={{ flex: 1, justifyContent: 'center' }}>
            <PaceBar spent={v * 100} upcoming={0} available={100} progress={0.7} status={v > 0.7 ? 'fast' : 'ok'} height={7} />
          </View>
        ))}
      </View>
    </View>
  );
}

/** Three budgets, one with money carried over from last month. */
function Budget() {
  const c = useTheme();
  const rows: { name: string; icon: IconName; left: string; spent: number; extra?: string }[] = [
    { name: 'Groceries', icon: 'cart', left: '560 left', spent: 53, extra: '+120' },
    { name: 'Dining', icon: 'dining', left: '95 left', spent: 84 },
    { name: 'Shopping', icon: 'bag', left: '380 left', spent: 24 },
  ];
  return (
    <View style={styles.rows}>
      {rows.map((r) => (
        <View key={r.name} style={{ gap: 2 }}>
          <View style={styles.line}>
            <LineIcon name={r.icon} size={15} color={c.text} />
            <Small color={c.text} bold>
              {r.name}
            </Small>
            {r.extra ? (
              <Small color={c.accent} size={11}>
                {r.extra}
              </Small>
            ) : null}
            <View style={{ flex: 1 }} />
            <Small color={c.text}>{r.left}</Small>
          </View>
          <PaceBar spent={r.spent} upcoming={0} available={100} progress={0.66} status={r.spent > 66 ? 'fast' : 'ok'} height={6} />
        </View>
      ))}
    </View>
  );
}

/** Income and spending by quarter. */
function Reports() {
  const c = useTheme();
  const quarters: [string, number, number][] = [
    ['Q1', 0.78, 0.7],
    ['Q2', 0.8, 0.62],
    ['Q3', 0.86, 0.66],
    ['Q4', 1, 0.6],
  ];
  return (
    <View style={{ flex: 1, gap: Spacing.one }}>
      <View style={styles.line}>
        <Small color={c.text} bold>
          Saved this year
        </Small>
        <View style={{ flex: 1 }} />
        <Small color={c.accent} bold>
          18,400
        </Small>
      </View>
      <View style={[styles.line, { flex: 1, alignItems: 'flex-end', justifyContent: 'space-around' }]}>
        {quarters.map(([q, income, spent]) => (
          <View key={q} style={{ alignItems: 'center', height: '100%', justifyContent: 'flex-end' }}>
            <View style={{ flex: 1, flexDirection: 'row', alignItems: 'flex-end', gap: 3 }}>
              <View style={[styles.bar, { height: `${income * 100}%`, backgroundColor: c.accent }]} />
              <View style={[styles.bar, { height: `${spent * 100}%`, backgroundColor: c.gold }]} />
            </View>
            <Small color={c.textSecondary} size={11}>
              {q}
            </Small>
          </View>
        ))}
      </View>
    </View>
  );
}

/** The top of Home in four app colours. */
function Colours() {
  const c = useTheme();
  const scheme = useColorScheme() === 'dark' ? 'dark' : 'light';
  const shown: LookName[] = ['ocean', 'rose', 'sunset', 'calm'];
  return (
    <View style={styles.row}>
      {shown.map((name) => {
        const look = Looks[name][scheme];
        return (
          <View key={name} style={[styles.phone, { backgroundColor: c.background, borderColor: c.border }]}>
            <View style={{ flex: 3, backgroundColor: look.field, padding: 8, gap: 5 }}>
              <View style={{ width: '60%', height: 4, borderRadius: 2, backgroundColor: look.fieldSub }} />
              <View style={{ width: '85%', height: 9, borderRadius: 3, backgroundColor: look.fieldInk }} />
              <View style={{ flex: 1 }} />
              <View style={{ height: 4, borderRadius: 2, backgroundColor: look.fieldLine }} />
            </View>
            <View style={{ flex: 2, padding: 8, gap: 6 }}>
              <View style={{ height: 5, borderRadius: 3, backgroundColor: look.accent }} />
              <View style={{ width: '70%', height: 5, borderRadius: 3, backgroundColor: look.backgroundSelected }} />
            </View>
          </View>
        );
      })}
    </View>
  );
}

/** A list of rows: an icon, a name with a small line, and an amount. */
function List({ rows }: { rows: { icon: IconName; color: number; name: string; note: string; amount: string }[] }) {
  const c = useTheme();
  return (
    <View style={styles.rows}>
      {rows.map((r) => (
        <View key={r.name} style={styles.line}>
          <IconTile icon={r.icon} index={r.color} size={30} />
          <View style={{ flex: 1, minWidth: 0 }}>
            <Small color={c.text} bold>
              {r.name}
            </Small>
            <Small color={c.textSecondary} size={11}>
              {r.note}
            </Small>
          </View>
          <Small color={c.text}>{r.amount}</Small>
        </View>
      ))}
    </View>
  );
}

const PREVIEWS: Record<PreviewName, () => ReactNode> = {
  widgets: () => <Widgets />,
  budget: () => <Budget />,
  reports: () => <Reports />,
  colours: () => <Colours />,
  import: () => (
    <List
      rows={[
        { icon: 'cart', color: 2, name: 'Supermarket', note: 'Groceries', amount: '−186.40' },
        { icon: 'car', color: 1, name: 'Petrol station', note: 'Transport', amount: '−95.00' },
        { icon: 'dining', color: 0, name: 'Coffee shop', note: 'Dining', amount: '−22.00' },
      ]}
    />
  ),
  accounts: () => (
    <List
      rows={[
        { icon: 'loan', color: 1, name: 'Current account', note: 'Salary account', amount: '9,400' },
        { icon: 'piggy', color: 2, name: 'Savings', note: 'Bank', amount: '21,000' },
        { icon: 'bag', color: 0, name: 'Wallet', note: 'Cash', amount: '350' },
      ]}
    />
  ),
};

export function ProPreview({ name }: { name: PreviewName }) {
  const c = useTheme();
  return (
    <View style={[styles.frame, { backgroundColor: c.backgroundSelected }]} {...hiddenFromA11y} pointerEvents="none" testID={`pro-preview-${name}`}>
      {PREVIEWS[name]()}
    </View>
  );
}

const styles = StyleSheet.create({
  frame: { height: 156, borderRadius: 16, padding: 12, overflow: 'hidden' },
  row: { flex: 1, flexDirection: 'row', gap: 10 },
  rows: { flex: 1, justifyContent: 'space-between' },
  line: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  widget: { flex: 1, borderRadius: 18, padding: 10 },
  payday: { width: 10, height: 10, borderRadius: 5, marginBottom: 4 },
  bar: { width: 14, borderTopLeftRadius: 4, borderTopRightRadius: 4 },
  phone: { flex: 1, borderRadius: 12, borderWidth: 1, overflow: 'hidden' },
});
