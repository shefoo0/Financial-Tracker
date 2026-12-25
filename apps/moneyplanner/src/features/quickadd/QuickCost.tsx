// "Add a cost" in the + sheet (design/budget/add.png): the amount on a number pad with the decimal point, − / + for a
// cost or money back (a refund), Today / Yesterday, where it was paid from, and category chips that show what is
// left in each budget. Still 3 taps: amount, category, Save. Saving reports what is left, with Undo (the caller).
import { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';

import { Button, T } from '@/components/ui';
import { withAlpha } from '@/components/ui/internal';
import { MaxContentWidth, Radius, Spacing } from '@/constants/theme';
import { periodBudget } from '@/engine';
import { defaultWhere, whereOptions, type Where } from '@/features/accounts/where';
import { CategoryTile, LineIcon } from '@/features/budget/visuals';
import { useTheme } from '@/hooks/use-theme';
import { addDays } from '@/lib/dates';
import { newId } from '@/lib/id';
import { formatAmount, formatCompact, formatMoney } from '@/lib/money';
import type { Fils, ISODate, PlanInput, Transaction } from '@/types';

import { amountSize, chipOrder, padDisplay, padFils, padText, pressKey, quickItem, usualCosts, type PadKey, type UsualCost } from './pad';

/** "Transport & Car" -> "Transport", for tight places. */
const shortName = (name: string) => name.split(/ & | and /)[0];

export interface QuickSaved {
  item: Transaction;
  /** The snackbar text: what was added and, for a budgeted category, what is left this period. */
  message: string;
}

const KEYS: PadKey[] = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '.', '0', 'back'];
const KEY_LABEL: Record<PadKey, string> = { '0': '0', '1': '1', '2': '2', '3': '3', '4': '4', '5': '5', '6': '6', '7': '7', '8': '8', '9': '9', '.': 'Decimal point', back: 'Delete' };

