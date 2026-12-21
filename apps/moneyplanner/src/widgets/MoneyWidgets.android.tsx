// Home-screen widgets on Android (design/pro-widgets/), with Expo UI's Jetpack Compose components (drawn by Glance).
// Each layout is a 'widget' function: Babel turns it into a string that runs in the widget, so it may use only the
// Expo UI components and modifiers and its own variables. Glance has no today tick on rings and no striped bars, so
// over-budget shows in the negative colour. The app sends the numbers with updateSnapshot (src/features/widgets).
import { Box, CircularProgressIndicator, Column, LinearProgressIndicator, Row, Spacer, Text } from '@expo/ui/jetpack-compose';
import { background, cornerRadius, fillMaxSize, fillMaxWidth, height, openURL, paddingAll, size } from '@expo/ui/jetpack-compose/modifiers';
import { createWidget, type WidgetEnvironment } from 'expo-widgets';

import type { WidgetData } from '@/features/widgets/data';

const SafeToSpend = (p: WidgetData, env: WidgetEnvironment) => {
  'widget';
  const dark = env.colorScheme === 'dark';
  const C = { bg: dark ? '#151831' : '#FFFFFF', fg: dark ? '#EEF2FF' : '#12142B', mut: dark ? '#A9B0CC' : '#555A75', acc: dark ? '#34D399' : '#0B7A5E', onAcc: dark ? '#052E22' : '#FFFFFF', neg: dark ? '#FF6B9A' : '#D02A64' };
  const ready = !!p && !p.locked && !!p.safe;
  const card = [fillMaxSize(), background(C.bg), cornerRadius(24), paddingAll(14)];
  if (!ready) {
    return (
      <Column verticalArrangement="center" horizontalAlignment="center" modifiers={[...card, openURL(p && p.locked ? 'moneyplanner:///pro' : 'moneyplanner:///')]}>
        <Text color={C.mut} style={{ fontSize: 13, fontWeight: '600' }}>Safe to spend</Text>
        <Text color={C.fg} style={{ fontSize: 15, fontWeight: '700', textAlign: 'center' }}>{p && p.locked ? 'Widgets come with Pro' : 'Open Money Planner'}</Text>
        {p && p.locked ? <Text color={C.acc} style={{ fontSize: 13, fontWeight: '800' }}>UNLOCK</Text> : null}
      </Column>
    );
  }
  return (
    <Column modifiers={[...card, openURL('moneyplanner:///')]}>
      <Text color={C.mut} style={{ fontSize: 13, fontWeight: '600' }}>Safe to spend</Text>
      <Text color={p.safeNegative ? C.neg : C.fg} maxLines={1} style={{ fontSize: 24, fontWeight: '800' }}>{p.safe}</Text>
      <Text color={C.mut} maxLines={1} style={{ fontSize: 12 }}>{p.until}</Text>
      {p.perDay ? <Text color={C.mut} maxLines={1} style={{ fontSize: 12 }}>{p.perDay}</Text> : null}
      <Spacer modifiers={[height(8)]} />
      <Box contentAlignment="center" modifiers={[fillMaxWidth(), height(36), background(C.acc), cornerRadius(12), openURL('moneyplanner:///?quickAdd=1')]}>
        <Text color={C.onAcc} style={{ fontSize: 13, fontWeight: '700' }}>+ Add a cost</Text>
      </Box>
    </Column>
  );
};

const BudgetRing = (p: WidgetData, env: WidgetEnvironment) => {
  'widget';
  const dark = env.colorScheme === 'dark';
  const C = { bg: dark ? '#151831' : '#FFFFFF', fg: dark ? '#EEF2FF' : '#12142B', mut: dark ? '#A9B0CC' : '#555A75', acc: dark ? '#34D399' : '#0B7A5E', warn: dark ? '#FFC25A' : '#9A5C00', neg: dark ? '#FF6B9A' : '#D02A64', track: dark ? '#2C3152' : '#E6E8F0' };
  const ready = !!p && !p.locked && p.hasBudget;
  const col = !ready ? C.acc : p.pace === 'over' ? C.neg : p.pace === 'fast' ? C.warn : C.acc;
  return (
    <Column verticalArrangement="center" horizontalAlignment="center" modifiers={[fillMaxSize(), background(C.bg), cornerRadius(24), paddingAll(12), openURL(p && p.locked ? 'moneyplanner:///pro' : 'moneyplanner:///budget')]}>
      <Text color={C.mut} style={{ fontSize: 13, fontWeight: '600' }}>Budget</Text>
      {ready ? (
        <Box contentAlignment="center" modifiers={[size(96, 96)]}>
          <CircularProgressIndicator progress={p.used} color={col} trackColor={C.track} strokeWidth={9} modifiers={[size(96, 96)]} />
          <Column horizontalAlignment="center">
            <Text color={C.fg} style={{ fontSize: 17, fontWeight: '800' }}>{p.leftShort}</Text>
            <Text color={C.mut} style={{ fontSize: 10 }}>{p.over ? 'AED over' : 'AED left'}</Text>
          </Column>
        </Box>
      ) : (
        <Text color={C.fg} style={{ fontSize: 14, fontWeight: '700', textAlign: 'center' }}>{p && p.locked ? 'Widgets come with Pro' : 'Set up your budget'}</Text>
      )}
      <Text color={p && p.over ? C.neg : C.mut} maxLines={1} style={{ fontSize: 12 }}>{ready ? p.days : p && p.locked ? 'UNLOCK' : 'Open the Budget tab'}</Text>
    </Column>
  );
};

