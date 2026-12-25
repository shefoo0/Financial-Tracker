// Search (from the magnifier on Month; free): everything added, by name, category, note or amount, with what it comes to.
import { useRouter } from 'expo-router';
import { useDeferredValue, useMemo, useState } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';

import { Button, IconBadge, Pill, Screen, ScreenHeader, T } from '@/components/ui';
import { FontFamily, Radius, Spacing } from '@/constants/theme';
import { usePlanInput } from '@/data/DataProvider';
import { CategoryTile, LineIcon } from '@/features/budget/visuals';
import { ErrorScreen, LoadingScreen } from '@/features/dashboard/Parts';
import { useToday } from '@/features/dashboard/useToday';
import { findItems, searchItems, totalOf, type SearchFilter, type SearchItem } from '@/features/search/search';
import { Total } from '@/features/search/Total';
import { useTheme } from '@/hooks/use-theme';
import { formatDate, formatMonth, monthKey } from '@/lib/dates';
import { formatMoney, formatMoneyTrim } from '@/lib/money';
import type { PlanInput } from '@/types';

const FILTERS: { value: SearchFilter; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'spending', label: 'Spending' },
  { value: 'income', label: 'Income' },
  { value: 'bills', label: 'Bills' },
];
/** Rows shown at first, and added by "Show more". */
const PAGE = 40;

export default function SearchScreen() {
  const { data, loading, error, reload } = usePlanInput();
  if (!data) return loading && !error ? <LoadingScreen /> : <ErrorScreen onRetry={reload} />;
  return <SearchBody input={data} />;
}

function SearchBody({ input }: { input: PlanInput }) {
  const c = useTheme();
  const today = useToday();
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<SearchFilter>('all');
  const [shown, setShown] = useState(PAGE);
  const [focused, setFocused] = useState(false);
  const words = useDeferredValue(query);
  const items = useMemo(() => searchItems(input, today), [input, today]);
  const found = useMemo(() => findItems(items, words, filter), [items, words, filter]);
  const total = useMemo(() => totalOf(found), [found]);
  const asked = words.trim() !== '' || filter !== 'all';

  const sections = useMemo(() => {
    const out: { title: string; rows: { it: SearchItem; i: number }[] }[] = [];
    found.slice(0, shown).forEach((it, i) => {
      const title = it.coming ? 'Coming up' : formatMonth(monthKey(it.date));
      if (out[out.length - 1]?.title !== title) out.push({ title, rows: [] });
      out[out.length - 1].rows.push({ it, i });
    });
    return out;
  }, [found, shown]);

  const hero = (
    <View style={styles.hero}>
      <ScreenHeader onField title="Search" />
      <View style={[styles.field, { backgroundColor: c.background, borderColor: focused ? c.fieldLine : c.border }]}>
        <LineIcon name="search" color={c.textSecondary} />
        <TextInput
          value={query}
          onChangeText={(t) => {
            setQuery(t);
            setShown(PAGE);
          }}
          placeholder="Name, category or amount"
          placeholderTextColor={c.textSecondary}
          autoFocus
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          autoCorrect={false}
          returnKeyType="search"
          accessibilityLabel="Search by name, category or amount"
          testID="search-input"
          style={[styles.input, { color: c.text }]}
        />
        {query ? (
          <Pressable onPress={() => setQuery('')} accessibilityRole="button" accessibilityLabel="Clear the search" testID="search-clear" style={styles.clear}>
            <LineIcon name="close" size={18} color={c.textSecondary} />
          </Pressable>
        ) : null}
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips} keyboardShouldPersistTaps="handled" accessibilityRole="radiogroup" accessibilityLabel="What to search">
        {FILTERS.map((f) => {
          const on = f.value === filter;
          return (
            <Pressable
              key={f.value}
              onPress={() => {
                setFilter(f.value);
                setShown(PAGE);
              }}
              accessibilityRole="radio"
              accessibilityState={{ checked: on }}
              accessibilityLabel={f.label}
              testID={`search-filter-${f.value}`}
              style={[styles.chip, { backgroundColor: on ? c.fieldInk : c.fieldFill }]}>
              <T variant="label" style={{ color: on ? c.field : c.fieldInk }}>
                {f.label}
              </T>
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );

  return (
    <Screen testID="search-screen" hero={hero}>
      {asked ? <Total total={total} currency={input.settings.currency} /> : null}
      {found.length === 0 ? (
        <T tone="secondary" style={styles.none} testID="search-empty">
          {items.length === 0 ? 'Nothing added yet. What you add shows here.' : words.trim() ? `Nothing found for “${words.trim()}”. Try part of the name, a category or an amount.` : 'Nothing here yet.'}
        </T>
      ) : null}
      {sections.map((s) => (
        <View key={s.title}>
          <T variant="heading" accessibilityRole="header" style={styles.month}>
            {s.title}
          </T>
          {s.rows.map(({ it, i }) => (
            <Row key={it.key} item={it} index={i} input={input} />
          ))}
        </View>
      ))}
      {found.length > shown ? <Button label="Show more" variant="secondary" onPress={() => setShown((n) => n + PAGE)} testID="search-more" /> : null}
    </Screen>
  );
}

function Row({ item, index, input }: { item: SearchItem; index: number; input: PlanInput }) {
  const router = useRouter();
  const c = useTheme();
  const { currency } = input.settings;
  const sub = [formatDate(item.date), item.categoryName && item.categoryName !== item.title ? item.categoryName : null].filter(Boolean).join(', ');
  const income = item.kind === 'income';
  return (
    <Pressable
      onPress={() => router.push(item.href as never)}
      accessibilityRole="button"
      accessibilityLabel={`${item.title}, ${income ? 'income' : 'cost'} ${formatMoney(item.amount, currency)}, ${sub}`}
      testID={`search-item-${index}`}
      style={({ pressed }) => [styles.row, pressed && { opacity: 0.6 }]}>
      {item.group === 'income' ? <IconBadge glyph="↓" color={c.positive} size={40} /> : <CategoryTile categoryId={item.categoryId ?? ''} index={input.categories.findIndex((x) => x.id === item.categoryId)} />}
      <View style={styles.flex}>
        <T numberOfLines={2} style={{ fontWeight: '500' }}>
          {item.title}
        </T>
        <T variant="caption" tone="secondary">
          {sub}
        </T>
        {item.counts === 'nothing' && !item.coming ? <Pill label={item.group === 'bills' ? 'Card payment' : 'Moved'} tone="secondary" /> : null}
      </View>
      <T variant="number" tone={income ? 'positive' : 'default'}>
        {income ? '+' : ''}
        {formatMoneyTrim(item.amount, currency).slice(currency.length + 1)}
      </T>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  hero: { gap: Spacing.three },
  field: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two, minHeight: 50, borderRadius: Radius.pill, paddingLeft: Spacing.three, borderWidth: 2 },
  // The round field shows the focus; the browser's own box inside it does not.
  input: { ...(Platform.OS === 'web' ? ({ outlineStyle: 'none' } as object) : null), flex: 1, minWidth: 0, minHeight: 50, fontSize: 16, fontFamily: FontFamily.regular, paddingVertical: 0 },
  clear: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
  chips: { gap: Spacing.two },
  chip: { minHeight: 44, paddingHorizontal: 16, borderRadius: Radius.pill, alignItems: 'center', justifyContent: 'center' },
  month: { marginBottom: Spacing.one },
  none: { paddingVertical: Spacing.three },
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three, minHeight: 62, paddingVertical: Spacing.one },
});
