// Goals (design/budget/goals.png): money set aside for big yearly costs. Each goal shows a ring, the one number that
// matters (how much a month), what is saved of the target and the date, and two plain buttons. Ready-made UAE goals
// start with one tap. Free: 2 goals; Pro: unlimited.
import { Stack } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Alert, Animated, Easing, Pressable, StyleSheet, View } from 'react-native';

import { Button, Card, EmptyState, Screen, ScreenHeader, T, useReduceMotion } from '@/components/ui';
import { withAlpha } from '@/components/ui/internal';
import { Radius, Spacing } from '@/constants/theme';
import { usePlanInput, useRepoMutation } from '@/data/DataProvider';
import { goalProgress, type GoalProgress } from '@/engine';
import { ProBadge } from '@/features/budget/CategorySheet';
import { IconTile, LineIcon, ProgressRing } from '@/features/budget/visuals';
import { useToday } from '@/features/dashboard/useToday';
import { GoalSheet, MoveSheet, type GoalEditing } from '@/features/goals/GoalSheets';
import { activeGoals, canAddGoal, FREE_GOALS, goalColor, goalIcon, milestoneReached, MILESTONE_WORDS, READY_GOALS } from '@/features/goals/goals';
import { UndoBar } from '@/features/payday/UndoBar';
import { showPro } from '@/features/pro/showPro';
import { useTheme } from '@/hooks/use-theme';
import { formatDate, MONTHS, parseISODate } from '@/lib/dates';
import { formatCompact, formatMoney, formatMoneyTrim } from '@/lib/money';
import { haptic } from '@/lib/haptics';
import { usePro } from '@/lib/pro';
import type { Goal, GoalKind, GoalMove, PlanInput } from '@/types';

export default function GoalsScreen() {
  const { data: input, error, reload } = usePlanInput();
  if (error || !input) {
    return (
      <Screen testID="goals-screen">
        <Stack.Screen options={{ title: '' }} />
        {error ? <EmptyState title="Could not load your goals" message="Nothing has been lost. Try again." action={<Button label="Try again" onPress={reload} testID="goals-retry" />} /> : <T tone="secondary">Loading…</T>}
      </Screen>
    );
  }
  return <GoalsBody input={input} />;
}

