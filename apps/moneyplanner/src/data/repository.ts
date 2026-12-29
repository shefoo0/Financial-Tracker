// The storage contract. Owned by the lead. Implementations:
//   src/data/sqlite/sqlite-repository.ts  (on the phone)
//   src/data/memory/memory-repository.ts  (tests and the web preview)
import type {
  CategoryRuleRecord,
  Account,
  Budget,
  CategoryGroup,
  Goal,
  GoalMove,
  PeriodNote,
  BalanceSnapshot,
  Category,
  Cheque,
  Debt,
  DebtOverride,
  DebtPayment,
  ImportRecord,
  ImportTemplate,
  ISODate,
  OccurrenceOverride,
  RecurringItem,
  Settings,
  StatementMatch,
  Transaction,
} from '@/types';

export const BACKUP_FORMAT = 'moneyplanner-backup';
/**
 * 2 adds debts, debt payments, debt overrides and cheques. Version 1 files still restore (those lists empty).
 * 3 adds money accounts, and the account / card of items, recurring items, imports and import layouts. Version 1
 * and 2 files still restore, with only the main account.
 * 4 adds the budget: category groups, budget rows, goals and their moves, period notes (and a category's group and
 * rollover). Older files still restore, with the default groups and no budget rows, goals or notes.
 */
export const BACKUP_VERSION = 4;

/** Everything the user has entered. Written to and read from backup files. */
export interface BackupData {
  format: typeof BACKUP_FORMAT;
  version: number;
  exportedAt: string;
  settings: Settings;
  categories: Category[];
  recurring: RecurringItem[];
  overrides: OccurrenceOverride[];
  transactions: Transaction[];
  debts: Debt[];
  debtPayments: DebtPayment[];
  debtOverrides: DebtOverride[];
  cheques: Cheque[];
  /** Statement import (milestone 3). Optional: backups made before it restore fine (these lists stay empty). */
  imports?: ImportRecord[];
  importTemplates?: ImportTemplate[];
  categoryRules?: CategoryRuleRecord[];
  /** Balance history anchors. Optional: older backups restore with none. */
  balanceSnapshots?: BalanceSnapshot[];
  /** Money accounts besides the main one (milestone 3b). Optional: older backups restore with only the main account. */
  accounts?: Account[];
  /** Budget (version 4). Optional: older backups restore with the default groups and nothing else. */
  categoryGroups?: CategoryGroup[];
  budgets?: Budget[];
  goals?: Goal[];
  goalMoves?: GoalMove[];
  /** Statement rows linked to records. Optional: older backups restore with none. */
  matches?: StatementMatch[];
  periodNotes?: PeriodNote[];
}

/** Changes to several kinds of records that belong together. */
export interface WriteSet {
  transactions?: Transaction[];
  debtPayments?: DebtPayment[];
  cheques?: Cheque[];
  overrides?: OccurrenceOverride[];
  debtOverrides?: DebtOverride[];
  debts?: Debt[];
  matches?: StatementMatch[];
  /** Known balances that move with the records. */
  accounts?: Account[];
  settings?: Partial<Settings>;
  balanceSnapshots?: BalanceSnapshot[];
  /** Ids to delete. */
  remove?: { transactions?: string[]; debtPayments?: string[]; overrides?: string[]; debtOverrides?: string[]; matches?: string[] };
}

export interface Repository {
  /** Creates tables and default rows if needed. Safe to call more than once. */
  init(): Promise<void>;

  getSettings(): Promise<Settings>;
  /** Merges the patch into the stored settings and returns the result. */
  updateSettings(patch: Partial<Settings>): Promise<Settings>;

  listCategories(): Promise<Category[]>;
  upsertCategory(category: Category): Promise<void>;
  /** Archives a category in use (so old items keep their label); deletes it otherwise. */
  removeCategory(id: string): Promise<void>;

  /** Bank and cash accounts besides the main one, in their order (archived ones included). */
  listAccounts(): Promise<Account[]>;
  upsertAccount(account: Account): Promise<void>;
  /** Archives an account that items still use (they keep their account); deletes it otherwise. */
  removeAccount(id: string): Promise<void>;

  listRecurring(): Promise<RecurringItem[]>;
  upsertRecurring(item: RecurringItem): Promise<void>;
  /** Also deletes the item's overrides. */
  deleteRecurring(id: string): Promise<void>;

  listOverrides(recurringId?: string): Promise<OccurrenceOverride[]>;
  /** One override per (recurringId, originalDate): upserting replaces it. */
  upsertOverride(override: OccurrenceOverride): Promise<void>;
  deleteOverride(id: string): Promise<void>;

