// "What is this row?": the record a statement row is, another one, or none.
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { Button, Sheet, T, TextField } from '@/components/ui';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { formatDate } from '@/lib/dates';
import { formatMoney } from '@/lib/money';

import { likeness, refKey, type BankRow, type MatchRecord } from './records';

const FIRST = 3;
const MOST = 30;

interface Props {
  row: BankRow | null;
  /** Most alike first. */
  choices: MatchRecord[];
  current: MatchRecord | null;
  /** What "Not matched" does, e.g. "Add it as a new cost". */
  noneText: string;
  currency: string;
  onClose: () => void;
  onSave: (record: MatchRecord | null) => void;
}

export function MatchSheet(p: Props) {
  return (
    <Sheet visible={p.row != null} onClose={p.onClose} title="What is this row?" testID="match-sheet">
      {p.row ? <Body {...p} row={p.row} /> : null}
    </Sheet>
  );
}

function Body({ row, choices, current, noneText, currency, onSave }: Props & { row: BankRow }) {
  const c = useTheme();
  const [chosen, setChosen] = useState<MatchRecord | null>(current);
  const [all, setAll] = useState(false);
  const [find, setFind] = useState('');
  const words = find.trim().toLowerCase();
  const others = choices.filter((r) => !current || refKey(r.ref) !== refKey(current.ref));
  const found = words ? others.filter((r) => `${r.title} ${formatMoney(r.amount, currency)} ${formatDate(r.date)}`.toLowerCase().includes(words)) : others;
  const shown = [...(current ? [current] : []), ...found.slice(0, all ? MOST : FIRST - (current ? 1 : 0))];
  const option = (key: string, on: boolean, title: string, sub: string, amount: string | null, onPress: () => void, testID: string) => (
    <Pressable
      key={key}
      onPress={onPress}
      accessibilityRole="radio"
      accessibilityState={{ checked: on }}
      accessibilityLabel={`${title}${amount ? `, ${amount}` : ''}, ${sub}`}
      testID={testID}
      style={[styles.option, { borderColor: on ? c.accent : c.border, backgroundColor: on ? c.soft : 'transparent' }]}>
      <View style={[styles.dot, { borderColor: on ? c.accent : c.textSecondary, backgroundColor: on ? c.accent : 'transparent' }]}>{on ? <T style={{ color: c.onAccent, fontSize: 13, lineHeight: 16 }}>✓</T> : null}</View>
      <View style={styles.text}>
        <T>{title}</T>
        <T variant="caption" tone="secondary">
          {sub}
        </T>
      </View>
      {amount ? <T variant="label">{amount}</T> : null}
    </Pressable>
  );
  return (
    <View style={styles.list}>
      <View style={[styles.row, { backgroundColor: c.soft }]}>
        <View style={styles.line}>
          <T variant="label" style={styles.text} numberOfLines={2}>
            {row.description}
          </T>
          <T variant="label">{formatMoney(row.amount, currency)}</T>
        </View>
        <T variant="caption" tone="secondary">
          {formatDate(row.date)}
        </T>
      </View>
      {all ? <TextField label="Find a record" value={find} onChangeText={setFind} placeholder="Name, amount or date" testID="match-find" /> : null}
      {shown.map((r, i) =>
        option(refKey(r.ref), chosen !== null && refKey(chosen.ref) === refKey(r.ref), r.title, `${r.expected ? 'Expected ' : ''}${formatDate(r.date)} · ${likeness(row, r)}`, formatMoney(r.amount, currency), () => setChosen(r), `match-option-${i}`),
      )}
      {all && found.length === 0 ? <T tone="secondary">Nothing found around this date.</T> : null}
      {!all && found.length + (current ? 1 : 0) > FIRST ? <Button label="Choose another record" variant="plain" onPress={() => setAll(true)} testID="match-more" /> : null}
      {option('none', chosen === null, 'Not matched', noneText, null, () => setChosen(null), 'match-none')}
      <Button label="Save match" onPress={() => onSave(chosen)} testID="match-save" />
    </View>
  );
}

const styles = StyleSheet.create({
  list: { gap: Spacing.two, paddingBottom: Spacing.two },
  row: { borderRadius: Radius.lg, padding: Spacing.three, gap: 2 },
  line: { flexDirection: 'row', gap: Spacing.two, alignItems: 'baseline' },
  text: { flex: 1 },
  option: { minHeight: 56, flexDirection: 'row', alignItems: 'center', gap: Spacing.two, borderWidth: 1.5, borderRadius: Radius.lg, padding: Spacing.two + 2 },
  dot: { width: 24, height: 24, borderRadius: 12, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
});