export function QuickCost({
  input,
  today,
  isPro,
  defaultDate,
  onSave,
}: {
  input: PlanInput;
  today: ISODate;
  isPro: boolean;
  /** A date to start on (Month shows another month): replaces Today / Yesterday with that date. */
  defaultDate?: ISODate;
  onSave: (item: Transaction, message: string) => Promise<void>;
}) {
  const c = useTheme();
  const { currency } = input.settings;
  const [text, setText] = useState('');
  const [refund, setRefund] = useState(false);
  const [categoryId, setCategoryId] = useState<string | null>(null);
  const [yesterday, setYesterday] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const pb = useMemo(() => periodBudget(input, today), [input, today]);
  const left = useMemo(() => new Map(pb.categories.map((b) => [b.categoryId, b.left])), [pb]);
  const chips = useMemo(() => chipOrder(input.categories, input.transactions, new Set(left.keys()), today), [input.categories, input.transactions, left, today]);

  const usual = useMemo(() => usualCosts(input.categories, input.transactions, today), [input.categories, input.transactions, today]);
  const [again, setAgain] = useState<UsualCost | null>(null);

  const accounts = input.accounts ?? [];
  const startWhere = defaultWhere(input.settings, accounts, isPro);
  const [where, setWhere] = useState<Where>(startWhere);
  const places = whereOptions({ mainName: input.settings.mainAccountName ?? 'Main account', accounts, debts: input.debts, isPro, current: where });
  const place = places.find((p) => p.value === where) ?? places[0];

  const amount: Fils = padFils(text);
  // The whole amount is always in view: it gets smaller instead of ending in dots.
  const { width, height, fontScale } = useWindowDimensions();
  // On a short phone the "Add again" row is one line and the keys are lower, so the Add button stays in view.
  const tight = usual.length > 0 && height < 700;
  const typed = `${refund ? '+' : ''}${currency} ${padDisplay(text)}`;
  const room = Math.min(width, MaxContentWidth) - Spacing.gutter * 2 - SIGN_WIDTH - Spacing.two;
  const size = amountSize(typed, room / Math.min(Math.max(fontScale, 1), 1.2));
  const date = defaultDate ?? (yesterday ? addDays(today, -1) : today);
  const money = (v: number) => formatMoney(v, currency);
  // Non-breaking spaces keep "AED 1,144.50" on one line when the snackbar wraps.
  const snack = (v: number) => money(v).replace(/ /g, '\u00a0');

  const chosen = input.categories.find((x) => x.id === categoryId);

  // A usual cost fills in the amount, the category and where it was paid from; all of them can still be changed. A
  // second tap clears it.
  const pickUsual = (u: UsualCost) => {
    const on = again?.key === u.key;
    setAgain(on ? null : u);
    setText(on ? '' : padText(u.amount));
    setCategoryId(on ? null : u.categoryId);
    setWhere(!on && places.some((p) => p.value === u.where) ? u.where : startWhere);
    setRefund(false);
    setError(null);
  };

  const save = async () => {
    const category = chosen;
    if (amount <= 0) return setError('Type an amount first.');
    if (!category) return setError('Choose a category.');
    setError(null);
    setSaving(true);
    try {
      const item = quickItem({ id: newId(), amount, category, refund, date, where, today, name: again?.name });
      const before = left.get(category.id);
      // Only a date in this period changes what the snackbar says is left.
      const inPeriod = date >= pb.period.start && date <= pb.period.end;
      const after = before == null || !inPeriod ? null : before + (refund ? amount : -amount);
      const head = refund ? `${snack(amount)} back in ${category.name}` : again ? `${again.name}, ${snack(amount)}, added to ${category.name}` : `${snack(amount)} added to ${category.name}`;
      const tail = after == null ? '' : after < 0 ? ` · ${snack(-after)} over this period` : ` · ${snack(after)} left this period`;
      await onSave(item, head + tail);
    } catch {
      setError('Could not save. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <View style={styles.body} testID="quick-cost">
      <View style={styles.row}>
        <T variant="heading" style={styles.flex} accessibilityRole="header">
          {refund ? 'Money back' : 'Add a cost'}
        </T>
        {defaultDate ? null : (
          <Pressable
            onPress={() => setYesterday((y) => !y)}
            accessibilityRole="button"
            accessibilityLabel={`Date: ${yesterday ? 'yesterday' : 'today'}. Tap for ${yesterday ? 'today' : 'yesterday'}.`}
            testID="quick-cost-date"
            hitSlop={4}
            style={[styles.pill, { backgroundColor: c.backgroundSelected }]}>
            <T variant="label">{yesterday ? 'Yesterday' : 'Today'}</T>
            <LineIcon name="down" size={14} color={c.text} strokeWidth={2.4} />
          </Pressable>
        )}
      </View>

      {usual.length > 0 ? (
        <View style={styles.again} testID="quick-again">
          {tight ? null : (
            <View style={styles.againHead}>
              <LineIcon name="again" size={16} color={c.accent} />
              <T variant="label" accessibilityRole="header">
                Add again
              </T>
            </View>
          )}
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips} keyboardShouldPersistTaps="handled">
            {usual.map((u, i) => {
              const on = again?.key === u.key;
              return (
                <Pressable
                  key={u.key}
                  onPress={() => pickUsual(u)}
                  accessibilityRole="button"
                  accessibilityState={{ selected: on }}
                  accessibilityLabel={`Add ${u.name} again, ${money(u.amount)}`}
                  testID={`quick-again-${i}`}
                  style={[styles.usual, tight && styles.usualTight, { borderColor: on ? c.accent : c.soft, backgroundColor: on ? c.backgroundSelected : c.soft }]}>
                  {tight ? <LineIcon name="again" size={14} color={c.accent} /> : null}
                  <T variant="label" numberOfLines={1} maxFontSizeMultiplier={1.4} style={styles.usualName}>
                    {u.name}
                  </T>
                  <T variant="caption" tone="secondary" numberOfLines={1} maxFontSizeMultiplier={1.4}>
                    {formatAmount(u.amount)}
                  </T>
                </Pressable>
              );
            })}
          </ScrollView>
        </View>
      ) : null}

      <View style={styles.row}>
        <T
          variant="title"
          style={[styles.amount, { fontSize: size }]}
          numberOfLines={1}
          maxFontSizeMultiplier={1.2}
          accessibilityLabel={`Amount: ${amount > 0 ? money(amount) : 'none yet'}`}
          testID="quick-cost-amount">
          {typed}
        </T>
        <View style={[styles.sign, { backgroundColor: c.soft }]} accessibilityRole="radiogroup" accessibilityLabel="Cost or money back">
          {[false, true].map((r) => (
            <Pressable
              key={String(r)}
              onPress={() => setRefund(r)}
              accessibilityRole="radio"
              accessibilityState={{ checked: refund === r }}
              accessibilityLabel={r ? 'Money back (a refund)' : 'Cost'}
              testID={r ? 'quick-cost-refund' : 'quick-cost-cost'}
              style={[styles.signBtn, refund === r && { backgroundColor: c.button }]}>
              <T variant="heading" style={{ color: refund === r ? c.onHero.ink : c.text }}>
                {r ? '+' : '−'}
              </T>
            </Pressable>
          ))}
        </View>
      </View>

      {places.length > 1 && (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.places} keyboardShouldPersistTaps="handled">
          {places.map((p) => (
            <Pressable
              key={p.value}
              onPress={() => setWhere(p.value)}
              accessibilityRole="radio"
              accessibilityState={{ checked: p.value === place.value }}
              accessibilityLabel={`${refund ? 'Received into' : 'Paid from'} ${p.label}`}
              testID={`quick-cost-where-${p.value}`}
              hitSlop={4}
              style={[styles.pill, { backgroundColor: p.value === place.value ? withAlpha(c.accent, 0.16) : 'transparent', borderColor: p.value === place.value ? c.accent : c.border, borderWidth: 1 }]}>
              <T variant="caption" style={{ fontWeight: '700' }}>
                {p.label}
              </T>
            </Pressable>
          ))}
        </ScrollView>
      )}

      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips} keyboardShouldPersistTaps="handled" testID="quick-cost-chips">
        {chips.map((cat) => {
          const l = left.get(cat.id);
          const on = cat.id === categoryId;
          const tone = l == null ? c.textSecondary : l < 0 ? c.negative : c.textSecondary;
          return (
            <Pressable
              key={cat.id}
              onPress={() => {
                setCategoryId(cat.id);
                setError(null);
              }}
              accessibilityRole="radio"
              accessibilityState={{ checked: on }}
              accessibilityLabel={`${cat.name}${l == null ? '' : l < 0 ? `, ${money(-l)} over budget` : `, ${money(l)} left`}`}
              testID={`quick-cost-cat-${cat.id}`}
              style={[styles.chip, { width: Math.round(84 * Math.min(Math.max(fontScale, 1), 1.5)) }, { borderColor: on ? c.accent : c.soft, backgroundColor: on ? c.backgroundSelected : c.soft }]}>
              <CategoryTile categoryId={cat.id} index={input.categories.indexOf(cat)} size={32} />
              <T variant="caption" numberOfLines={1} style={styles.chipName} maxFontSizeMultiplier={1.4}>
                {shortName(cat.name)}
              </T>
              <T variant="caption" numberOfLines={1} style={[styles.chipLeft, { color: tone }]} maxFontSizeMultiplier={1.2}>
                {l == null ? ' ' : l < 0 ? `${formatCompact(-l)} over` : `${formatCompact(l)} left`}
              </T>
            </Pressable>
          );
        })}
      </ScrollView>

      <View style={styles.pad}>
        {KEYS.map((k) => (
          <Pressable
            key={k}
            onPress={() => setText((t) => pressKey(t, k))}
            accessibilityRole="button"
            accessibilityLabel={KEY_LABEL[k]}
            testID={`quick-key-${k === '.' ? 'dot' : k}`}
            style={({ pressed }) => [styles.key, tight && styles.keyTight, { backgroundColor: pressed ? c.backgroundSelected : 'transparent' }]}>
            {k === 'back' ? <LineIcon name="backspace" size={26} color={c.text} /> : <T variant="heading" style={styles.keyText}>{k}</T>}
          </Pressable>
        ))}
      </View>
      {error ? (
        <T variant="caption" tone="negative" accessibilityRole="alert" testID="quick-cost-error">
          {error}
        </T>
      ) : null}
      <Button label={saving ? 'Saving…' : chosen ? (again && !refund && again.name !== chosen.name ? `Add ${again.name} to ${shortName(chosen.name)}` : `Add to ${chosen.name}`) : 'Add'} onPress={save} disabled={saving} testID="quick-cost-save" />
    </View>
  );
}

