// The add sheet, opened by "Add" in the tab bar: "Add a cost" on a number pad first (budget B3), then the other
// things you can add. A saved cost shows a snackbar with what is left in its budget, and Undo.
import { useRouter } from 'expo-router';
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ComponentProps, type ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { IconBadge, Sheet, T } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { usePlanInputIfAny, useRepoMutation } from '@/data/DataProvider';
import { useToday } from '@/features/dashboard/useToday';
import { saveOneTime } from '@/features/payday/early';
import { UndoBar } from '@/features/payday/UndoBar';
import { useTheme } from '@/hooks/use-theme';
import { today } from '@/lib/dates';
import { usePro } from '@/lib/pro';

import { loadLastChoice, QUICK_ADD_DEFAULT, saveLastChoice } from './lastChoice';
import { QuickCost } from './QuickCost';
import { haptic } from '@/lib/haptics';
import type { Transaction } from '@/types';

interface QuickAdd {
  open: () => void;
  /** The date new items start on while Month shows another month; undefined = today. */
  setDate: (date: string | undefined) => void;
}
const QuickAddContext = createContext<QuickAdd>({ open: () => undefined, setDate: () => undefined });

/** Opens the add sheet from any tab. */
export const useQuickAdd = () => useContext(QuickAddContext);

/** Holds the add sheet and its Undo message for everything inside it (the tabs). */
export function QuickAddHost({ children }: { children: ReactNode }) {
  const c = useTheme();
  const router = useRouter();
  const { isPro } = usePro();
  const input = usePlanInputIfAny()?.data;
  const [open, setOpen] = useState(false);
  const today = useToday();
  const [undo, setUndo] = useState<{ id: string; message: string } | null>(null);
  const dismissUndo = useCallback(() => setUndo(null), []);

  const [defaultDate, setDate] = useState<string | undefined>(undefined);
  const api = useMemo(() => ({ open: () => setOpen(true), setDate }), []);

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
    <QuickAddContext.Provider value={api}>
      {children}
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
                { backgroundColor: pressed || o.id === last ? c.backgroundSelected : c.soft },
              ]}>
              <IconBadge glyph={o.glyph} color={o.color} size={36} />
              <View style={styles.text}>
                <T variant="label" numberOfLines={2}>
                  {o.title}
                </T>
                <T variant="caption" tone="secondary" numberOfLines={2}>
                  {o.text}
                </T>
              </View>
            </Pressable>
          ))}
        </View>
      </Sheet>
      {undo ? <QuickUndo id={undo.id} message={undo.message} onDone={dismissUndo} /> : null}
    </QuickAddContext.Provider>
  );
}

// The writes live in children that render only with plan data, so the sheet also works outside <DataProvider>.
function SavingQuickCost({ onSaved, ...props }: Omit<ComponentProps<typeof QuickCost>, 'onSave'> & { onSaved: (id: string, message: string) => void }) {
  const saveItem = useRepoMutation((r, t: Transaction) => saveOneTime(r, t, null, today()));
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
  const deleteItem = useRepoMutation(async (r, itemId: string) => saveOneTime(r, null, (await r.listTransactions()).find((t) => t.id === itemId) ?? null, today()));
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
  list: { gap: Spacing.two, paddingBottom: Spacing.two },
  more: { marginTop: Spacing.three, marginBottom: Spacing.two },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
    minHeight: 52,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
    borderRadius: 20,
  },
  text: { flex: 1 },
});
