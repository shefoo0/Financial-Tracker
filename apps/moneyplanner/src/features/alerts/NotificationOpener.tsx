// Mounted at the root: tapping a notification that names a screen ("Your week") opens that screen.
import * as Notifications from 'expo-notifications';
import { router, useRootNavigationState } from 'expo-router';
import { useEffect } from 'react';
import { Platform } from 'react-native';

import { useRepoQuery } from '@/data/DataProvider';
import { Quiet } from '@/features/import/IncomingShareHandler';

/** The tap already followed, kept outside the component so a re-lock or remount does not open it again. */
let seen = '';

/** Only this app's own screens that notifications use. */
export const hrefOf = (data: unknown): string | null => {
  const href = (data as { href?: unknown } | null | undefined)?.href;
  return typeof href === 'string' && /^\/week(\?of=\d{4}-\d{2}-\d{2})?$/.test(href) ? href : null;
};

function Receiver() {
  const response = Notifications.useLastNotificationResponse();
  const nav = useRootNavigationState();
  const { data: settings } = useRepoQuery((r) => r.getSettings());

  useEffect(() => {
    if (!response || !nav?.key || !settings?.onboarded) return;
    const { request, date } = response.notification;
    const key = `${request.identifier}|${date}`;
    if (seen === key) return;
    seen = key;
    const href = hrefOf(request.content.data);
    if (!href) return;
    router.navigate(href as never);
    // Otherwise Android hands it over again the next time the app starts.
    Notifications.clearLastNotificationResponse();
  }, [response, nav?.key, settings?.onboarded]);
  return null;
}

export function NotificationOpener() {
  if (Platform.OS === 'web') return null;
  return (
    <Quiet>
      <Receiver />
    </Quiet>
  );
}