/** The cost / money back switch beside the amount. */
const SIGN_WIDTH = 96;

const styles = StyleSheet.create({
  flex: { flex: 1 },
  body: { gap: Spacing.two },
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  amount: { flex: 1, lineHeight: 52, fontVariant: ['tabular-nums'] },
  pill: { flexDirection: 'row', alignItems: 'center', gap: 4, minHeight: 36, paddingHorizontal: 12, borderRadius: Radius.pill },
  sign: { flexDirection: 'row', borderRadius: 22, overflow: 'hidden' },
  signBtn: { width: SIGN_WIDTH / 2, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  places: { gap: Spacing.two },
  chips: { gap: Spacing.two, paddingVertical: 2 },
  chip: { alignItems: 'center', gap: 2, paddingVertical: Spacing.two, paddingHorizontal: 4, borderRadius: 20, borderWidth: 2 },
  again: { gap: Spacing.one },
  againHead: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  usual: { minWidth: 104, maxWidth: 180, minHeight: 56, justifyContent: 'center', paddingVertical: Spacing.two, paddingHorizontal: 12, borderRadius: 18, borderWidth: 2 },
  usualTight: { flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-start', gap: 6, minHeight: 44, paddingVertical: 0 },
  usualName: { flexShrink: 1 },
  chipName: { fontWeight: '700' },
  chipLeft: { fontSize: 11 },
  pad: { flexDirection: 'row', flexWrap: 'wrap', gap: 2 },
  key: { width: '32%', flexGrow: 1, height: 54, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  keyTight: { height: 44 },
  keyText: { fontSize: 26, lineHeight: 32, fontWeight: '400' },
});
