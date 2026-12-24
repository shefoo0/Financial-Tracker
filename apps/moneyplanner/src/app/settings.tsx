// Settings: a short list. It opens from the picture on Home. Each row shows its current value and opens the same sheet as the pencil on a Home card
// (Appearance, Notifications, Money), or its own screen (Lock, Categories, Backups & export, About).
import Constants from 'expo-constants';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Alert } from 'react-native';

import { Button, Card, EmptyState, Screen, ScreenHeader, T } from '@/components/ui';
import { Looks, lookOf } from '@/constants/theme';
import { useRepoQuery } from '@/data/DataProvider';
import { useProfiles } from '@/data/profiles/ProfileProvider';
import { usePro } from '@/lib/pro';
import { formatBackupTime } from '@/data/backup/auto';
import { useAds } from '@/features/ads/AdsProvider';
import { AppearanceSheet, AlertsSheet, MoneySheet } from '@/features/edit';
import { useBackupInfo } from '@/features/backup/useBackupInfo';
import { leadLabel } from '@/features/alerts/plan';
import { ProfileButton } from '@/features/profiles/ProfileButton';
import { SettingsRow } from '@/features/settings/SettingsRow';
import { formatPayday } from '@/features/settings/helpers';
import { formatMoney } from '@/lib/money';

const MODE_LABEL = { system: 'System', light: 'Light', dark: 'Dark' } as const;

type Sheet = 'appearance' | 'notifications' | 'money' | null;

export default function SettingsScreen() {
  const router = useRouter();
  const { active, appearance } = useProfiles();
  const { isPro } = usePro();
  const { privacyOptions, sdk } = useAds();
  const { data: settings, error, reload } = useRepoQuery((r) => r.getSettings());
  const { data: categories } = useRepoQuery((r) => r.listCategories());
  const { meta: backupMeta } = useBackupInfo();
  const [sheet, setSheet] = useState<Sheet>(null);

  if (error) {
    return (
      <Screen>
        <EmptyState title="Could not load settings" message={error.message} action={<Button label="Try again" onPress={reload} testID="settings-retry" />} />
      </Screen>
    );
  }
  if (!settings) {
    return (
      <Screen>
        <T tone="secondary">Loading…</T>
      </Screen>
    );
  }

  const reminders = settings.billReminders.on ? `Bills ${leadLabel(settings.billReminders.leadDays).toLowerCase()} before` : 'Bill reminders off';
  const categoryCount = categories?.filter((c) => !c.archived).length;

  return (
    <Screen testID="settings-screen" hero={<ScreenHeader onField title="Settings" right={<ProfileButton />} testID="settings-header" />}>
      <Card flat testID="settings-list" style={{ gap: 0 }}>
        <SettingsRow title="Profile" value={active.name} onPress={() => router.push('/profiles')} hint="Rename, recolour or delete profiles" testID="settings-profile" />
        <SettingsRow
          title="Appearance"
          value={`${MODE_LABEL[appearance]} · ${Looks[lookOf(settings.look, isPro)].label}`}
          onPress={() => setSheet('appearance')}
          testID="settings-appearance-row"
        />
        <SettingsRow title="Lock" value={settings.lockEnabled ? 'On' : 'Off'} onPress={() => router.push('/lock-settings')} testID="settings-lock-row" />
        <SettingsRow
          title="Notifications"
          value={`${settings.notificationsOn ? 'On' : 'Off'} · ${reminders}`}
          onPress={() => setSheet('notifications')}
          testID="settings-notifications-row"
        />
        <SettingsRow
          title="Money"
          value={`${settings.currency} · ${formatMoney(settings.startingBalance, settings.currency)} · ${formatPayday(settings.payday)}${settings.budgetPeriod === 'month' ? ' · Budget by month' : ''}`}
          onPress={() => setSheet('money')}
          testID="settings-money-row"
        />
        <SettingsRow title="Accounts" onPress={() => router.push('/accounts')} hint="Bank and cash accounts, and your cards" testID="settings-accounts" />
        <SettingsRow title="Categories" value={categoryCount == null ? undefined : String(categoryCount)} onPress={() => router.push('/categories')} testID="settings-categories" />
        <SettingsRow
          title="Backups & export"
          value={backupMeta?.lastAutoAt ? `Last copy ${formatBackupTime(backupMeta.lastAutoAt)}` : 'No copy yet'}
          onPress={() => router.push('/backups')}
          testID="settings-backups-row"
        />
        <SettingsRow title="Money Planner Pro" value={isPro ? 'On' : 'See what you get'} onPress={() => router.push('/pro')} testID="settings-pro-row" />
        {privacyOptions ? (
          <SettingsRow
            title="Privacy settings"
            value="Ads"
            onPress={() => void sdk.showPrivacyOptions().catch(() => Alert.alert('Could not open the privacy settings', 'Check your connection and try again.'))}
            hint="Change what you agreed to for ads"
            testID="settings-privacy-row"
          />
        ) : null}
        <SettingsRow title="About" value={`Version ${Constants.expoConfig?.version ?? '1.0.0'}`} onPress={() => router.push('/about')} testID="settings-about-row" />
      </Card>

      <AppearanceSheet visible={sheet === 'appearance'} onClose={() => setSheet(null)} />
      <AlertsSheet visible={sheet === 'notifications'} onClose={() => setSheet(null)} withReminders />
      <MoneySheet visible={sheet === 'money'} onClose={() => setSheet(null)} />
    </Screen>
  );
}
