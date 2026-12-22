// The bottom bar: four tabs with "Add" in the middle, where the thumb reaches it from every tab.
import type { ComponentProps } from 'react';
import type { Tabs } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';

import { T } from '@/components/ui';
import { MaxContentWidth, Spacing } from '@/constants/theme';
import { LineIcon, type IconName } from '@/features/budget/visuals';
import { useQuickAdd } from '@/features/quickadd/QuickAdd';
import { useTheme } from '@/hooks/use-theme';

type BarProps = Parameters<NonNullable<ComponentProps<typeof Tabs>['tabBar']>>[0];

export const TABS: readonly { name: string; label: string; icon: IconName }[] = [
  { name: 'index', label: 'Home', icon: 'tabHome' },
  { name: 'month', label: 'Month', icon: 'tabMonth' },
  { name: 'budget', label: 'Budget', icon: 'tabBudget' },
  { name: 'plan', label: 'Plan', icon: 'tabPlan' },
];

export function TabBar({ state, emitter, navigateToTab, insets }: BarProps) {
  const c = useTheme();
  const tab = (name: string) => {
    const t = TABS.find((x) => x.name === name);
    const index = state.routes.findIndex((r) => r.name === name);
    const route = state.routes[index];
    if (!t || !route) return null;
    const on = state.index === index;
    const ink = on ? c.accent : c.textSecondary;
    return (
      <Pressable
        key={name}
        onPress={() => {
          const event = emitter.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
          if (!on && !event.defaultPrevented) navigateToTab(route.key);
        }}
        accessibilityRole="tab"
        accessibilityState={{ selected: on }}
        accessibilityLabel={t.label}
        testID={`tab-${name}`}
        style={({ pressed }) => [styles.item, pressed && styles.pressed]}>
        <View style={[styles.pill, on && { backgroundColor: c.backgroundSelected }]}>
          <LineIcon name={t.icon} size={24} color={ink} />
        </View>
        <T variant="caption" maxFontSizeMultiplier={1.2} numberOfLines={1} style={{ color: ink, fontWeight: on ? '500' : '400' }}>
          {t.label}
        </T>
      </Pressable>
    );
  };
  return (
    <View style={{ backgroundColor: c.background, borderTopColor: c.border, borderTopWidth: StyleSheet.hairlineWidth, paddingBottom: Math.max(insets.bottom, Spacing.one) }}>
      <View style={styles.bar} accessibilityRole="tablist">
        {tab('index')}
        {tab('month')}
        <AddTab />
        {tab('budget')}
        {tab('plan')}
      </View>
    </View>
  );
}

/** "Add" opens the add sheet over the tab you are on. */
export function AddTab() {
  const c = useTheme();
  const { open } = useQuickAdd();
  return (
    <Pressable
      onPress={open}
      accessibilityRole="button"
      accessibilityLabel="Add"
      accessibilityHint="Add income, a cost, a one-time item or import a statement"
      testID="quick-add"
      style={({ pressed }) => [styles.item, pressed && styles.pressed]}>
      <View style={[styles.pill, { backgroundColor: c.button }]}>
        <LineIcon name="plus" size={24} color={c.onHero.ink} strokeWidth={2.4} />
      </View>
      <T variant="caption" tone="secondary" maxFontSizeMultiplier={1.2} numberOfLines={1}>
        Add
      </T>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: 'row', width: '100%', maxWidth: MaxContentWidth, alignSelf: 'center', paddingHorizontal: Spacing.two, paddingTop: Spacing.two },
  item: { flex: 1, alignItems: 'center', gap: 3, minHeight: 56 },
  pill: { width: 58, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center' },
  pressed: { transform: [{ scale: 0.95 }] },
});
