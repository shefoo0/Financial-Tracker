// "Chart card" row: round swatches for the dashboard balance card background; the Pro styles carry a lock for free users.
import { Alert, Pressable, View } from 'react-native';

import { T } from '@/components/ui';
import { GradientFill } from '@/components/ui/internal';
import { chartStyleOf, CHART_STYLE_NAMES, ChartStyles, isProChartStyle, PlainCard, Spacing } from '@/constants/theme';
import { LineIcon } from '@/features/budget/visuals';
import { showPro } from '@/features/pro/showPro';
import { useTheme } from '@/hooks/use-theme';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { usePro } from '@/lib/pro';
import type { ChartStyle } from '@/types';

export function ChartStyleSetting({ value, onChange, testID = 'chart-style' }: { value: ChartStyle; onChange: (v: ChartStyle) => Promise<unknown> | void; testID?: string }) {
  const c = useTheme();
  const dark = useColorScheme() === 'dark';
  const { isPro } = usePro();
  const shown = chartStyleOf(value, isPro);
  return (
    <View style={{ gap: Spacing.two }} testID={testID}>
      <T variant="label">Chart card</T>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two }} accessibilityRole="radiogroup">
        {CHART_STYLE_NAMES.map((name) => {
          const on = name === shown;
          const def = ChartStyles[name];
          const locked = !isPro && isProChartStyle(name);
          return (
            <Pressable
              key={name}
              onPress={() => {
                if (locked) return showPro();
                Promise.resolve(onChange(name)).catch((e) => Alert.alert('Could not change the chart card', e instanceof Error ? e.message : String(e)));
              }}
              accessibilityRole="radio"
              accessibilityState={{ selected: on, checked: on }}
              accessibilityLabel={locked ? `${def.label}, a Pro style. Opens Pro.` : def.label}
              testID={`chart-style-${name}`}
              style={{ width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: on ? c.accent : 'transparent' }}>
              <View
                style={{
                  width: 32,
                  height: 32,
                  borderRadius: 16,
                  overflow: 'hidden',
                  backgroundColor: def.gradient ? undefined : PlainCard[dark ? 'dark' : 'light'].bg,
                  borderWidth: def.gradient ? 0 : 1,
                  borderColor: c.border,
                }}>
                {def.gradient && <GradientFill colors={def.gradient} />}
              </View>
              {locked && (
                <View style={{ position: 'absolute', right: 0, bottom: 0, width: 18, height: 18, borderRadius: 9, backgroundColor: c.background, alignItems: 'center', justifyContent: 'center' }}>
                  <LineIcon name="lock" size={11} color={c.textSecondary} strokeWidth={2.4} />
                </View>
              )}
            </Pressable>
          );
        })}
      </View>
      <T variant="caption" tone="secondary">
        {ChartStyles[shown].label}
        {isPro ? '' : ' · the styles with a lock come with Pro'}
      </T>
    </View>
  );
}