function GoalsBody({ input }: { input: PlanInput }) {
  const c = useTheme();
  const { isPro } = usePro();
  const today = useToday();
  const { currency } = input.settings;
  const goals = activeGoals(input.goals);
  const archived = (input.goals ?? []).filter((g) => g.archived);
  const moves = input.goalMoves ?? [];
  const [editing, setEditing] = useState<GoalEditing | null>(null);
  const [moving, setMoving] = useState<{ goal: Goal; use: boolean } | null>(null);
  const [undo, setUndo] = useState<{ id: string; message: string } | null>(null);
  /** The goal that just reached a milestone: its ring pulses once (UX polish U3). */
  const [cheer, setCheer] = useState<{ id: string; n: number } | null>(null);
  const dismissUndo = useCallback(() => setUndo(null), [setUndo]);

  const saveGoal = useRepoMutation((r, g: Goal) => r.upsertGoal(g));
  const deleteGoal = useRepoMutation((r, id: string) => r.deleteGoal(id));
  const saveMove = useRepoMutation((r, m: GoalMove) => r.upsertGoalMove(m));
  const deleteMove = useRepoMutation((r, id: string) => r.deleteGoalMove(id));

  const start = (kind: GoalKind) => {
    if (!canAddGoal(input.goals, isPro)) return showPro();
    setEditing({ mode: 'add', kind });
  };

  return (
    <View style={styles.flex}>
      <Screen testID="goals-screen">
        <Stack.Screen options={{ title: '' }} />
        <ScreenHeader
          title="Goals"
          subtitle="Money set aside"
          right={
            <Pressable
              onPress={() => start('custom')}
              accessibilityRole="button"
              accessibilityLabel="New goal"
              testID="goals-add"
              style={[styles.addBtn, { backgroundColor: c.glass, borderColor: c.glassBorder }]}>
              <LineIcon name="plus" color={c.accent} size={24} />
            </Pressable>
          }
        />

        {goals.map((g) => (
          <GoalCard
            key={g.id}
            goal={g}
            p={goalProgress(g, moves, today)}
            currency={currency}
            onOpen={() => setEditing({ mode: 'edit', goal: g })}
            onAdd={() => setMoving({ goal: g, use: false })}
            onUse={() => setMoving({ goal: g, use: true })}
            cheer={cheer?.id === g.id ? cheer.n : 0}
          />
        ))}

        <View style={styles.startHead}>
          <T variant="heading" accessibilityRole="header" style={styles.flex}>
            {goals.length ? 'Start another goal' : 'Start a goal'}
          </T>
          {!isPro && (
            <T variant="caption" tone="secondary" testID="goals-limit">
              {FREE_GOALS} free ·{' '}
              <T variant="caption" tone="accent" style={{ fontWeight: '700' }}>
                Pro: unlimited
              </T>
            </T>
          )}
        </View>
        {goals.length === 0 && (
          <T tone="secondary">Put money aside for the big yearly costs, a little each month, so they never land on one payday.</T>
        )}
        <View style={styles.tiles}>
          {READY_GOALS.map((r) => {
            const locked = !canAddGoal(input.goals, isPro);
            return (
              <Pressable
                key={r.kind}
                onPress={() => start(r.kind)}
                accessibilityRole="button"
                accessibilityLabel={locked ? `${r.label}. You have ${FREE_GOALS} goals, the free limit. Opens Pro.` : `Start a goal: ${r.label}`}
                testID={`goals-start-${r.kind}`}
                style={({ pressed }) => [styles.tile, { backgroundColor: pressed ? c.backgroundSelected : c.glass, borderColor: c.glassBorder }]}>
                <IconTile icon={r.icon} index={r.color} size={44} />
                <T variant="label" style={styles.center} numberOfLines={2}>
                  {r.label}
                </T>
                {locked && <ProBadge />}
              </Pressable>
            );
          })}
        </View>
        {archived.length > 0 && (
          <View style={{ gap: Spacing.two, marginTop: Spacing.two }} testID="goals-archived">
            <T variant="heading" accessibilityRole="header">
              Archived goals
            </T>
            {archived.map((g) => {
              const p = goalProgress(g, moves, today);
              return (
                <Card key={g.id} style={styles.archivedRow}>
                  <IconTile icon={goalIcon(g.kind)} index={goalColor(g.kind)} size={32} />
                  <View style={styles.flex}>
                    <T variant="label" numberOfLines={1}>
                      {g.name}
                    </T>
                    <T variant="caption" tone="secondary">{`${formatCompact(Math.max(0, p.saved))} of ${formatCompact(g.target)} · ${p.pct}%`}</T>
                  </View>
                  <Button
                    label="Bring back"
                    variant="plain"
                    onPress={() => (canAddGoal(input.goals, isPro) ? void saveGoal({ ...g, archived: false }).catch(() => Alert.alert('Could not bring the goal back', 'Please try again.')) : showPro())}
                    accessibilityHint={canAddGoal(input.goals, isPro) ? `Puts ${g.name} back on your list` : `You have ${FREE_GOALS} goals, the free limit. Opens Pro.`}
                    testID={`goal-restore-${g.id}`}
                  />
                </Card>
              );
            })}
          </View>
        )}
        <View style={{ height: 96 }} />
      </Screen>

      <GoalSheet
        editing={editing}
        input={input}
        today={today}
        onClose={() => setEditing(null)}
        onSave={async (g) => {
          await saveGoal(g);
          setEditing(null);
        }}
        onDelete={async (g) => {
          await deleteGoal(g.id);
          setEditing(null);
        }}
        onArchive={async (g) => {
          await saveGoal({ ...g, archived: true });
          setEditing(null);
        }}
      />
      <MoveSheet
        target={moving}
        input={input}
        today={today}
        onClose={() => setMoving(null)}
        onSave={async (m) => {
          // Read `moving` itself here: the React Compiler reads a closure's `x.y` while rendering, when nothing is moving.
          const goal = moving?.goal;
          if (!goal) return;
          const hit = milestoneReached(goal, moves, m, today);
          await saveMove(m);
          setMoving(null);
          const pct = goalProgress(goal, [...moves, m], today).pct;
          const what = m.amount > 0 ? `${formatMoney(m.amount, currency)} added to ${goal.name}` : `${formatMoney(-m.amount, currency)} used from ${goal.name}`;
          if (hit) setCheer((x) => ({ id: goal.id, n: (x?.n ?? 0) + 1 }));
          (hit ? haptic.success : haptic.tap)();
          setUndo({ id: m.id, message: hit ? `${what} · ${MILESTONE_WORDS[hit]}` : `${what} · ${pct}% saved` });
        }}
      />
      {undo && (
        <UndoBar
          message={undo.message}
          onUndo={() => {
            void deleteMove(undo.id).catch(() => Alert.alert('Could not undo', 'Please try again.'));
            setUndo(null);
          }}
          onDismiss={dismissUndo}
          testID="goal-undo"
        />
      )}
    </View>
  );
}

