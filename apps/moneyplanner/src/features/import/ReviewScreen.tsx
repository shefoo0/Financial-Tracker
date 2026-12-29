// /import/review: every row the reader found, grouped by day, before anything is saved.
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Alert, Pressable, SectionList, StyleSheet, View } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button, Card, DateField, EmptyState, Pill, Screen, ScreenHeader, Sheet, T } from '@/components/ui';
import { MaxContentWidth, Radius, Spacing } from '@/constants/theme';
import { useRepoMutation, useRepoQuery } from '@/data/DataProvider';
import { useTheme } from '@/hooks/use-theme';
import { learnRule, type CategoryRule, type PlannedFlow } from '@/import/parse';
import type { WriteSet } from '@/data/repository';
import { MatchSheet } from '@/features/match/MatchSheet';
import { liveMatches, rankRecords, refKey } from '@/features/match/records';
import { addToTodaysBalance } from '@/features/payday/early';
import { addDays, formatDate, today } from '@/lib/dates';
import { newId } from '@/lib/id';
import { formatMoney, formatMoneyTrim } from '@/lib/money';
import { MAIN_ACCOUNT_ID, type Account, type Category, type Debt, type DebtPayment, type ImportRecord, type ImportTemplate, type PlanInput, type Transaction } from '@/types';

import { usePro } from '@/lib/pro';
import { announceFreeImportSpent, spendFreeImport, useImportAccess } from './access';
import { chooseMatch, confirmMatch, linkRows, matchWrites, recordsAround, takenBy, todaysMoves } from './link';
import { plannedFlows } from './planned';
import { ImportProLocked } from './ProLocked';
import {
  applyCategoryToSimilar,
  assignCard,
  buildReviewRows,
  flipAll,
  flipKind,
  groupByDate,
  isLowConfidence,
  looksLikeCardExport,
  lowConfidenceReason,
  merchantName,
  paysCard,
  setAllSelected,
  setCategory,
  setDate,
  setSelected,
  similarIndexes,
  summarise,
  olderThanBalance,
  toCardPayments,
  toTransactions,
  type ReviewRow,
} from './review';
import { resetSession, useSession, type ImportSession } from './session';
import { applyTarget, defaultTarget, notCardPayment, pairedUpdates, pairTransfers, unpair, type ImportTarget } from './target';

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

