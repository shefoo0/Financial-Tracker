import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Alert, View } from 'react-native';

import { Button, EmptyState, Screen, Sheet } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { useData, usePlanInput } from '@/data/DataProvider';
import { useProfiles } from '@/data/profiles/ProfileProvider';
import { AlertsSheet, BalanceSheet, PaydaySheet, RemindersSheet, SpendingSheet } from '@/features/edit';
import { ErrorScreen, LoadingScreen } from '@/features/dashboard/Parts';
import { useDashboardModel } from '@/features/dashboard/useDashboardModel';
import { MAIN_WHERE, placeOf, whereOptions, type Where } from '@/features/accounts/where';
import { AdCard } from '@/features/ads/AdCard';
import { HomeCards } from '@/features/home/HomeCards';
import { HomeHello, HomeHero } from '@/features/home/HomeHero';
import type { HomeCtx, SheetKey } from '@/features/home/ctx';
import { useHomeTips } from '@/features/home/tips';
import { ArrivedCard } from '@/features/payday/ArrivedCard';
import { askInBalance } from '@/features/payday/askInBalance';
import { markPaid } from '@/features/payday/markPaid';
import { incomeArrived, incomeNotYet } from '@/features/payday/waiting';
import { askCleared } from '@/features/payday/delayed';
import { UndoBar } from '@/features/payday/UndoBar';
import { useQuickAdd } from '@/features/quickadd/QuickAdd';
import type { UpcomingItem } from '@/features/dashboard/upcoming';
import { haptic } from '@/lib/haptics';
import { newId } from '@/lib/id';
import { formatMoney } from '@/lib/money';
import { usePro } from '@/lib/pro';
import type { PlanInput } from '@/types';

export default function Dashboard() {
  const { data, loading, error, reload } = usePlanInput();
  if (error && !data) return <ErrorScreen onRetry={reload} />;
  if (!data) return loading ? <LoadingScreen layout="home" /> : <ErrorScreen onRetry={reload} />;
  return <DashboardBody input={data} />;
}

function greeting(hour: number): string {
  return hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';
}