  /** Inclusive date range; both ends optional. Sorted by date, then id. */
  listTransactions(range?: { from?: ISODate; to?: ISODate }): Promise<Transaction[]>;
  upsertTransaction(t: Transaction): Promise<void>;
  deleteTransaction(id: string): Promise<void>;
  /** Saves many transactions in one transaction (an import saves its rows all or nothing). */
  upsertTransactions(list: Transaction[]): Promise<void>;

  /** Archived debts included; screens filter. */
  listDebts(): Promise<Debt[]>;
  upsertDebt(debt: Debt): Promise<void>;
  /** Also deletes the debt's payments and overrides, and unlinks plans that point at a deleted card. */
  deleteDebt(id: string): Promise<void>;
  /** Sorted by date, then id. */
  listDebtPayments(debtId?: string): Promise<DebtPayment[]>;
  upsertDebtPayment(payment: DebtPayment): Promise<void>;
  deleteDebtPayment(id: string): Promise<void>;
  listDebtOverrides(debtId?: string): Promise<DebtOverride[]>;
  /** One override per (debtId, originalDate): upserting replaces it. */
  upsertDebtOverride(override: DebtOverride): Promise<void>;
  deleteDebtOverride(id: string): Promise<void>;

  /** Sorted by date, then id. */
  listCheques(): Promise<Cheque[]>;
  /** Saves one or more cheques in one transaction (the series helper saves several). */
  upsertCheques(cheques: Cheque[]): Promise<void>;
  deleteCheque(id: string): Promise<void>;

  /** Saves an import's transactions, its record and (optionally) its column template in ONE transaction. Safe to repeat with the same ids. */
  /** Imported rows, card payments logged from the statement, the import record and the column template, all or nothing. */
  saveImportBatch(batch: { transactions: Transaction[]; debtPayments?: DebtPayment[]; importRecord: ImportRecord; template?: ImportTemplate | null; writes?: WriteSet }): Promise<void>;
  /** Saves and removes everything in the set in ONE transaction. */
  applyWrites(writes: WriteSet): Promise<void>;
  /** Statement rows linked to records, oldest first. */
  listMatches(): Promise<StatementMatch[]>;
  /** Finished imports, oldest first. */
  listImports(): Promise<ImportRecord[]>;
  addImport(record: ImportRecord): Promise<void>;
  getImportTemplate(sourceName: string): Promise<ImportTemplate | null>;
  /** One template per source name: saving replaces it. */
  saveImportTemplate(template: ImportTemplate): Promise<void>;
  /** Oldest first. */
  listCategoryRules(): Promise<CategoryRuleRecord[]>;
  /** One rule per pattern (case-insensitive): saving a pattern again replaces the old rule. */
  upsertCategoryRule(rule: CategoryRuleRecord): Promise<void>;
  deleteCategoryRule(id: string): Promise<void>;

  /** Sorted by date. */
  listBalanceSnapshots(): Promise<BalanceSnapshot[]>;
  /** One snapshot per date: saving a date again replaces its balance. */
  upsertBalanceSnapshot(snapshot: BalanceSnapshot): Promise<void>;

  // ---- Budget (schema v7) ----
  /** In their order. Starts with the four default groups. */
  listCategoryGroups(): Promise<CategoryGroup[]>;
  upsertCategoryGroup(group: CategoryGroup): Promise<void>;
  /** Deletes the group; its categories go back to the group the engine gives them (groupId null). */
  removeCategoryGroup(id: string): Promise<void>;
  /** Sorted by category id, then period start. */
  listBudgets(): Promise<Budget[]>;
  /** One row per (categoryId, periodStart): setting it again replaces the amount. */
  setBudget(budget: Budget): Promise<void>;
  deleteBudget(categoryId: string, periodStart: ISODate): Promise<void>;
  /** In their order (archived ones included). */
  listGoals(): Promise<Goal[]>;
  upsertGoal(goal: Goal): Promise<void>;
  /** Also deletes the goal's moves. */
  deleteGoal(id: string): Promise<void>;
  /** Sorted by date, then id. */
  listGoalMoves(goalId?: string): Promise<GoalMove[]>;
  upsertGoalMove(move: GoalMove): Promise<void>;
  deleteGoalMove(id: string): Promise<void>;
  /** Sorted by period start. */
  listPeriodNotes(): Promise<PeriodNote[]>;
  /** One note per period: saving replaces it, and empty (or blank) text deletes it. */
  setPeriodNote(note: PeriodNote): Promise<void>;

  exportAll(): Promise<BackupData>;
  /** Replaces ALL data with the backup, in one transaction (all or nothing). */
  importAll(data: BackupData): Promise<void>;
  /** Removes all data and restores defaults (onboarded = false). */
  deleteAll(): Promise<void>;
  /** Waits for queued writes, then closes the database. Used when switching or
   * deleting a profile. The repository must not be used afterwards. */
  close(): Promise<void>;
}