const shortDue = (d: string) => {
  const { day, month } = parseISODate(d);
  return `${day} ${MONTHS[month - 1]}`;
};

function GoalCard({
  goal,
  p,
  currency,
  onOpen,
  onAdd,
  onUse,
  cheer,
}: {
  goal: Goal;
  p: GoalProgress;
  currency: string;
  onOpen: () => void;
  onAdd: () => void;
  onUse: () => void;
  /** Changes each time a milestone is reached; 0 = none. */
  cheer: number;
}) {
  const c = useTheme();
  const reduce = useReduceMotion();
  const [scale] = useState(() => new Animated.Value(1));
  useEffect(() => {
    if (!cheer || reduce) return;
    const up = (to: number) => Animated.timing(scale, { toValue: to, duration: 160, easing: Easing.out(Easing.quad), useNativeDriver: true });
    const anim = Animated.sequence([up(1.12), up(1), up(1.08), up(1)]);
    anim.start();
    return () => anim.stop();
  }, [cheer, reduce, scale]);
  const status = p.done ? 'Goal reached' : p.monthly != null ? `${formatMoneyTrim(p.monthly, currency)} a month` : 'No date set';
  const sub = `${formatCompact(Math.max(0, p.saved))} of ${formatCompact(goal.target)}${goal.dueDate ? ` · by ${shortDue(goal.dueDate)}` : ''}`;
  const label = `${goal.name}: ${p.pct}% saved, ${formatMoney(Math.max(0, p.saved), currency)} of ${formatMoney(goal.target, currency)}${goal.dueDate ? `, needed by ${formatDate(goal.dueDate)}` : ''}. ${p.done ? 'Goal reached.' : p.monthly != null ? `${formatMoney(p.monthly, currency)} a month keeps it on time.` : ''} Opens the goal.`;
  return (
    <Card testID={`goal-${goal.id}`} style={styles.card}>
      <Pressable onPress={onOpen} accessibilityRole="button" accessibilityLabel={label} testID={`goal-open-${goal.id}`} style={styles.cardTop}>
        <Animated.View style={{ transform: [{ scale }] }} testID={`goal-ring-${goal.id}`}>
          <ProgressRing used={Math.max(0, p.saved)} available={goal.target} progress={null} status="ok" size={84} stroke={9}>
            <T variant="label" style={{ fontWeight: '800', fontSize: 18 }} maxFontSizeMultiplier={1.2}>
              {p.pct}%
            </T>
          </ProgressRing>
        </Animated.View>
        <View style={styles.flex}>
          <View style={styles.row}>
            <IconTile icon={goalIcon(goal.kind)} index={goalColor(goal.kind)} size={28} />
            <T variant="label" numberOfLines={2} style={styles.flex}>
              {goal.name}
            </T>
          </View>
          <T variant="heading" tone={p.done ? 'positive' : 'default'} style={styles.big} testID={`goal-monthly-${goal.id}`}>
            {status}
          </T>
          <T variant="caption" tone="secondary">
            {sub}
          </T>
        </View>
      </Pressable>
      <View style={styles.row}>
        <Pressable
          onPress={onAdd}
          accessibilityRole="button"
          accessibilityLabel={`Add to ${goal.name}`}
          testID={`goal-add-${goal.id}`}
          style={({ pressed }) => [styles.moveBtn, { backgroundColor: pressed ? c.backgroundSelected : withAlpha(c.accent, 0.14), borderColor: 'transparent' }]}>
          <T variant="label" tone="accent">
            Add to goal
          </T>
        </Pressable>
        <Pressable
          onPress={onUse}
          accessibilityRole="button"
          accessibilityLabel={`Use from ${goal.name}`}
          testID={`goal-use-${goal.id}`}
          style={({ pressed }) => [styles.moveBtn, { backgroundColor: pressed ? c.backgroundSelected : 'transparent', borderColor: c.border }]}>
          <T variant="label">Use from goal</T>
        </Pressable>
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  addBtn: { width: 48, height: 48, borderRadius: 16, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  card: { gap: Spacing.three },
  cardTop: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three },
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  big: { fontSize: 22, lineHeight: 28, fontWeight: '800' },
  moveBtn: { flex: 1, minHeight: 48, borderRadius: Radius.pill, borderWidth: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: Spacing.two },
  startHead: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two, marginTop: Spacing.two },
  tiles: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
  tile: { width: '31%', flexGrow: 1, minHeight: 104, borderRadius: 18, borderWidth: 1, alignItems: 'center', justifyContent: 'center', gap: Spacing.two, padding: Spacing.two },
  center: { textAlign: 'center' },
  archivedRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two, paddingVertical: Spacing.two },
});