function DashboardBody({ input }: { input: PlanInput }) {
  const router = useRouter();
  // The home-screen widget's "Add a cost" opens moneyplanner:///?quickAdd=1: open quick add, then forget it.
  const { quickAdd } = useLocalSearchParams<{ quickAdd?: string }>();
  const { open: openQuickAdd } = useQuickAdd();
  useEffect(() => {
    if (quickAdd !== '1') return;
    openQuickAdd();
    router.setParams({ quickAdd: undefined });
  }, [quickAdd, openQuickAdd, router]);
  const { isPro } = usePro();
  const { active, profiles } = useProfiles();
  const model = useDashboardModel(input);
  const { todayStr, empty } = model;
  const [sheet, setSheet] = useState<SheetKey | null>(null);
  const tips = useHomeTips(input.settings, !empty);
  const { repo, bump } = useData();
  const [undo, setUndo] = useState<{ message: string; run: () => Promise<void> } | null>(null);
  const dismissUndo = useCallback(() => setUndo(null), []);
  const { currency } = input.settings;
  const money = (v: number) => formatMoney(v, currency);

  // A debt can be paid from any of the user's accounts: ask when there is more than one.
  const payFrom = whereOptions({ mainName: input.settings.mainAccountName ?? 'Main account', accounts: input.accounts ?? [], debts: [], isPro, current: MAIN_WHERE });
  const [paying, setPaying] = useState<UpcomingItem | null>(null);
  const onPaidFrom = (u: UpcomingItem, where: Where) => {
    setPaying(null);
    if (u.markPaid.kind !== 'debt') return;
    const { accountId } = placeOf(where);
    const from = { ...u, markPaid: { ...u.markPaid, ...(accountId ? { accountId } : {}) } };
    askInBalance(input, { title: u.title, kind: u.kind, date: u.date, accountId }, todayStr, (inBalance) => void pay(from, inBalance));
  };
  const onPaid = (u: UpcomingItem) => {
    const what = u.markPaid;
    const item = what.kind === 'recurring' ? input.recurring.find((r) => r.id === what.recurringId) : what.kind === 'planned' ? input.transactions.find((t) => t.id === what.transactionId) : undefined;
    if (item && 'transferId' in item && item.transferId) return void pay(u, false);
    const cheque = what.kind === 'cheque' ? input.cheques.find((x) => x.id === what.chequeId) : undefined;
    if (cheque) return askCleared(cheque, input.settings.startingBalanceDate, todayStr, (inBalance) => void pay(u, inBalance));
    if (what.kind === 'debt' && payFrom.length > 1) return setPaying(u);
    askInBalance(input, { title: u.title, kind: u.kind, date: u.date, accountId: item?.accountId, cardId: item?.cardId }, todayStr, (inBalance) => void pay(u, inBalance));
  };
  const pay = async (u: UpcomingItem, inBalance: boolean) => {
    try {
      const run = await markPaid(repo, input, u.markPaid, todayStr, undefined, inBalance);
      if (run) haptic.tap();
      if (run) setUndo({ message: `${u.title} marked as ${u.kind === 'income' ? 'received' : u.markPaid.kind === 'cheque' ? 'cleared' : 'paid'}`, run });
    } catch {
      Alert.alert("Couldn't save", 'The payment was not recorded. Please try again.');
    } finally {
      bump();
    }
  };
  const answer = async (save: () => Promise<{ message: string; run: () => Promise<void> }>) => {
    try {
      const done = await save();
      haptic.tap();
      setUndo(done);
    } catch {
      Alert.alert("Couldn't save", 'Your answer was not saved. Please try again.');
    } finally {
      bump();
    }
  };
  const reminders = input.settings.billReminders;
  const toggleReminder = async (u: UpcomingItem) => {
    const muted = reminders.muted.includes(u.refId) ? reminders.muted.filter((x) => x !== u.refId) : [...reminders.muted, u.refId];
    try {
      await repo.updateSettings({ billReminders: { ...reminders, muted } });
    } catch {
      Alert.alert("Couldn't save", 'The reminder was not changed. Please try again.');
    } finally {
      bump();
    }
  };
  const onUndo = async () => {
    const u = undo;
    setUndo(null);
    if (!u) return;
    try {
      await u.run();
    } catch {
      Alert.alert("Couldn't undo", 'The change was not reversed. Please try again.');
    } finally {
      bump();
    }
  };

  // With one profile the name says nothing new.
  const hello = `${greeting(new Date().getHours())}${profiles.length > 1 ? `, ${active.name}` : ''}`;

  if (empty) {
    return (
      <Screen testID="dashboard-screen" hero={<HomeHello hello={hello} />}>
        <EmptyState
          title="Welcome to Money Planner"
          message="Add your salary and your regular costs, and this screen shows how much is free each month and whether your balance will hold up."
          action={
            <View style={{ gap: Spacing.two, alignSelf: 'stretch' }}>
              <Button label="Add your salary" onPress={() => router.push('/recurring/new?kind=income')} testID="dashboard-add-salary" />
              <Button label="Add a cost" variant="secondary" onPress={() => router.push('/recurring/new?kind=cost')} testID="dashboard-add-cost" />
            </View>
          }
        />
        <AdCard />
      </Screen>
    );
  }

  const closeSheet = () => setSheet(null);
  const ctx: HomeCtx = {
    input,
    model,
    money,
    onPaid,
    toggleReminder,
    openSheet: (key) => {
      if (key === 'balance' && tips.balance) tips.dismiss('edit-balance');
      setSheet(key);
    },
    balanceTip: tips.balance,
    dismissTip: tips.dismiss,
  };

  return (
    <View style={{ flex: 1 }}>
      <Screen
        testID="dashboard-screen"
        hero={<HomeHero hello={hello} input={input} fc={model.fc} today={todayStr} onExplain={() => setSheet('payday')} />}>
        <ArrivedCard
          waiting={input.waiting ?? []}
          currency={currency}
          onYes={(w, inBalance) => void answer(async () => ({ message: `${w.name} marked as received`, run: await incomeArrived(repo, input, w, todayStr, newId, inBalance) }))}
          onNotYet={(w) => void answer(async () => ({ message: `OK, asking about ${w.name} again tomorrow`, run: await incomeNotYet(repo, w, todayStr, newId) }))}
        />
        <HomeCards ctx={ctx} editHomeTip={tips.editHome} />
      </Screen>
      {undo ? <UndoBar message={undo.message} onUndo={onUndo} onDismiss={dismissUndo} /> : null}
      <Sheet visible={paying != null} onClose={() => setPaying(null)} title="Paid from which account?" testID="paid-from-sheet">
        <View style={{ gap: Spacing.two }}>
          {payFrom.map((o, i) => (
            <Button key={o.value} label={o.label} variant="secondary" onPress={() => paying && onPaidFrom(paying, o.value)} testID={`paid-from-${i}`} />
          ))}
        </View>
      </Sheet>
      <BalanceSheet visible={sheet === 'balance'} onClose={closeSheet} />
      <PaydaySheet visible={sheet === 'payday'} onClose={closeSheet} />
      <RemindersSheet visible={sheet === 'reminders'} onClose={closeSheet} />
      <AlertsSheet visible={sheet === 'alerts'} onClose={closeSheet} />
      <SpendingSheet visible={sheet === 'spending'} onClose={closeSheet} />
    </View>
  );
}
