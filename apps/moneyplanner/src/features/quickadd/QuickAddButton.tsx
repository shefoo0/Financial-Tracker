// Thumb-reach floating "+" button: opens a bottom sheet with "Add a cost" on a number pad first (budget B3), then
// the other things you can add. A saved cost shows a snackbar with what is left in its budget, and Undo.
import { useRouter } from 'expo-router';
import { useCallback, useEffect, useState, type ComponentProps } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { IconBadge, Sheet, T } from '@/components/ui';
import { GradientFill, hiddenFromA11y, withAlpha } from '@/components/ui/internal';
import { Radius, Spacing } from '@/constants/theme';
import { usePlanInputIfAny, useRepoMutation } from '@/data/DataProvider';
import { useToday } from '@/features/dashboard/useToday';
import { UndoBar } from '@/features/payday/UndoBar';
import { useTheme } from '@/hooks/use-theme';
import { usePro } from '@/lib/pro';

import { loadLastChoice, QUICK_ADD_DEFAULT, saveLastChoice } from './lastChoice';
import { QuickCost } from './QuickCost';
import { haptic } from '@/lib/haptics';
import type { Transaction } from '@/types';

export const QUICK_ADD_SIZE = 60;
export const QUICK_ADD_MARGIN = 16;
/** Height of the spacer to put at the end of a scrolling screen so the last row clears the button. */
export const QUICK_ADD_SCROLL_SPACE = 88;

/** End-of-content spacer: lets the last row scroll above the floating button. */
export function QuickAddSpacer() {
  return <View style={{ height: QUICK_ADD_SCROLL_SPACE }} {...hiddenFromA11y} pointerEvents="none" />;
}

/**
 * Render it as a sibling of the screen inside a `flex: 1` wrapper: it is positioned
 * absolutely 16pt from the bottom-right corner of the screen content (above the tab bar).
 */