function RowView({
  row,
  currency,
  categories,
  similarCount,
  expanded,
  dateOpen,
  onToggle,
  onExpand,
  onCategory,
  onFlip,
  onDate,
  onSimilar,
  cardName,
  hasCards,
  onChooseCard,
  transferLabel,
  onUnpair,
  onNotCard,
  onMatch,
}: {
  row: ReviewRow;
  currency: string;
  categories: Category[];
  /** Name of the card this payment pays off, when one is chosen. */
  cardName?: string | null;
  /** The user tracks at least one card in Debts. */
  hasCards?: boolean;
  onChooseCard?: () => void;
  /** "Transfer: ENBD → ADCB" when the row is paired with a saved item in another account. */
  transferLabel?: string | null;
  onUnpair?: () => void;
  onNotCard?: () => void;
  /** Opens "What is this row?". */
  onMatch: () => void;
  similarCount: number;
  expanded: boolean;
  dateOpen: boolean;
  onToggle: () => void;
  onExpand: () => void;
  onCategory: () => void;
  onFlip: () => void;
  onDate: (open: boolean, date?: string) => void;
  onSimilar: () => void;
}) {
  const c = useTheme();
  const i = row.index;
  const low = isLowConfidence(row);
  const cardPayment = !!row.cardPayment;
  const category = categories.find((x) => x.id === row.categoryId);
  const money = `${row.kind === 'income' ? '+' : '-'}${formatMoney(row.amount, currency)}`;
  const moneyWords = `${row.kind === 'income' ? 'Income' : 'Spending'} ${formatMoney(row.amount, currency)}`;
  return (
    <View testID={`review-row-${i}`} style={[styles.row, { borderBottomColor: c.border, backgroundColor: c.soft }, !row.selected && { opacity: 0.6 }]}>
      <View style={styles.rowTop}>
        <Pressable
          onPress={onToggle}
          accessibilityRole="checkbox"
          accessibilityState={{ checked: row.selected }}
          accessibilityLabel={`Import ${row.description}`}
          testID={`review-toggle-${i}`}
          style={styles.hit}>
          <View style={[styles.box, { borderColor: row.selected ? c.accent : c.textSecondary, backgroundColor: row.selected ? c.accent : 'transparent' }]}>
            <T variant="label" style={{ color: row.selected ? c.onAccent : 'transparent' }} accessibilityLabel="">
              ✓
            </T>
          </View>
        </Pressable>
        <Pressable
          onPress={onExpand}
          accessibilityRole="button"
          accessibilityLabel={`${row.description}, ${moneyWords}, ${formatDate(row.date)}${row.duplicateOf ? ', looks like a duplicate' : ''}${cardPayment ? (paysCard(row) ? `, card payment to ${cardName ?? 'your card'}` : ', card payment, left out') : ''}${low ? ', please check' : ''}`}
          accessibilityHint="Shows ways to fix this row"
          testID={`review-open-${i}`}
          style={styles.main}>
          <T variant="label" numberOfLines={2}>
            {row.description}
          </T>
          <View style={styles.pills}>
            {row.duplicateOf || row.seen ? <Pill label="Duplicate?" tone="warning" /> : null}
            {cardPayment ? <Pill label="Card payment" tone="warning" /> : null}
            {transferLabel ? <Pill label="Transfer" tone="accent" /> : null}
            {low ? <Pill label="Check this" tone="warning" /> : null}
          </View>
        </Pressable>
        <T variant="label" tone={row.kind === 'income' ? 'positive' : 'negative'} accessibilityLabel={moneyWords} testID={`review-amount-${i}`}>
          {money}
        </T>
      </View>
      <Pressable
        onPress={onCategory}
        accessibilityRole="button"
        accessibilityLabel={`Category: ${category?.name ?? 'none'}. Change`}
        testID={`review-category-${i}`}
        style={[styles.category, { borderColor: c.border, backgroundColor: c.backgroundElement }]}>
        <T variant="caption" tone={category ? 'default' : 'secondary'}>
          {category ? category.name : 'Choose a category'} ▾
        </T>
      </Pressable>
      {row.seen ? (
        <T variant="caption" tone="secondary" testID={`review-seen-${i}`}>
          {`Already matched with ${row.seen} in an earlier import, so this row is left out.`}
        </T>
      ) : row.duplicateOf ? (
        <T variant="caption" tone="secondary">
          A matching item is already saved, so this row is unticked.
        </T>
      ) : transferLabel ? (
        <View style={{ gap: Spacing.one }}>
          <T variant="caption" tone="secondary" testID={`review-transfer-${i}`}>
            {`${transferLabel}: money moving between your own accounts, not spending or income.`}
          </T>
          {onUnpair ? <Button label="Not a transfer" variant="plain" onPress={onUnpair} testID={`review-unpair-${i}`} /> : null}
        </View>
      ) : cardPayment && paysCard(row) ? (
        <View style={{ gap: Spacing.one }}>
          <T variant="caption" tone="secondary" testID={`review-card-payment-${i}`}>
            {`Pays off ${cardName ?? 'your card'}: saved as a payment on the card in Debts, not as income.`}
          </T>
          {onChooseCard ? <Button label="Change card" variant="plain" onPress={onChooseCard} testID={`review-card-change-${i}`} /> : null}
          {onNotCard ? <Button label="Not a card payment" variant="plain" onPress={onNotCard} testID={`review-notcard-${i}`} /> : null}
        </View>
      ) : cardPayment ? (
        <View style={{ gap: Spacing.one }}>
          <T variant="caption" tone="secondary" testID={`review-card-payment-${i}`}>
            {hasCards
              ? 'A payment to your card, not income. Choose the card it paid to log it there; otherwise it is left out.'
              : 'A payment to your card, not income, so it is left out. Add the card in Debts to log its payments.'}
          </T>
          {hasCards && onChooseCard ? <Button label="Choose the card" variant="secondary" onPress={onChooseCard} testID={`review-card-choose-${i}`} /> : null}
          {onNotCard ? <Button label="Not a card payment" variant="plain" onPress={onNotCard} testID={`review-notcard-${i}`} /> : null}
        </View>
      ) : null}
      {low ? (
        <T variant="caption" tone="warning" testID={`review-reason-${i}`}>
          {lowConfidenceReason(row)}
        </T>
      ) : null}
      {expanded || low ? (
        <View style={styles.fixes}>
          <Button
            label={row.kind === 'income' ? 'Mark as spending' : 'Mark as income'}
            variant="secondary"
            onPress={onFlip}
            testID={`review-flip-${i}`}
            accessibilityHint="Switches this row between money in and money out"
          />
          <Button label={dateOpen ? 'Close date' : `Date: ${formatDate(row.date)}`} variant="secondary" onPress={() => onDate(!dateOpen)} testID={`review-date-${i}`} />
          {dateOpen ? <DateField label="Date" value={row.date} onChange={(d) => onDate(true, d)} testID={`review-date-field-${i}`} /> : null}
          {row.seen ? null : <Button label="Match with a record" variant="secondary" onPress={onMatch} testID={`review-match-${i}`} accessibilityHint="Links this row to something you already added" />}
          {similarCount > 0 && row.categoryId ? (
            <Button
              label={`Apply to all similar rows (${similarCount})`}
              variant="secondary"
              onPress={onSimilar}
              testID={`review-similar-${i}`}
              accessibilityHint={`Gives ${plural(similarCount, 'other row', 'other rows')} of ${merchantName(row.description)} this category`}
            />
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

/** A row that is a record the user already has: what the bank says, and what it is linked to. */
function MatchedRow({ row, currency, named, onChange, onYes }: { row: ReviewRow; currency: string; named: (r: ReviewRow) => string; onChange: () => void; onYes: () => void }) {
  const c = useTheme();
  const { record, sure } = row.match!;
  const i = row.index;
  const money = `${row.kind === 'income' ? '+' : '-'}${formatMoney(row.amount, currency)}`;
  const sub = `${record.expected ? 'Expected' : 'Added for'} ${formatDate(record.date)}${record.amount !== row.amount ? `, ${formatMoney(record.amount, currency)}` : ''}${named(row)}`;
  return (
    <Card testID={`review-matched-${i}`} style={{ marginBottom: Spacing.two, gap: Spacing.two }}>
      <View style={styles.rowTop} accessible accessibilityLabel={`${row.description}, ${money}, ${formatDate(row.date)}. ${sure ? 'Matched with' : 'Is this'} ${record.title}, ${sub}${sure ? '' : '?'}`}>
        <View style={{ flex: 1 }}>
          <T variant="label" numberOfLines={2}>
            {row.description}
          </T>
          <T variant="caption" tone="secondary">
            {formatDate(row.date)}
          </T>
        </View>
        <T variant="label">{money}</T>
      </View>
      <View style={[styles.rowTop, { borderTopWidth: 1, borderTopColor: c.border, paddingTop: Spacing.two }]}>
        <View style={[styles.mark, { backgroundColor: sure ? c.accent : c.warning }]}>
          <T style={{ color: c.background, fontSize: 14, lineHeight: 18 }} accessibilityLabel="">
            {sure ? '✓' : '?'}
          </T>
        </View>
        <View style={{ flex: 1 }}>
          <T testID={`review-matched-with-${i}`}>{sure ? record.title : `${record.title}?`}</T>
          <T variant="caption" tone="secondary">
            {sub}
          </T>
        </View>
        {sure ? <Button label="Change" variant="plain" onPress={onChange} testID={`review-match-change-${i}`} /> : null}
      </View>
      {sure ? null : (
        <View style={styles.actions}>
          <Button label="Yes, that's it" variant="secondary" onPress={onYes} testID={`review-match-yes-${i}`} />
          <Button label="Choose another" variant="plain" onPress={onChange} testID={`review-match-change-${i}`} />
        </View>
      )}
    </Card>
  );
}

function ReviewBody({ session, data }: { session: ImportSession; data: ReviewData }) {
  const c = useTheme();
  const { isPro: isProNow } = usePro();
  // Leaving the summary of a free import locks the import screens that are still open.
  useEffect(() => () => announceFreeImportSpent(), []);
  // The bottom bar sits above the phone's navigation buttons or gesture bar (the app draws edge to edge).
  const bottomInset = useSafeAreaInsets().bottom;
  const { categories, settings } = data;
  const currency = settings.currency;
  const saveRule = useRepoMutation((r, rule: Parameters<typeof r.upsertCategoryRule>[0]) => r.upsertCategoryRule(rule));
  const saveImport = useRepoMutation(async (r, txns: Transaction[], paid: DebtPayment[], record: ImportRecord, template: ImportTemplate | null, writes: WriteSet) => {
    await r.saveImportBatch({ transactions: txns, debtPayments: paid, importRecord: record, template, writes });
    for (const m of todaysMoves(data.plan, writes, today())) await addToTodaysBalance(r, m, today(), m.net);
  });

  const [rules, setRules] = useState<CategoryRule[]>(() => data.rules.map((r) => ({ pattern: r.pattern, categoryId: r.categoryId })));
  const cards = data.debts.filter((d) => d.type === 'card' && !d.archived);
  const accounts = data.accounts.filter((a) => !a.archived);
  const mainName = data.settings.mainAccountName ?? 'Main account';
  const [target, setTarget] = useState<ImportTarget>(() => {
    const first = buildReviewRows(session.result?.rows ?? [], data.transactions, rules, categories);
    return defaultTarget({
      template: data.template,
      debts: data.debts,
      accounts: data.accounts,
      settings: data.settings,
      sourceName: session.sourceName,
      account: session.result?.account,
      cardLike: looksLikeCardExport(session.sourceName, first) || (!!session.result?.account && cards.some((c) => c.name.includes(session.result!.account!))),
    });
  });
  /** Points the rows at a target and pairs transfers with the user's other accounts. */
  const [records] = useState(() => recordsAround(data.plan, session.result?.rows ?? []));
  const aim = (rs: ReviewRow[], t: ImportTarget) => linkRows(pairTransfers(applyTarget(rs, t, data.debts, data.debtPayments), t, data.transactions, data.accounts), records, data.plan);
  /** The row whose match is being chosen. */
  const [matching, setMatching] = useState<number | null>(null);
  const [rows, setRows] = useState<ReviewRow[]>(() => aim(buildReviewRows(session.result?.rows ?? [], data.transactions, rules, categories, data.planned), target));
  const [cardSheet, setCardSheet] = useState(false);
  const [targetSheet, setTargetSheet] = useState(false);
  const accountName = (id: string | undefined | null) => (!id || id === MAIN_ACCOUNT_ID ? mainName : (data.accounts.find((a) => a.id === id)?.name ?? mainName));
  const targetName = target.kind === 'card' ? (cards.find((c) => c.id === target.id)?.name ?? 'Card') : accountName(target.id);
  const chooseTarget = (t: ImportTarget) => {
    setTarget(t);
    setRows((rs) => aim(rs, t));
    setTargetSheet(false);
  };
  const transferLabel = (r: ReviewRow) => {
    if (!r.pairWith) return null;
    const here = accountName(target.id);
    const there = accountName(r.pairAccount);
    return r.kind === 'cost' ? `Transfer: ${here} → ${there}` : `Transfer: ${there} → ${here}`;
  };
  // Made once per review: a retry after a failed save writes the same ids again instead of adding copies.
  const [ids] = useState(() => ({ importId: newId(), rowIds: new Map<number, string>() }));
  const idFor = (index: number) => {
    let id = ids.rowIds.get(index);
    if (!id) {
      id = newId();
      ids.rowIds.set(index, id);
    }
    return id;
  };
  const [open, setOpen] = useState<number[]>([]);
  const [dateOpen, setDateOpen] = useState<number | null>(null);
  const [picker, setPicker] = useState<{ index: number; chosen: string | null } | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<{ count: number; matched: number; spending: number; income: number; cardPayments: number; from: string; to: string } | null>(null);

  const summary = summarise(rows);
  const matchedRows = rows.filter((r) => r.match);
  const plainRows = rows.filter((r) => !r.match);
  const duplicates = plainRows.filter((r) => r.duplicateOf || r.seen).length;
  const checks = rows.filter(isLowConfidence).length;
  const allOn = plainRows.length > 0 && plainRows.every((r) => r.selected || r.seen);
  const cardHint = looksLikeCardExport(session.sourceName, rows);
  const tabular = session.table !== null && (session.fileKind === 'csv' || session.fileKind === 'xlsx');
  const catOf = (id: string | null) => categories.find((x) => x.id === id);

  const chooseCategory = (index: number, categoryId: string | null) => {
    setRows((rs) => setCategory(rs, index, categoryId));
    if (categoryId) setPicker({ index, chosen: categoryId });
    else setPicker(null);
  };

  const answerRule = async (yes: boolean) => {
    const p = picker;
    setPicker(null);
    if (!p?.chosen || !yes) return;
    const row = rows.find((r) => r.index === p.index);
    if (!row) return;
    const rule = learnRule(row.description, p.chosen);
    setRules((rs) => [...rs.filter((r) => r.pattern.toLowerCase() !== rule.pattern.toLowerCase()), rule]);
    setRows((rs) => applyCategoryToSimilar(rs, p.index, p.chosen));
    try {
      await saveRule({ id: newId(), pattern: rule.pattern, categoryId: rule.categoryId, createdAt: new Date().toISOString() });
    } catch {
      setError("The rule couldn't be saved, but this review keeps the category.");
    }
  };

  // Purchases from before the day the card's balance was set are not added to it by their dates: only the user knows
  // whether that balance already had them in it.
  const targetCard = target.kind === 'card' ? data.debts.find((d) => d.id === target.id && d.type === 'card') : undefined;
  const older = targetCard?.type === 'card' ? olderThanBalance(rows, targetCard) : 0;
  const nothing = summary.count + summary.matched === 0;
  const startImport = () => {
    if (saving || nothing) return;
    if (targetCard?.type !== 'card' || older <= 0) return void doImport(null);
    const card = targetCard;
    Alert.alert(`Still to pay on ${card.name}?`, `${formatMoney(older, currency)} of these purchases are from before ${formatDate(card.balanceDate)}, when you set what you owe to ${formatMoney(card.balance, currency)}. Add them if that amount left them out and you still have to pay them.`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'No, already counted', onPress: () => void doImport(null) },
      { text: 'Yes, add them', onPress: () => void doImport({ ...card, balance: card.balance + older }) },
    ]);
  };

  const doImport = async (owing: Debt | null) => {
    if (saving || nothing) return;
    setSaving(true);
    setError(null);
    try {
      const importId = ids.importId;
      const transferIdFor = (index: number) => `tr-${idFor(index)}`;
      const txns = toTransactions(rows, importId, idFor, transferIdFor);
      const paired = pairedUpdates(rows, data.transactions, transferIdFor);
      const paid = toCardPayments(rows, idFor, data.debtPayments);
      const link = target.kind === 'card' ? { cardId: target.id } : target.id !== MAIN_ACCOUNT_ID ? { accountId: target.id } : {};
      const now = new Date().toISOString();
      const mapping = session.mapping;
      // A file remembers its columns (CSV/Excel) and where it goes, for next time. Pasted or shared text is always
      // "Shared text", whichever bank sent it, so nothing is remembered for it.
      const template: ImportTemplate | null =
        session.sourceName === 'Shared text' ? null : { sourceName: session.sourceName, mapping: mapping ? { ...mapping } : {}, lastUsed: now, ...link };
      await saveImport([...txns, ...paired], paid, { id: importId, sourceName: session.sourceName, fileKind: session.fileKind, importedAt: now, rowCount: txns.length, ...link }, template, { ...matchWrites(rows, data.plan, { importId, matchId: (index) => `match-${idFor(index)}`, recordId: idFor }), ...(owing ? { debts: [owing] } : {}) });
      // A free user's one free import is now used (Pro users are not affected).
      if (!isProNow) await spendFreeImport();
      const dates = [...txns, ...paid, ...matchedRows].map((t) => t.date).sort();
      setDone({ count: txns.length + paid.length, matched: summary.matched, spending: summary.spending, income: summary.income, cardPayments: summary.cardPayments, from: dates[0], to: dates[dates.length - 1] });
    } catch {
      setError("Nothing was saved, because something went wrong. Your phone's storage may be full. Try again.");
    } finally {
      setSaving(false);
    }
  };

  if (done) {
    return (
      <Screen testID="import-done">
        <ScreenHeader title="Imported" />
        <Card>
          <T variant="heading" accessibilityRole="header" testID="import-done-text">
            {plural(done.count, 'item', 'items')} added
          </T>
          <T tone="secondary">
            {formatMoneyTrim(done.spending, currency)} spending and {formatMoneyTrim(done.income, currency)} income
            {done.cardPayments > 0 ? `, plus ${formatMoneyTrim(done.cardPayments, currency)} paid to your card (logged in Debts)` : ''}, dated {formatDate(done.from)}
            {done.to !== done.from ? ` to ${formatDate(done.to)}` : ''}.
          </T>
          {done.matched > 0 ? (
            <T tone="secondary" testID="import-done-matched">
              {`${plural(done.matched, 'row was', 'rows were')} matched with records you already had, so nothing is counted twice. Open a record to see or change its match.`}
            </T>
          ) : null}
          <T variant="caption" tone="secondary">
            Next time a file from {session.sourceName || 'this source'} imports with the same choices, and the rules you set are used again.
          </T>
        </Card>
        {targetCard ? (
          <Button
            label={`See what to pay on ${targetCard.name}`}
            testID="review-open-card"
            onPress={() => {
              resetSession();
              router.replace(`/debts/${targetCard.id}` as never);
            }}
          />
        ) : null}
        <Button
          variant={targetCard ? 'secondary' : 'primary'}
          label="Go to Month"
          testID="review-done"
          onPress={() => {
            resetSession();
            router.navigate('/month');
          }}
        />
      </Screen>
    );
  }

  const pickerRow = picker ? rows.find((r) => r.index === picker.index) : null;
  const pickerOptions = pickerRow ? categories.filter((x) => !x.archived && x.kind === pickerRow.kind) : [];
  const similarOfPicker = pickerRow ? similarIndexes(rows, pickerRow.index).length : 0;
  const unsure = matchedRows.filter((r) => !r.match!.sure);
  const sure = matchedRows.filter((r) => r.match!.sure);
  const matchingRow = matching === null ? undefined : rows.find((r) => r.index === matching);
  const at = target.kind === 'card' ? '' : ` · ${targetName}`;
  const sections = [
    ...(unsure.length ? [{ key: 'check', title: `Check ${unsure.length === 1 ? 'this match' : 'these matches'} (${unsure.length})`, big: true, data: unsure }] : []),
    ...(sure.length ? [{ key: 'matched', title: `Matched with your records (${sure.length})`, big: true, data: sure }] : []),
    ...(matchedRows.length && plainRows.length ? [{ key: 'new', title: `New (${plainRows.length})`, big: true, data: [] as ReviewRow[] }] : []),
    ...groupByDate(plainRows).map((g) => ({ key: g.date, title: formatDate(g.date), big: false, data: g.rows })),
  ];

  const header = (
    <View style={styles.listHeader}>
      <ScreenHeader title="Review" subtitle={session.sourceName} />
      <Card>
        <Pressable
          onPress={() => setTargetSheet(true)}
          accessibilityRole="button"
          accessibilityLabel={`Import into ${targetName}. Change`}
          testID="review-target"
          style={[styles.category, { alignSelf: 'stretch', borderColor: c.border, backgroundColor: c.backgroundElement }]}>
          <T variant="label">{`Into: ${targetName} ▾`}</T>
        </Pressable>
        <T variant="label">{plural(rows.length, 'item', 'items')} found</T>
        {duplicates > 0 ? (
          <T variant="caption" tone="warning">
            {plural(duplicates, 'row looks', 'rows look')} like {duplicates === 1 ? 'an item' : 'items'} you already saved and {duplicates === 1 ? 'is' : 'are'} unticked.
          </T>
        ) : null}
        {checks > 0 ? (
          <T variant="caption" tone="warning">
            {plural(checks, 'row needs', 'rows need')} a look. Fix the date or direction with one tap.
          </T>
        ) : null}
        {cardHint ? (
          <T variant="caption" tone="secondary" testID="review-card-hint">
            Card statements often list purchases as positive amounts. If your spending shows as income, use Flip all signs.
          </T>
        ) : null}
        {(session.result?.problems ?? []).slice(0, 3).map((p) => (
          <T key={p} variant="caption" tone="secondary">
            {p}
          </T>
        ))}
        <View style={styles.actions}>
          <Button label={allOn ? 'Untick all' : 'Select all'} variant="secondary" onPress={() => setRows((rs) => setAllSelected(rs, !allOn))} testID="review-select-all" />
          <Button label="Flip all signs" variant="secondary" onPress={() => setRows((rs) => aim(flipAll(rs, rules, categories), target))} testID="review-flip-all" accessibilityHint="Switches every row between money in and money out" />
          {tabular ? <Button label="Fix columns" variant="plain" onPress={() => router.push('/import/columns')} testID="review-fix-columns" accessibilityHint="Choose which column holds the date, description and amount" /> : null}
        </View>
      </Card>
      {rows.length === 0 ? (
        <EmptyState title="Nothing to review" message="No rows were found. Go back and try another file." action={<Button label="Back" onPress={() => router.back()} testID="review-back" />} />
      ) : null}
    </View>
  );

  return (
    <View style={{ flex: 1 }}>
      <View style={{ flex: 1 }}>
        {/* No 'top': the header above already fills the status bar strip. */}
        <SafeAreaView style={{ flex: 1 }} edges={['left', 'right']} testID="review-screen">
          <SectionList
            sections={sections}
            keyExtractor={(r) => String(r.index)}
            extraData={[open, dateOpen]}
            initialNumToRender={20}
            maxToRenderPerBatch={20}
            windowSize={9}
            stickySectionHeadersEnabled={false}
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={styles.listContent}
            ListHeaderComponent={header}
            ListFooterComponent={<View style={{ height: 190 + bottomInset }} />}
            renderSectionHeader={({ section }) => (
              <T variant={section.big ? 'heading' : 'caption'} tone={section.big ? 'default' : 'secondary'} accessibilityRole="header" style={section.big ? styles.bigHeader : styles.dayHeader}>
                {section.title}
              </T>
            )}
            renderItem={({ item: r }) => r.match ? (
              <MatchedRow row={r} currency={currency} named={(x) => (x.cardPayment || x.kind === 'cost' ? at : '')} onChange={() => setMatching(r.index)} onYes={() => setRows((rs) => confirmMatch(rs, r.index))} />
            ) : (
              <RowView
                row={r}
                currency={currency}
                categories={categories}
                similarCount={open.includes(r.index) || isLowConfidence(r) ? similarIndexes(rows, r.index).length : 0}
                expanded={open.includes(r.index)}
                dateOpen={dateOpen === r.index}
                onToggle={() => setRows((rs) => setSelected(rs, r.index, !r.selected))}
                onExpand={() => setOpen((o) => (o.includes(r.index) ? o.filter((x) => x !== r.index) : [...o, r.index]))}
                onCategory={() => setPicker({ index: r.index, chosen: null })}
                onFlip={() => setRows((rs) => flipKind(rs, r.index, rules, categories))}
                onDate={(isOpen, d) => {
                  setDateOpen(isOpen ? r.index : null);
                  if (d) setRows((rs) => setDate(rs, r.index, d));
                }}
                onSimilar={() => setRows((rs) => applyCategoryToSimilar(rs, r.index, r.categoryId))}
                cardName={cards.find((d) => d.id === r.cardId)?.name ?? null}
                hasCards={cards.length > 0}
                onChooseCard={r.cardPayment && (cards.length > 1 || (cards.length === 1 && !r.cardId)) ? () => setCardSheet(true) : undefined}
                onNotCard={() => setRows((rs) => notCardPayment(rs, r.index, target))}
                transferLabel={transferLabel(r)}
                onUnpair={() => setRows((rs) => unpair(rs, r.index))}
                onMatch={() => setMatching(r.index)}
              />
            )}
          />
        </SafeAreaView>
      </View>

      <View style={[styles.bar, { backgroundColor: c.backgroundElement, borderTopColor: c.border, paddingBottom: Spacing.three + bottomInset }]} testID="review-bar">
        {error ? (
          <T variant="caption" tone="negative" accessibilityRole="alert" testID="review-error">
            {error}
          </T>
        ) : null}
        <T variant="label" testID="review-summary" accessibilityLabel={`Import ${plural(summary.count, 'item', 'items')}, ${formatMoneyTrim(summary.spending, currency)} spending, ${formatMoneyTrim(summary.income, currency)} income${summary.cardPayments > 0 ? `, ${formatMoneyTrim(summary.cardPayments, currency)} card payments` : ''}`}>
          {`Import ${plural(summary.count, 'item', 'items')} · ${formatMoneyTrim(summary.spending, currency)} spending · ${formatMoneyTrim(summary.income, currency)} income${summary.cardPayments > 0 ? ` · ${formatMoneyTrim(summary.cardPayments, currency)} card payments` : ''}${summary.transfers > 0 ? ` · ${formatMoneyTrim(summary.transfers, currency)} transfers` : ''}`}
        </T>
        {summary.matched > 0 ? (
          <T variant="caption" tone="secondary" testID="review-matched-count">
            {`${summary.matched} matched with your records, not added twice`}
          </T>
        ) : null}
        <Button label={saving ? 'Saving…' : summary.count === 0 && summary.matched > 0 ? 'Save matches' : 'Import selected'} onPress={startImport} disabled={saving || nothing} testID="review-import" />
      </View>

      <MatchSheet
        key={matching ?? 'none'}
        row={matchingRow ?? null}
        choices={matchingRow ? rankRecords(matchingRow, records, new Set([...liveMatches(data.plan).map((m) => refKey(m.ref)), ...takenBy(rows, matchingRow.index)])) : []}
        current={matchingRow?.match?.record ?? null}
        noneText={matchingRow?.cardPayment ? 'Log it as another payment on the card' : matchingRow?.kind === 'income' ? 'Add it as new income' : 'Add it as a new cost'}
        currency={currency}
        onClose={() => setMatching(null)}
        onSave={(record) => {
          if (matching !== null) setRows((rs) => chooseMatch(rs, matching, record));
          setMatching(null);
        }}
      />
      <Sheet visible={targetSheet} onClose={() => setTargetSheet(false)} title="Import into" testID="review-target-sheet">
        <View style={{ gap: Spacing.two, paddingBottom: Spacing.two }}>
          <T tone="secondary">A bank statement goes into an account. A card statement goes onto its card: purchases add to what you owe on it, not to your bank balance.</T>
          {[{ id: MAIN_ACCOUNT_ID, name: mainName }, ...accounts].map((a) => (
            <Button key={a.id} label={a.name} variant={target.kind === 'account' && target.id === a.id ? 'primary' : 'secondary'} onPress={() => chooseTarget({ kind: 'account', id: a.id })} testID={`review-target-account-${a.id}`} />
          ))}
          {cards.map((d) => (
            <Button key={d.id} label={`${d.name} (card)`} variant={target.kind === 'card' && target.id === d.id ? 'primary' : 'secondary'} onPress={() => chooseTarget({ kind: 'card', id: d.id })} testID={`review-target-card-${d.id}`} />
          ))}
        </View>
      </Sheet>

      <Sheet visible={cardSheet} onClose={() => setCardSheet(false)} title="Which card did it pay?" testID="review-card-sheet">
        <View style={{ gap: Spacing.two, paddingBottom: Spacing.two }}>
          <T tone="secondary">Card payments on this statement are logged on the card you choose, so its balance goes down. They are not income.</T>
          {cards.map((d: Debt) => (
            <Button
              key={d.id}
              label={d.name}
              variant="secondary"
              onPress={() => {
                setRows((rs) => assignCard(rs, d.id));
                setCardSheet(false);
              }}
              testID={`review-card-option-${d.id}`}
            />
          ))}
          <Button
            label="None: leave them out"
            variant="plain"
            onPress={() => {
              setRows((rs) => assignCard(rs, null));
              setCardSheet(false);
            }}
            testID="review-card-option-none"
          />
        </View>
      </Sheet>

      <Sheet visible={!!picker && !!pickerRow} onClose={() => setPicker(null)} title={picker?.chosen ? 'Make this a rule?' : 'Choose a category'} testID="review-category-sheet">
        {pickerRow && picker?.chosen ? (
          <View style={{ gap: Spacing.three, paddingBottom: Spacing.two }}>
            <T accessibilityRole="header" testID="rule-confirm-text">
              {`Always put ${merchantName(pickerRow.description)} in ${catOf(picker.chosen)?.name ?? 'this category'}?`}
            </T>
            <T variant="caption" tone="secondary">
              {similarOfPicker > 0
                ? `Yes also changes ${plural(similarOfPicker, 'similar row', 'similar rows')} here, and is used for every later import. You can change it again any time.`
                : 'Yes is used for every later import. You can change it again any time.'}
            </T>
            <Button label="Yes, always" onPress={() => answerRule(true)} testID="rule-confirm-yes" />
            <Button label="Just this row" variant="secondary" onPress={() => answerRule(false)} testID="rule-confirm-no" />
          </View>
        ) : pickerRow ? (
          <View style={{ gap: Spacing.one, paddingBottom: Spacing.two }}>
            {pickerOptions.map((cat) => (
              <Pressable
                key={cat.id}
                onPress={() => chooseCategory(pickerRow.index, cat.id)}
                accessibilityRole="button"
                accessibilityLabel={cat.name}
                accessibilityState={{ selected: cat.id === pickerRow.categoryId }}
                testID={`review-category-option-${cat.id}`}
                style={[styles.option, cat.id === pickerRow.categoryId && { backgroundColor: c.backgroundSelected }]}>
                <T>{cat.name}</T>
                {cat.id === pickerRow.categoryId ? (
                  <T tone="accent" accessibilityLabel="Selected">
                    ✓
                  </T>
                ) : null}
              </Pressable>
            ))}
            <Pressable
              onPress={() => chooseCategory(pickerRow.index, null)}
              accessibilityRole="button"
              accessibilityLabel="No category"
              testID="review-category-option-none"
              style={styles.option}>
              <T tone="secondary">No category</T>
            </Pressable>
          </View>
        ) : null}
      </Sheet>
    </View>
  );
}

export interface ReviewData {
  /** Everything saved so far. */
  plan: PlanInput;
  transactions: Transaction[];
  /** What the plan already counts around the statement (recurring payments, debts, cheques). */
  planned: PlannedFlow[];
  debts: Debt[];
  debtPayments: DebtPayment[];
  accounts: Account[];
  /** What this source used last time (columns and where it goes). */
  template: ImportTemplate | null;
  categories: Category[];
  rules: { pattern: string; categoryId: string }[];
  settings: { currency: string; mainAccountName?: string; defaultAccountId: string | null };
}

function planned(plan: PlanInput, session: ImportSession): PlannedFlow[] {
  const dates = (session.result?.rows ?? []).map((x) => x.date).sort();
  return dates.length ? plannedFlows(plan, addDays(dates[0], -5), today()) : [];
}

export default function ReviewScreen() {
  const { allowed } = useImportAccess();
  const session = useSession();
  const { data, error, reload } = useRepoQuery(async (r) => {
    // As saved: nothing moved to tomorrow while it waits for an answer, so that undoing a match puts the real record back.
    const plan = await r.exportAll();
    return {
    plan,
    transactions: await r.listTransactions(),
    planned: planned(plan, session),
    debts: await r.listDebts(),
    debtPayments: await r.listDebtPayments(),
    accounts: await r.listAccounts(),
    template: session.sourceName ? await r.getImportTemplate(session.sourceName) : null,
    categories: await r.listCategories(),
    rules: await r.listCategoryRules(),
    settings: await r.getSettings(),
    };
  });

  if (!allowed) return <ImportProLocked />;
  if (!session.result) {
    return (
      <Screen testID="review-screen">
        <EmptyState
          title="Nothing to review"
          message="Choose a file, a photo or a bank SMS first."
          action={<Button label="Start an import" onPress={() => router.replace('/import')} testID="review-start" />}
        />
      </Screen>
    );
  }
  if (!data) {
    return (
      <Screen testID="review-screen">
        {error ? (
          <EmptyState title="Couldn't load your data" message="Nothing has been lost. Try again." action={<Button label="Try again" onPress={reload} testID="review-retry" />} />
        ) : (
          <T tone="secondary">Loading…</T>
        )}
      </Screen>
    );
  }
  return <ReviewBody key={session.token} session={session} data={data} />;
}

const styles = StyleSheet.create({
  row: { paddingVertical: Spacing.one, paddingHorizontal: Spacing.two, gap: Spacing.one, borderBottomWidth: StyleSheet.hairlineWidth },
  rowTop: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  hit: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  box: { width: 28, height: 28, borderRadius: 8, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  main: { flex: 1, minHeight: 44, justifyContent: 'center', gap: 2 },
  pills: { flexDirection: 'row', gap: Spacing.one, flexWrap: 'wrap' },
  category: { alignSelf: 'flex-start', minHeight: 44, justifyContent: 'center', paddingHorizontal: Spacing.three, borderWidth: 1, borderRadius: Radius.pill, marginLeft: 52 },
  fixes: { gap: Spacing.two, marginLeft: 52, marginTop: Spacing.one },
  actions: { flexDirection: 'row', gap: Spacing.two, flexWrap: 'wrap' },
  listHeader: { gap: Spacing.three },
  listContent: { width: '100%', maxWidth: MaxContentWidth, alignSelf: 'center', paddingHorizontal: Spacing.three, paddingTop: Spacing.two, gap: 0 },
  bigHeader: { marginTop: Spacing.three, marginBottom: Spacing.two },
  mark: { width: 24, height: 24, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  dayHeader: { fontWeight: '700', marginTop: Spacing.three, marginBottom: Spacing.one },
  bar: { position: 'absolute', left: 0, right: 0, bottom: 0, padding: Spacing.three, gap: Spacing.two, borderTopWidth: 1 },
  option: { minHeight: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: Spacing.two, borderRadius: Radius.sm },
});
