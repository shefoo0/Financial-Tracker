// In-memory repository: same behaviour as SQLite. Used by tests and the web preview.
import { defaultSettings, DEFAULT_CATEGORIES, DEFAULT_GROUPS } from '@/data/defaults';
import { BACKUP_FORMAT, BACKUP_VERSION, type BackupData, type Repository } from '@/data/repository';
import { applySettingsPatch, keepDeviceLocal, settingsFromStored } from '@/data/settingsSchema';
import type {
  Account,
  Budget,
  Category,
  CategoryGroup,
  Goal,
  GoalMove,
  PeriodNote,
  BalanceSnapshot,
  CategoryRuleRecord,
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

const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v));

function byDateThenId<T extends { date: string; id: string }>(a: T, b: T): number {
  if (a.date !== b.date) return a.date < b.date ? -1 : 1;
  return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
}

function upsertById<T extends { id: string }>(list: T[], item: T): void {
  const i = list.findIndex((x) => x.id === item.id);
  if (i >= 0) list[i] = item;
  else list.push(item);
}

const samePattern = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();

/** One rule per pattern (ignoring case): the new rule replaces any other with the same pattern. */
function putRule(list: CategoryRuleRecord[], rule: CategoryRuleRecord): CategoryRuleRecord[] {
  const rest = list.filter((x) => x.id === rule.id || !samePattern(x.pattern, rule.pattern));
  upsertById(rest, rule);
  return rest;
}

/** Like SQLite: a category's group and rollover start are absent when null, and its rollover when 'off'. */
function normCategory(c: Category): Category {
  const { groupId, rollover, rolloverSince, ...rest } = c;
  return {
    ...rest,
    ...(groupId != null ? { groupId } : {}),
    ...(rollover != null && rollover !== 'off' ? { rollover } : {}),
    ...(rolloverSince != null ? { rolloverSince } : {}),
  };
}

const byBudgetKey = (a: Budget, b: Budget) =>
  a.categoryId < b.categoryId ? -1 : a.categoryId > b.categoryId ? 1 : a.periodStart < b.periodStart ? -1 : a.periodStart > b.periodStart ? 1 : 0;

/** Like SQLite: a goal's account is absent when null. */
function normGoal(g: Goal): Goal {
  const { accountId, ...rest } = g;
  return { ...rest, ...(accountId != null ? { accountId } : {}) };
}

const bySortThenId = (a: { sort: number; id: string }, b: { sort: number; id: string }) => a.sort - b.sort || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);