const BudgetCard = (p: WidgetData, env: WidgetEnvironment) => {
  'widget';
  const dark = env.colorScheme === 'dark';
  const C = { bg: dark ? '#151831' : '#FFFFFF', fg: dark ? '#EEF2FF' : '#12142B', mut: dark ? '#A9B0CC' : '#555A75', acc: dark ? '#34D399' : '#0B7A5E', warn: dark ? '#FFC25A' : '#9A5C00', neg: dark ? '#FF6B9A' : '#D02A64', track: dark ? '#2C3152' : '#E6E8F0' };
  const ready = !!p && !p.locked && p.hasBudget;
  const paceCol = (pace: string) => (pace === 'over' ? C.neg : pace === 'fast' ? C.warn : C.acc);
  const card = [fillMaxSize(), background(C.bg), cornerRadius(24), paddingAll(14)];
  if (!ready) {
    return (
      <Column verticalArrangement="center" horizontalAlignment="center" modifiers={[...card, openURL(p && p.locked ? 'moneyplanner:///pro' : 'moneyplanner:///budget')]}>
        <Text color={C.fg} style={{ fontSize: 15, fontWeight: '700' }}>{p && p.locked ? 'Widgets come with Pro' : 'Set up your budget'}</Text>
        <Text color={C.acc} style={{ fontSize: 13, fontWeight: '800' }}>{p && p.locked ? 'UNLOCK' : 'Open the Budget tab'}</Text>
      </Column>
    );
  }
  return (
    <Row verticalAlignment="center" modifiers={[...card, openURL('moneyplanner:///budget')]}>
      <Box contentAlignment="center" modifiers={[size(96, 96)]}>
        <CircularProgressIndicator progress={p.used} color={paceCol(p.pace)} trackColor={C.track} strokeWidth={10} modifiers={[size(96, 96)]} />
        <Column horizontalAlignment="center">
          <Text color={C.fg} style={{ fontSize: 18, fontWeight: '800' }}>{p.usedLabel}</Text>
          <Text color={C.mut} style={{ fontSize: 10 }}>used</Text>
        </Column>
      </Box>
      <Spacer modifiers={[size(14, 1)]} />
      <Column modifiers={[fillMaxWidth()]}>
        <Text color={p.over ? C.neg : C.fg} maxLines={1} style={{ fontSize: 15, fontWeight: '800' }}>{p.left}</Text>
        {p.categories.map((c) => (
          <Column key={c.name} modifiers={[fillMaxWidth(), paddingAll(2)]}>
            <Text color={c.pace === 'over' ? C.neg : C.mut} maxLines={1} style={{ fontSize: 11 }}>{`${c.name} · ${c.text}`}</Text>
            <LinearProgressIndicator progress={c.used} color={paceCol(c.pace)} trackColor={C.track} modifiers={[fillMaxWidth(), height(6)]} />
          </Column>
        ))}
      </Column>
    </Row>
  );
};

const ComingUp = (p: WidgetData, env: WidgetEnvironment) => {
  'widget';
  const dark = env.colorScheme === 'dark';
  const C = { bg: dark ? '#151831' : '#FFFFFF', fg: dark ? '#EEF2FF' : '#12142B', mut: dark ? '#A9B0CC' : '#555A75' };
  const locked = !p || p.locked;
  return (
    <Column modifiers={[fillMaxSize(), background(C.bg), cornerRadius(24), paddingAll(14), openURL(locked ? 'moneyplanner:///pro' : 'moneyplanner:///month')]}>
      <Row modifiers={[fillMaxWidth()]} horizontalArrangement="spaceBetween">
        <Text color={C.mut} style={{ fontSize: 13, fontWeight: '600' }}>Coming up</Text>
        <Text color={C.mut} style={{ fontSize: 12 }}>next 7 days</Text>
      </Row>
      {locked ? (
        <Text color={C.fg} style={{ fontSize: 14, fontWeight: '700' }}>Widgets come with Pro</Text>
      ) : p.bills.length === 0 ? (
        <Text color={C.mut} style={{ fontSize: 13 }}>Nothing due this week.</Text>
      ) : (
        p.bills.map((b) => (
          <Row key={`${b.name}${b.when}`} verticalAlignment="center" horizontalArrangement="spaceBetween" modifiers={[fillMaxWidth(), paddingAll(3)]}>
            <Column>
              <Text color={C.fg} maxLines={1} style={{ fontSize: 13, fontWeight: '700' }}>{b.name}</Text>
              <Text color={C.mut} style={{ fontSize: 11 }}>{b.when}</Text>
            </Column>
            <Text color={C.fg} style={{ fontSize: 13, fontWeight: '700' }}>{b.amount}</Text>
          </Row>
        ))
      )}
    </Column>
  );
};

export const safeToSpendWidget = createWidget('SafeToSpend', SafeToSpend);
export const budgetRingWidget = createWidget('BudgetRing', BudgetRing);
export const budgetCardWidget = createWidget('BudgetCard', BudgetCard);
export const comingUpWidget = createWidget('ComingUp', ComingUp);

/** Every widget, for the app to send fresh numbers to. */
export const MONEY_WIDGETS = [safeToSpendWidget, budgetRingWidget, budgetCardWidget, comingUpWidget];
