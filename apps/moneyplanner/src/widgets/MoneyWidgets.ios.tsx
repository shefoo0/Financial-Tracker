// Home-screen and Lock Screen widgets on iPhone (design/pro-widgets/), with Expo UI's SwiftUI components.
// Each layout is a 'widget' function: Babel turns it into a string that runs in the widget, so it may use only the
// Expo UI components and modifiers and its own variables (no app helpers or theme). The app sends the numbers
// (src/features/widgets/data.ts) with updateSnapshot; free users get the locked card (no figures).
import { Gauge, HStack, ProgressView, Spacer, Text, VStack } from '@expo/ui/swift-ui';
import { containerBackground, font, foregroundStyle, gaugeStyle, lineLimit, monospacedDigit, padding, progressViewStyle, tint, widgetURL } from '@expo/ui/swift-ui/modifiers';
import { createWidget, type WidgetEnvironment } from 'expo-widgets';

import type { WidgetData } from '@/features/widgets/data';

const SafeToSpend = (p: WidgetData, env: WidgetEnvironment) => {
  'widget';
  const dark = env.colorScheme === 'dark';
  const C = { bg: dark ? '#151831' : '#FFFFFF', fg: dark ? '#EEF2FF' : '#12142B', mut: dark ? '#A9B0CC' : '#555A75', acc: dark ? '#34D399' : '#0B7A5E', neg: dark ? '#FF6B9A' : '#D02A64' };
  const ready = !!p && !p.locked && !!p.safe;
  if (env.widgetFamily === 'accessoryRectangular') {
    return (
      <VStack alignment="leading" spacing={1} modifiers={[widgetURL(ready ? 'moneyplanner:///' : 'moneyplanner:///pro')]}>
        <Text modifiers={[font({ size: 11, weight: 'semibold' })]}>SAFE TO SPEND</Text>
        <Text modifiers={[font({ size: 19, weight: 'bold' }), monospacedDigit(), lineLimit(1)]}>{ready ? p.safe : 'Pro'}</Text>
        <Text modifiers={[font({ size: 11 }), lineLimit(1)]}>{ready ? p.until : 'Open Money Planner'}</Text>
      </VStack>
    );
  }
  if (!ready) {
    return (
      <VStack spacing={6} modifiers={[containerBackground(C.bg, 'widget'), widgetURL(p && p.locked ? 'moneyplanner:///pro' : 'moneyplanner:///')]}>
        <Text modifiers={[font({ size: 13, weight: 'semibold' }), foregroundStyle(C.mut)]}>Safe to spend</Text>
        <Text modifiers={[font({ size: 15, weight: 'bold' }), foregroundStyle(C.fg)]}>{p && p.locked ? 'Widgets come with Pro' : 'Open Money Planner'}</Text>
        {p && p.locked ? <Text modifiers={[font({ size: 12, weight: 'bold' }), foregroundStyle(C.acc)]}>Unlock</Text> : null}
      </VStack>
    );
  }
  return (
    <VStack alignment="leading" spacing={3} modifiers={[containerBackground(C.bg, 'widget'), widgetURL('moneyplanner:///?quickAdd=1')]}>
      <Text modifiers={[font({ size: 13, weight: 'semibold' }), foregroundStyle(C.mut)]}>Safe to spend</Text>
      <Text modifiers={[font({ size: 24, weight: 'heavy' }), foregroundStyle(p.safeNegative ? C.neg : C.fg), monospacedDigit(), lineLimit(1)]}>{p.safe}</Text>
      <Text modifiers={[font({ size: 12 }), foregroundStyle(C.mut), lineLimit(1)]}>{p.until}</Text>
      {p.perDay ? <Text modifiers={[font({ size: 12 }), foregroundStyle(C.mut), lineLimit(1)]}>{p.perDay}</Text> : null}
      <Spacer />
      <Text modifiers={[font({ size: 13, weight: 'bold' }), foregroundStyle(C.acc)]}>+ Add a cost</Text>
    </VStack>
  );
};

const BudgetRing = (p: WidgetData, env: WidgetEnvironment) => {
  'widget';
  const dark = env.colorScheme === 'dark';
  const C = { bg: dark ? '#151831' : '#FFFFFF', fg: dark ? '#EEF2FF' : '#12142B', mut: dark ? '#A9B0CC' : '#555A75', acc: dark ? '#34D399' : '#0B7A5E', warn: dark ? '#FFC25A' : '#9A5C00', neg: dark ? '#FF6B9A' : '#D02A64' };
  const ready = !!p && !p.locked && p.hasBudget;
  const col = !ready ? C.acc : p.pace === 'over' ? C.neg : p.pace === 'fast' ? C.warn : C.acc;
  if (env.widgetFamily === 'accessoryCircular') {
    return (
      <Gauge value={ready ? p.used : 0} modifiers={[gaugeStyle('circularCapacity'), widgetURL('moneyplanner:///budget')]} currentValueLabel={<Text>{ready ? p.usedLabel : '–'}</Text>}>
        <Text>Budget</Text>
      </Gauge>
    );
  }
  return (
    <VStack spacing={6} modifiers={[containerBackground(C.bg, 'widget'), widgetURL(p && p.locked ? 'moneyplanner:///pro' : 'moneyplanner:///budget')]}>
      <Text modifiers={[font({ size: 13, weight: 'semibold' }), foregroundStyle(C.mut)]}>Budget</Text>
      {ready ? (
        <Gauge value={p.used} modifiers={[gaugeStyle('circularCapacity'), tint(col)]} currentValueLabel={<Text modifiers={[font({ size: 15, weight: 'bold' }), monospacedDigit()]}>{p.leftShort}</Text>}>
          <Text>{p.over ? 'over' : 'left'}</Text>
        </Gauge>
      ) : (
        <Text modifiers={[font({ size: 14, weight: 'bold' }), foregroundStyle(C.fg)]}>{p && p.locked ? 'Widgets come with Pro' : 'Set up your budget'}</Text>
      )}
      <Text modifiers={[font({ size: 12 }), foregroundStyle(p && p.over ? C.neg : C.mut), lineLimit(1)]}>{ready ? (p.over ? p.left : p.days) : p && p.locked ? 'Unlock' : 'Open the Budget tab'}</Text>
    </VStack>
  );
};