export function createMemoryRepository(seed?: Partial<BackupData>): Repository {
  let settings: Settings = defaultSettings();
  let categories: Category[] = clone(DEFAULT_CATEGORIES);
  let recurring: RecurringItem[] = [];
  let overrides: OccurrenceOverride[] = [];
  let transactions: Transaction[] = [];
  let debts: Debt[] = [];
  let debtPayments: DebtPayment[] = [];
  let debtOverrides: DebtOverride[] = [];
  let cheques: Cheque[] = [];
  let imports: ImportRecord[] = [];
  let importTemplates: ImportTemplate[] = [];
  let categoryRules: CategoryRuleRecord[] = [];
  let balanceSnapshots: BalanceSnapshot[] = [];
  let accounts: Account[] = [];
  let categoryGroups: CategoryGroup[] = clone(DEFAULT_GROUPS);
  let budgets: Budget[] = [];
  let goals: Goal[] = [];
  let goalMoves: GoalMove[] = [];
  let matches: StatementMatch[] = [];
  let periodNotes: PeriodNote[] = [];
  let initialised = false;

  function reset() {
    settings = defaultSettings();
    categories = clone(DEFAULT_CATEGORIES);
    recurring = [];
    overrides = [];
    transactions = [];
    debts = [];
    debtPayments = [];
    debtOverrides = [];
    cheques = [];
    imports = [];
    importTemplates = [];
    categoryRules = [];
    balanceSnapshots = [];
    accounts = [];
    categoryGroups = clone(DEFAULT_GROUPS);
    budgets = [];
    goals = [];
    goalMoves = [];
    matches = [];
    periodNotes = [];
  }

  /** `base` with the patch applied, checked by the settings schema (nested objects merged with the defaults). */
  const mergeSettings = (base: Settings, patch: Partial<Settings>): Settings => applySettingsPatch(base, clone(patch));

  function replaceAll(d: Partial<BackupData>) {
    reset();
    if (d.settings) settings = settingsFromStored(d.settings);
    if (d.categories) categories = clone(d.categories).map(normCategory);
    if (d.recurring) recurring = clone(d.recurring);
    if (d.overrides) overrides = clone(d.overrides);
    if (d.transactions) transactions = clone(d.transactions);
    if (d.debts) debts = clone(d.debts);
    if (d.debtPayments) debtPayments = clone(d.debtPayments);
    if (d.debtOverrides) debtOverrides = clone(d.debtOverrides);
    if (d.cheques) cheques = clone(d.cheques);
    if (d.imports) imports = clone(d.imports);
    if (d.importTemplates) importTemplates = clone(d.importTemplates);
    if (d.balanceSnapshots) balanceSnapshots = clone(d.balanceSnapshots);
    if (d.accounts) accounts = clone(d.accounts);
    if (d.categoryGroups) categoryGroups = clone(d.categoryGroups);
    if (d.budgets) budgets = clone(d.budgets);
    if (d.goals) goals = clone(d.goals).map(normGoal);
    if (d.goalMoves) goalMoves = clone(d.goalMoves);
    if (d.matches) matches = clone(d.matches);
    if (d.periodNotes) periodNotes = clone(d.periodNotes).filter((n) => n.text.trim() !== '');
    if (d.categoryRules) categoryRules = clone(d.categoryRules).reduce<CategoryRuleRecord[]>((all, r) => putRule(all, r), []);
  }

  return {
    async close() {
      // Memory keeps its data; nothing to release.
    },
    async init() {
      if (initialised) return;
      initialised = true;
      if (seed) replaceAll(seed);
    },

    async getSettings() {
      return clone(settings);
    },
    async updateSettings(patch) {
      settings = mergeSettings(settings, patch);
      return clone(settings);
    },

    async listCategories() {
      return clone([...categories].sort((a, b) => a.sort - b.sort || (a.id < b.id ? -1 : 1)));
    },
    async upsertCategory(category) {
      upsertById(categories, normCategory(clone(category)));
    },
    async removeCategory(id) {
      const used = recurring.some((r) => r.categoryId === id) || transactions.some((t) => t.categoryId === id);
      if (used) {
        categories = categories.map((c) => (c.id === id ? { ...c, archived: true } : c));
      } else {
        categories = categories.filter((c) => c.id !== id);
        budgets = budgets.filter((b) => b.categoryId !== id);
      }
    },

    async listAccounts() {
      return clone(accounts).sort(bySortThenId);
    },
    async upsertAccount(account) {
      upsertById(accounts, clone(account));
    },
    async removeAccount(id) {
      const used = recurring.some((r) => r.accountId === id) || transactions.some((t) => t.accountId === id) || debtPayments.some((p) => p.accountId === id) || cheques.some((c) => c.accountId === id) || overrides.some((o) => o.accountId === id);
      if (used) accounts = accounts.map((a) => (a.id === id ? { ...a, archived: true } : a));
      else accounts = accounts.filter((a) => a.id !== id);
    },

    async listRecurring() {
      return clone(recurring);
    },
    async upsertRecurring(item) {
      upsertById(recurring, clone(item));
    },
    async deleteRecurring(id) {
      recurring = recurring.filter((r) => r.id !== id);
      overrides = overrides.filter((o) => o.recurringId !== id);
    },

    async listOverrides(recurringId) {
      return clone(recurringId === undefined ? overrides : overrides.filter((o) => o.recurringId === recurringId));
    },
    async upsertOverride(o) {
      // Another row for the same occurrence is dropped; a row with the same id is replaced in place.
      overrides = overrides.filter(
        (x) => x.id === o.id || !(x.recurringId === o.recurringId && x.originalDate === o.originalDate),
      );
      upsertById(overrides, clone(o));
    },
    async deleteOverride(id) {
      overrides = overrides.filter((o) => o.id !== id);
    },

    async listTransactions(range?: { from?: ISODate; to?: ISODate }) {
      const from = range?.from;
      const to = range?.to;
      return clone(
        transactions.filter((t) => (!from || t.date >= from) && (!to || t.date <= to)).sort(byDateThenId),
      );
    },
    async upsertTransaction(t) {
      upsertById(transactions, clone(t));
    },
    async deleteTransaction(id) {
      transactions = transactions.filter((t) => t.id !== id);
    },
    async upsertTransactions(list) {
      for (const t of clone(list)) upsertById(transactions, t);
    },

    async listDebts() {
      return clone(debts);
    },
    async upsertDebt(d) {
      upsertById(debts, clone(d));
    },
    async deleteDebt(id) {
      debts = debts
        .filter((d) => d.id !== id)
        .map((d) => (d.type === 'plan' && d.cardId === id ? { ...d, cardId: null } : d));
      debtPayments = debtPayments.filter((p) => p.debtId !== id);
      debtOverrides = debtOverrides.filter((o) => o.debtId !== id);
    },
    async listDebtPayments(debtId) {
      return clone(debtPayments.filter((p) => debtId === undefined || p.debtId === debtId).sort(byDateThenId));
    },
    async upsertDebtPayment(p) {
      upsertById(debtPayments, clone(p));
    },
    async deleteDebtPayment(id) {
      debtPayments = debtPayments.filter((p) => p.id !== id);
    },
    async listDebtOverrides(debtId) {
      return clone(debtId === undefined ? debtOverrides : debtOverrides.filter((o) => o.debtId === debtId));
    },
    async upsertDebtOverride(o) {
      debtOverrides = debtOverrides.filter(
        (x) => x.id === o.id || !(x.debtId === o.debtId && x.originalDate === o.originalDate),
      );
      upsertById(debtOverrides, clone(o));
    },
    async deleteDebtOverride(id) {
      debtOverrides = debtOverrides.filter((o) => o.id !== id);
    },

    async listCheques() {
      return clone([...cheques].sort(byDateThenId));
    },
    async upsertCheques(list) {
      for (const c of clone(list)) upsertById(cheques, c);
    },
    async deleteCheque(id) {
      cheques = cheques.filter((c) => c.id !== id);
    },

    async saveImportBatch({ transactions: list, debtPayments: paid = [], importRecord, template, writes }) {
      for (const t of clone(list)) upsertById(transactions, t);
      for (const p of clone(paid)) upsertById(debtPayments, p);
      upsertById(imports, clone(importRecord));
      if (template) {
        importTemplates = importTemplates.filter((x) => x.sourceName !== template.sourceName);
        importTemplates.push(clone(template));
      }
      if (writes) await this.applyWrites(writes);
    },
    async applyWrites(s) {
      const { remove } = s;
      matches = matches.filter((x) => !remove?.matches?.includes(x.id));
      transactions = transactions.filter((x) => !remove?.transactions?.includes(x.id));
      debtPayments = debtPayments.filter((x) => !remove?.debtPayments?.includes(x.id));
      overrides = overrides.filter((x) => !remove?.overrides?.includes(x.id));
      debtOverrides = debtOverrides.filter((x) => !remove?.debtOverrides?.includes(x.id));
      for (const d of s.debts ?? []) await this.upsertDebt(d);
      await this.upsertTransactions(s.transactions ?? []);
      for (const p of s.debtPayments ?? []) await this.upsertDebtPayment(p);
      await this.upsertCheques(s.cheques ?? []);
      for (const o of s.overrides ?? []) await this.upsertOverride(o);
      for (const o of s.debtOverrides ?? []) await this.upsertDebtOverride(o);
      for (const m of clone(s.matches ?? [])) upsertById(matches, m);
      for (const a of s.accounts ?? []) await this.upsertAccount(a);
      for (const b of s.balanceSnapshots ?? []) await this.upsertBalanceSnapshot(b);
      if (s.settings) await this.updateSettings(s.settings);
    },
    async listMatches() {
      return clone(matches).sort(byDateThenId);
    },
    async listImports() {
      return clone([...imports].sort((a, b) => (a.importedAt === b.importedAt ? (a.id < b.id ? -1 : 1) : a.importedAt < b.importedAt ? -1 : 1)));
    },
    async addImport(record) {
      upsertById(imports, clone(record));
    },
    async getImportTemplate(sourceName) {
      const t = importTemplates.find((x) => x.sourceName === sourceName);
      return t ? clone(t) : null;
    },
    async saveImportTemplate(template) {
      importTemplates = importTemplates.filter((x) => x.sourceName !== template.sourceName);
      importTemplates.push(clone(template));
    },
    async listCategoryRules() {
      return clone([...categoryRules].sort((a, b) => (a.createdAt === b.createdAt ? (a.id < b.id ? -1 : 1) : a.createdAt < b.createdAt ? -1 : 1)));
    },
    async upsertCategoryRule(rule) {
      categoryRules = putRule(categoryRules, clone(rule));
    },
    async listBalanceSnapshots() {
      return clone([...balanceSnapshots].sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0)));
    },
    async upsertBalanceSnapshot(s) {
      balanceSnapshots = [...balanceSnapshots.filter((x) => x.date !== s.date), clone(s)];
    },
    async deleteCategoryRule(id) {
      categoryRules = categoryRules.filter((r) => r.id !== id);
    },

    async listCategoryGroups() {
      return clone(categoryGroups).sort(bySortThenId);
    },
    async upsertCategoryGroup(group) {
      upsertById(categoryGroups, clone(group));
    },
    async removeCategoryGroup(id) {
      categoryGroups = categoryGroups.filter((g) => g.id !== id);
      categories = categories.map((c) => (c.groupId === id ? normCategory({ ...c, groupId: null }) : c));
    },
    async listBudgets() {
      return clone(budgets).sort(byBudgetKey);
    },
    async setBudget(b) {
      budgets = [...budgets.filter((x) => !(x.categoryId === b.categoryId && x.periodStart === b.periodStart)), clone(b)];
    },
    async deleteBudget(categoryId, periodStart) {
      budgets = budgets.filter((x) => !(x.categoryId === categoryId && x.periodStart === periodStart));
    },
    async listGoals() {
      return clone(goals).sort(bySortThenId);
    },
    async upsertGoal(goal) {
      upsertById(goals, normGoal(clone(goal)));
    },
    async deleteGoal(id) {
      goals = goals.filter((g) => g.id !== id);
      goalMoves = goalMoves.filter((m) => m.goalId !== id);
    },
    async listGoalMoves(goalId) {
      return clone(goalMoves.filter((m) => goalId === undefined || m.goalId === goalId).sort(byDateThenId));
    },
    async upsertGoalMove(move) {
      upsertById(goalMoves, clone(move));
    },
    async deleteGoalMove(id) {
      goalMoves = goalMoves.filter((m) => m.id !== id);
    },
    async listPeriodNotes() {
      return clone(periodNotes).sort((a, b) => (a.periodStart < b.periodStart ? -1 : a.periodStart > b.periodStart ? 1 : 0));
    },
    async setPeriodNote(note) {
      periodNotes = periodNotes.filter((n) => n.periodStart !== note.periodStart);
      if (note.text.trim() !== '') periodNotes.push(clone(note));
    },

    async exportAll() {
      return {
        format: BACKUP_FORMAT,
        version: BACKUP_VERSION,
        exportedAt: new Date().toISOString(),
        settings: clone(settings),
        categories: clone(categories),
        recurring: clone(recurring),
        overrides: clone(overrides),
        transactions: clone(transactions).sort(byDateThenId),
        debts: clone(debts),
        debtPayments: clone(debtPayments).sort(byDateThenId),
        debtOverrides: clone(debtOverrides),
        cheques: clone(cheques).sort(byDateThenId),
        imports: clone(imports),
        importTemplates: clone(importTemplates),
        categoryRules: clone(categoryRules),
        balanceSnapshots: clone(balanceSnapshots).sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0)),
        accounts: clone(accounts).sort(bySortThenId),
        categoryGroups: clone(categoryGroups).sort(bySortThenId),
        budgets: clone(budgets).sort(byBudgetKey),
        goals: clone(goals).sort(bySortThenId),
        goalMoves: clone(goalMoves).sort(byDateThenId),
        matches: clone(matches).sort(byDateThenId),
        periodNotes: clone(periodNotes).sort((a, b) => (a.periodStart < b.periodStart ? -1 : a.periodStart > b.periodStart ? 1 : 0)),
      };
    },
    async importAll(data) {
      // The lock belongs to this phone, so a backup never changes it.
      const before = settings;
      replaceAll(data);
      settings = keepDeviceLocal(settings, before);
    },
    async deleteAll() {
      reset();
    },
  };
}
