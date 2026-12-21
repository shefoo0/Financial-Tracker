// The Pro screen for free users who used their one free import (shared by the import screens): what import does, and
// "Unlock Pro". No import actions.
import { View } from 'react-native';

import { Button, Pill, Screen, ScreenHeader, T } from '@/components/ui';

import { showPro } from '@/features/pro/showPro';

import { ImportIntro } from './ImportIntro';

export function ImportProLocked() {
  return (
    <Screen testID="import-screen">
      <ScreenHeader title="Import" right={<View testID="import-pro-badge"><Pill label="Pro" tone="accent" /></View>} />
      <ImportIntro pro={false} />
      <T tone="secondary" testID="import-free-used">
        Your free import has been used. Unlock Pro to import every statement, as often as you like.
      </T>
      <Button label="Unlock Pro" onPress={showPro} testID="import-unlock" accessibilityHint="Opens Money Planner Pro" />
    </Screen>
  );
}
