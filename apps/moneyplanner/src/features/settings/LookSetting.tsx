// "App colour": one swatch per look. Green is for everyone; the others carry a lock for free users.
import { Alert, Pressable, View } from 'react-native';

import { T } from '@/components/ui';
import { lookOf, LOOK_NAMES, Looks, isProLook, Spacing } from '@/constants/theme';
import { LineIcon } from '@/features/budget/visuals';
import { showPro } from '@/features/pro/showPro';
import { useTheme } from '@/hooks/use-theme';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { haptic } from '@/lib/haptics';
import { usePro } from '@/lib/pro';
import type { Look } from '@/types';

export function LookSetting({ value, onChange, onLocked, testID = 'look' }: { value: Look; onChange: (v: Look) => Promise<unknown> | void; /** Closes the sheet this is in, which would cover the Pro screen. */ onLocked?: () => void; testID?: string }) {
  const c = useTheme();
  const scheme = useColorScheme() === 'dark' ? 'dark' : 'light';
  const { isPro } = usePro();
  const shown = lookOf(value, isPro);
  return (
    <View style={{ gap: Spacing.two }} testID={testID}>
      <T variant="label">App colour</T>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two }} accessibilityRole="radiogroup">
        {LOOK_NAMES.map((name) => {
          const on = name === shown;
          const { label, [scheme]: colors } = Looks[name];
          const locked = !isPro && isProLook(name);
          return (
            <Pressable
              key={name}
              onPress={() => {
                if (locked) {
                  onLocked?.();
                  return showPro();
                }
                haptic.select();
                Promise.resolve(onChange(name)).catch((e) => Alert.alert('Could not change the app colour', e instanceof Error ? e.message : String(e)));
              }}
              accessibilityRole="radio"
              accessibilityState={{ selected: on, checked: on }}
              accessibilityLabel={locked ? `${label}, a Pro colour. Opens Pro.` : label}
              testID={`look-${name}`}
              style={{ width: 56, height: 56, borderRadius: 28, alignItems: 'center', justifyContent: 'center', borderWidth: 3, borderColor: on ? c.accent : 'transparent' }}>
              <View style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: colors.field, borderWidth: name === 'calm' ? 1 : 0, borderColor: c.border, alignItems: 'center', justifyContent: 'center' }}>
                <View style={{ width: 18, height: 4, borderRadius: 2, backgroundColor: colors.fieldLine }} />
              </View>
              {locked && (
                <View style={{ position: 'absolute', right: 0, bottom: 0, width: 22, height: 22, borderRadius: 11, backgroundColor: c.background, alignItems: 'center', justifyContent: 'center' }}>
                  <LineIcon name="lock" size={13} color={c.textSecondary} strokeWidth={2.4} />
                </View>
              )}
            </Pressable>
          );
        })}
      </View>
      <T variant="caption" tone="secondary">
        {Looks[shown].label}
        {isPro ? '' : '. The colours with a lock come with Pro.'}
      </T>
    </View>
  );
}