const BudgetCard = (p: WidgetData, env: WidgetEnvironment) => {
  'widget';
  const dark = env.colorScheme === 'dark';
  const C = { bg: dark ? '#151831' : '#FFFFFF', fg: dark ? '#EEF2FF' : '#12142B', mut: dark ? '#A9B0CC' : '#555A75', acc: dark ? '#34D399' : '#0B7A5E', warn: dark ? '#FFC25A' : '#9A5C00', neg: dark ? '#FF6B9A' : '#D02A64' };
  const ready = !!p && !p.locked && p.hasBudget;
  const paceCol = (pace: string) => (pace === 'over' ? C.neg : pace === 'fast' ? C.warn : C.acc);
  if (!ready) {
    return (
      <VStack spacing={6} modifiers={[containerBackground(C.bg, 'widget'), widgetURL(p && p.locked ? 'moneyplanner:///pro' : 'moneyplanner:///budget')]}>
        <Text modifiers={[font({ size: 15, weight: 'bold' }), foregroundStyle(C.fg)]}>{p && p.locked ? 'Widgets come with Pro' : 'Set up your budget'}</Text>
        <Text modifiers={[font({ size: 12, weight: 'bold' }), foregroundStyle(C.acc)]}>{p && p.locked ? 'Unlock' : 'Open the Budget tab'}</Text>
      </VStack>
    );
  }
  return (
    <HStack spacing={14} modifiers={[containerBackground(C.bg, 'widget'), widgetURL('moneyplanner:///budget')]}>
      <Gauge value={p.used} modifiers={[gaugeStyle('circularCapacity'), tint(paceCol(p.pace))]} currentValueLabel={<Text modifiers={[font({ size: 16, weight: 'bold' }), monospacedDigit()]}>{p.usedLabel}</Text>}>
        <Text>used</Text>
      </Gauge>
      <VStack alignment="leading" spacing={4}>
        <Text modifiers={[font({ size: 15, weight: 'bold' }), foregroundStyle(p.over ? C.neg : C.fg), monospacedDigit(), lineLimit(1)]}>{p.left}</Text>
        {p.categories.map((c) => (
          <VStack key={c.name} alignment="leading" spacing={2}>
            <Text modifiers={[font({ size: 11 }), foregroundStyle(c.pace === 'over' ? C.neg : C.mut), lineLimit(1)]}>{`${c.name} · ${c.text}`}</Text>
            <ProgressView value={c.used} modifiers={[progressViewStyle('linear'), tint(paceCol(c.pace))]} />
          </VStack>
        ))}
      </VStack>
    </HStack>
  );
};

const ComingUp = (p: WidgetData, env: WidgetEnvironment) => {
  'widget';
  const dark = env.colorScheme === 'dark';
  const C = { bg: dark ? '#151831' : '#FFFFFF', fg: dark ? '#EEF2FF' : '#12142B', mut: dark ? '#A9B0CC' : '#555A75', acc: dark ? '#34D399' : '#0B7A5E' };
  const locked = !p || p.locked;
  return (
    <VStack alignment="leading" spacing={6} modifiers={[containerBackground(C.bg, 'widget'), widgetURL(locked ? 'moneyplanner:///pro' : 'moneyplanner:///month'), padding({ all: 2 })]}>
      <HStack>
        <Text modifiers={[font({ size: 13, weight: 'semibold' }), foregroundStyle(C.mut)]}>Coming up</Text>
        <Spacer />
        <Text modifiers={[font({ size: 12 }), foregroundStyle(C.mut)]}>next 7 days</Text>
      </HStack>
      {locked ? (
        <Text modifiers={[font({ size: 14, weight: 'bold' }), foregroundStyle(C.fg)]}>Widgets come with Pro</Text>
      ) : p.bills.length === 0 ? (
        <Text modifiers={[font({ size: 13 }), foregroundStyle(C.mut)]}>Nothing due this week.</Text>
      ) : (
        p.bills.map((b) => (
          <HStack key={`${b.name}${b.when}`}>
            <VStack alignment="leading" spacing={0}>
              <Text modifiers={[font({ size: 13, weight: 'bold' }), foregroundStyle(C.fg), lineLimit(1)]}>{b.name}</Text>
              <Text modifiers={[font({ size: 11 }), foregroundStyle(C.mut)]}>{b.when}</Text>
            </VStack>
            <Spacer />
            <Text modifiers={[font({ size: 13, weight: 'bold' }), foregroundStyle(C.fg), monospacedDigit()]}>{b.amount}</Text>
          </HStack>
        ))
      )}
    </VStack>
  );
};

export const safeToSpendWidget = createWidget('SafeToSpend', SafeToSpend);
export const budgetRingWidget = createWidget('BudgetRing', BudgetRing);
export const budgetCardWidget = createWidget('BudgetCard', BudgetCard);
export const comingUpWidget = createWidget('ComingUp', ComingUp);

/** Every widget, for the app to send fresh numbers to. */
export const MONEY_WIDGETS = [safeToSpendWidget, budgetRingWidget, budgetCardWidget, comingUpWidget];
