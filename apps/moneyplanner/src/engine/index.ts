// The planning engine: pure TypeScript on 'YYYY-MM-DD' strings and integer fils.
// No React, no storage, no Date objects in outputs.
export { expandRecurring, occurrencesInRange, monthlyEquivalent, salaryOf, stillRunning } from './recurring';
export { UNCATEGORIZED, forecast, monthSummary, yearSummary } from './forecast';
export { balanceHistory } from './history';
export type { HistoryDay } from './history';
export { categoryLimits, monthBalances } from './limits';
export type { CategoryLimitRow, MonthBalances } from './limits';
export { debtSchedule, planInstalments, debtProgress, remainingOf, allDebtPayments, debtOutflows } from './debts/schedule';
export type { DebtScheduledPayment } from './debts/schedule';
export { chequeDay, chequeOutflows, chequesInRange, isHeld } from './debts/cheques';
export { cardStatement, currentDueMonth } from './debts/statement';
export type { CardStatement } from './debts/statement';
export { debtStats } from './debts/stats';
export type { DebtStats, DebtStatsItem } from './debts/stats';
export { buildAlerts, alertId, ALERT_DAYS } from './alerts';
export { weekView, weekStart, latestWeek, weekToShow } from './week';
export type { WeekView } from './week';
export { paydayView } from './payday';
export type { PaydayView, PaydayItem } from './payday';
export { periodsWithData, periodForKey, buildReport, budgetReport, sampleReport, sampleInput } from './reports';
export type {
  BudgetReport,
  BudgetReportRow,
  CashFlow,
  Comparison,
  DebtsSection,
  Delta,
  KeyFigures,
  MonthResult,
  QuarterColumn,
  Report,
  ReportKind,
  ReportPeriod,
  ReportRow,
  ReportSummary,
} from './reports';
export { accountOf, cardOf, isTransfer, cashAccounts, startOf } from './accounts';
export { accountBalances, accountBalanceAt, cardsOwed, totalBalanceAt } from './balances';
export { cardsWithPurchases } from './forecast';
export { cardPurchases, skipIdOf, standsForDue, statementDateFor } from './debts/schedule';
export {
  budgetAlerts,
  budgetAmount,
  categoryHistory,
  budgetPeriodFor,
  carriedInto,
  emergencyTarget,
  EVERYDAY_GROUP,
  goalProgress,
  goalsThisPeriod,
  goalAskInPeriod,
  goalSetAside,
  groupOf,
  paceStatus,
  periodBudget,
  periodMonth,
  periodProgress,
  periodStartDay,
  roundUpTo50,
  shiftPeriod,
  suggestBudget,
} from './budget';
export type { BudgetPeriod, BudgetSuggestion, CategoryBudget, CategoryHistoryPoint, GoalProgress, GoalSetAside, GroupBudget, PaceStatus, PeriodBudget } from './budget';