export function QuickAddButton({
  testID = 'quick-add',
  defaultDate,
  autoOpen = false,
  onAutoOpen,
}: {
  testID?: string;
  defaultDate?: string;
  /** Open the sheet now (the home-screen widget's "Add a cost" link); `onAutoOpen` clears the request. */
  autoOpen?: boolean;
  onAutoOpen?: () => void;
}) {
  const c = useTheme();
  const router = useRouter();
  const { isPro } = usePro();
  const input = usePlanInputIfAny()?.data;
  const [open, setOpen] = useState(false);
  const today = useToday();
  const [undo, setUndo] = useState<{ id: string; message: string } | null>(null);
  const dismissUndo = useCallback(() => setUndo(null), []);

  useEffect(() => {
    if (!autoOpen) return;
    // After this render, not inside the effect (react-hooks/set-state-in-effect).
    Promise.resolve().then(() => {
      setOpen(true);
      onAutoOpen?.();
    });
  }, [autoOpen, onAutoOpen]);

  const [last, setLast] = useState(QUICK_ADD_DEFAULT);
  useEffect(() => {
    if (open) loadLastChoice().then(setLast);
  }, [open]);

  const go = (id: string, href: string) => {
    setLast(id);
    saveLastChoice(id);
    setOpen(false);
    router.push(href as never);
  };
  const oneTime = defaultDate ? `/transaction/new?date=${defaultDate}` : '/transaction/new';

  const options = [
    { id: 'quick-add-one-time', title: 'One-time item', text: 'A single payment or amount received', glyph: '✦', color: c.accent, href: oneTime },
    { id: 'quick-add-income', title: 'Recurring income', text: 'Salary or anything that repeats', glyph: '↓', color: c.positive, href: '/recurring/new?kind=income' },
    { id: 'quick-add-cost', title: 'Recurring cost', text: 'Rent, bills and subscriptions', glyph: '↑', color: c.negative, href: '/recurring/new?kind=cost' },
    { id: 'quick-add-import', title: 'Import a statement', text: 'From a PDF, photo, Excel, CSV or bank SMS', glyph: '⇩', color: c.warning, href: '/import' },
    // Money between the user's own accounts (Pro, once there is a second account).
    ...(isPro && (input?.accounts ?? []).some((a) => !a.archived)
      ? [{ id: 'quick-add-transfer', title: 'Move money', text: 'Between your own accounts: not spending or income', glyph: '⇄', color: c.accent, href: '/transfer' }]
      : []),
  ];

  return (
    <>
      {/* SafeAreaView: on iPhone the see-through tab bar lies over the screen's bottom; keep the button above it. */}
      <SafeAreaView edges={['bottom']} style={styles.anchor} pointerEvents="box-none">
        <Pressable
          onPress={() => setOpen(true)}
          accessibilityRole="button"
          accessibilityLabel="Add"
          accessibilityHint="Add income, a cost, a one-time item or import a statement"
          testID={testID}
          style={({ pressed }) => [
            styles.fab,
            { boxShadow: `0 8px 20px ${withAlpha(c.hero[0], 0.45)}`, opacity: pressed ? 0.85 : 1 },
          ]}>
          <View style={styles.clip}>
            <GradientFill colors={c.hero} />
            <Text style={[styles.plus, { color: c.onHero.ink }]} maxFontSizeMultiplier={1.2}>
              +
            </Text>
          </View>
        </Pressable>
      </SafeAreaView>
      <Sheet visible={open} onClose={() => setOpen(false)} testID="quick-add-sheet">
        {input ? (
          <SavingQuickCost
            input={input}
            today={today}
            isPro={isPro}
            defaultDate={defaultDate}
            onSaved={(id, message) => {
              setOpen(false);
              setUndo({ id, message });
            }}
          />
        ) : null}
        <T variant="label" tone="secondary" style={styles.more} accessibilityRole="header">
          More ways to add
        </T>
        <View style={styles.list}>
          {options.map((o) => (
            <Pressable
              key={o.id}
              onPress={() => go(o.id, o.href)}
              accessibilityRole="button"
              accessibilityLabel={`${o.title}. ${o.text}`}
              accessibilityState={{ selected: o.id === last }}
              testID={o.id}
              style={({ pressed }) => [
                styles.row,
                { backgroundColor: pressed ? c.backgroundSelected : c.glass, borderColor: o.id === last ? c.accent : c.glassBorder, borderWidth: o.id === last ? 2 : 1 },
              ]}>
              <IconBadge glyph={o.glyph} color={o.color} size={36} />
              <View style={styles.text}>
                <T variant="label" numberOfLines={1}>
                  {o.title}
                </T>
                <T variant="caption" tone="secondary" numberOfLines={1}>
                  {o.text}
                </T>
              </View>
            </Pressable>
          ))}
        </View>
      </Sheet>
      {undo ? <QuickUndo id={undo.id} message={undo.message} onDone={dismissUndo} /> : null}
    </>
  );
}

// The writes live in children that render only with plan data, so the button also works outside <DataProvider>.
function SavingQuickCost({ onSaved, ...props }: Omit<ComponentProps<typeof QuickCost>, 'onSave'> & { onSaved: (id: string, message: string) => void }) {
  const saveItem = useRepoMutation((r, t: Transaction) => r.upsertTransaction(t));
  return (
    <QuickCost
      {...props}
      onSave={async (item, message) => {
        await saveItem(item);
        haptic.tap();
        onSaved(item.id, message);
      }}
    />
  );
}

function QuickUndo({ id, message, onDone }: { id: string; message: string; onDone: () => void }) {
  const deleteItem = useRepoMutation((r, itemId: string) => r.deleteTransaction(itemId));
  return (
    <UndoBar
      message={message}
      onUndo={() => {
        void deleteItem(id);
        onDone();
      }}
      onDismiss={onDone}
      testID="quick-cost-undo"
      wide
    />
  );
}

const styles = StyleSheet.create({
  anchor: { ...StyleSheet.absoluteFill, alignItems: 'flex-end', justifyContent: 'flex-end', padding: QUICK_ADD_MARGIN },
  fab: { width: QUICK_ADD_SIZE, height: QUICK_ADD_SIZE, borderRadius: QUICK_ADD_SIZE / 2 },
  clip: { flex: 1, borderRadius: QUICK_ADD_SIZE / 2, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  plus: { fontSize: 34, lineHeight: 40, fontWeight: '500' },
  list: { gap: Spacing.two, paddingBottom: Spacing.two },
  more: { marginTop: Spacing.three, marginBottom: Spacing.two },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
    minHeight: 52,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
    borderRadius: Radius.md,
    borderWidth: 1,
  },
  text: { flex: 1 },
});
