// The edit-in-place sheets. Each is `({ visible, onClose })`, saves instantly (no Save button) and is built from the
// one-editor-per-setting components in ./editors.
import { View } from 'react-native';

import { HeroAmount, Sheet, T } from '@/components/ui';
import { lookOf, Radius, Spacing } from '@/constants/theme';
import { usePlanInputIfAny } from '@/data/DataProvider';
import { periodBudget } from '@/engine';
import { AlertsSettings, BillRemindersEditor } from '@/features/alerts/AlertsSettings';
import { AppearanceSetting } from '@/features/profiles/AppearanceSetting';
import { useToday } from '@/features/dashboard/useToday';
import { PaydayDetails } from '@/features/payday/PaydayDetails';
import { LookScope } from '@/hooks/use-look';
import { useTheme } from '@/hooks/use-theme';
import { formatMoney } from '@/lib/money';
import { usePro } from '@/lib/pro';
import type { Settings } from '@/types';
import { BalanceEditor, BudgetPeriodEditor, BufferEditor, LookEditor, SafeAfterBudgetsEditor, ChartRangeEditor, CurrencyEditor, PaydayEditor, SpendingPeriodEditor } from './editors';
import { SheetBody } from './SheetBody';
import { AccountBreakdown } from '@/features/accounts/AccountBreakdown';

export interface EditSheetProps {
  visible: boolean;
  onClose: () => void;
}

export function BalanceSheet({ visible, onClose }: EditSheetProps) {
  return (
    <Sheet visible={visible} onClose={onClose} title="Balance card" testID="balance-sheet">
      <SheetBody>
        {(s) => (
          <>
            <AccountBreakdown onNavigate={onClose} />
            <BalanceEditor settings={s} />
            <BufferEditor settings={s} />
            <ChartRangeEditor settings={s} />
          </>
        )}
      </SheetBody>
    </Sheet>
  );
}

/** How "Safe to spend" adds up, and the payday it counts to. */
export function PaydaySheet({ visible, onClose }: EditSheetProps) {
  const input = usePlanInputIfAny()?.data;
  const today = useToday();
  return (
    <Sheet visible={visible} onClose={onClose} title="How it adds up" testID="payday-sheet">
      <SheetBody>
        {(s) => (
          <>
            {input ? <PaydayDetails input={input} today={today} /> : null}
            {input && (s.safeAfterBudgets || periodBudget(input, today).categories.length > 0) ? <SafeAfterBudgetsEditor settings={s} testID="payday-safe-after-budgets" /> : null}
            <PaydayEditor settings={s} />
          </>
        )}
      </SheetBody>
    </Sheet>
  );
}

export function RemindersSheet({ visible, onClose }: EditSheetProps) {
  return (
    <Sheet visible={visible} onClose={onClose} title="Bill reminders" testID="reminders-sheet">
      <SheetBody>{(s) => <BillRemindersEditor settings={s} />}</SheetBody>
    </Sheet>
  );
}

/** Phone notifications and alert levels; `withReminders` adds the bill reminders (used by Settings -> Notifications). */
export function AlertsSheet({ visible, onClose, withReminders = false }: EditSheetProps & { withReminders?: boolean }) {
  return (
    <Sheet visible={visible} onClose={onClose} title={withReminders ? 'Notifications' : 'Alerts'} testID="alerts-sheet">
      <SheetBody>{(s) => <AlertsSettings settings={s} withReminders={withReminders} />}</SheetBody>
    </Sheet>
  );
}

export function SpendingSheet({ visible, onClose }: EditSheetProps) {
  return (
    <Sheet visible={visible} onClose={onClose} title="Spending by category" testID="spending-sheet">
      <SheetBody>{(s) => <SpendingPeriodEditor settings={s} />}</SheetBody>
    </Sheet>
  );
}

/** The top of Home in miniature, in the chosen colour. */
function LookPreview({ settings }: { settings: Settings }) {
  const { isPro } = usePro();
  return (
    <LookScope look={lookOf(settings.look, isPro)}>
      <PreviewField settings={settings} />
    </LookScope>
  );
}

function PreviewField({ settings }: { settings: Settings }) {
  const c = useTheme();
  return (
    <View
      testID="appearance-preview"
      accessible
      accessibilityLabel={`Preview of the app colour: ${formatMoney(settings.startingBalance, settings.currency)}`}
      style={{ backgroundColor: c.field, borderRadius: Radius.lg, borderWidth: 1, borderColor: c.field === c.background ? c.border : c.field, padding: 20 }}>
      <T variant="label" style={{ color: c.fieldSub }}>
        Balance today
      </T>
      <HeroAmount fils={settings.startingBalance} currency={settings.currency} size={36} />
      <View style={{ height: 10, borderRadius: 5, backgroundColor: c.fieldFill, marginTop: Spacing.two }}>
        <View style={{ height: 10, borderRadius: 5, width: '55%', backgroundColor: c.fieldLine }} />
      </View>
    </View>
  );
}

export function AppearanceSheet({ visible, onClose }: EditSheetProps) {
  return (
    <Sheet visible={visible} onClose={onClose} title="Appearance" testID="appearance-sheet">
      <SheetBody>
        {(s) => (
          <>
            <LookPreview settings={s} />
            <View style={{ gap: Spacing.one }}>
              <T variant="label">Mode</T>
              <AppearanceSetting testID="settings-appearance" />
            </View>
            <LookEditor settings={s} onLocked={onClose} />
          </>
        )}
      </SheetBody>
    </Sheet>
  );
}

export function MoneySheet({ visible, onClose }: EditSheetProps) {
  return (
    <Sheet visible={visible} onClose={onClose} title="Money" testID="money-sheet">
      <SheetBody>
        {(s) => (
          <>
            <CurrencyEditor settings={s} />
            <PaydayEditor settings={s} />
            <BudgetPeriodEditor settings={s} />
            <BalanceEditor settings={s} />
            <BufferEditor settings={s} />
          </>
        )}
      </SheetBody>
    </Sheet>
  );
}
