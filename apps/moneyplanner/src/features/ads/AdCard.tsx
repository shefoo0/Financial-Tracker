// The two small ads (design: money-planner-ads-mockup, 2026-12-24). Never two on one screen: the card scrolls with Home
// and Budget, the strip sits above the tab bar on Month and Plan. Their space is kept from the start, so nothing jumps
// under a finger when the ad arrives.
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';

import { T } from '@/components/ui';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useAds } from './AdsProvider';

/** The strip's height while it is on screen (0 when not): the Undo message moves up by it. */
export const stripNow = { height: 0 };

const AD = { width: 320, height: 50 };

/** The ad itself; tells when there is none to show, so its frame can go. */
function useSlot(onNone?: () => void) {
  const { on, sdk, covering } = useAds();
  const [none, setNone] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const onLoaded = useCallback(() => setLoaded(true), []);
  const onFailed = useCallback(() => {
    setNone(true);
    onNone?.();
  }, [onNone]);
  // A later refresh that finds no ad keeps the one that is there.
  const show = on && (!none || loaded);
  return { show, ad: show ? <View style={styles.ad}>{covering ? null : <sdk.Banner onLoaded={onLoaded} onFailed={onFailed} />}</View> : null };
}

export function AdCard({ testID = 'ad-card' }: { testID?: string }) {
  // The tabs stay open in the background: if there was no ad to show, the next visit asks for one again.
  const [attempt, setAttempt] = useState(0);
  const none = useRef(false);
  const onNone = useCallback(() => {
    none.current = true;
  }, []);
  useFocusEffect(
    useCallback(
      () => () => {
        if (none.current) setAttempt((n) => n + 1);
        none.current = false;
      },
      [],
    ),
  );
  return <AdFrame key={attempt} testID={testID} onNone={onNone} />;
}

function AdFrame({ testID, onNone }: { testID: string; onNone: () => void }) {
  const c = useTheme();
  const router = useRouter();
  const { width } = useWindowDimensions();
  const { show, ad } = useSlot(onNone);
  if (!show) return null;
  // Google's small ad is 320 wide: on a narrow phone the card uses the page's margins too.
  const spill = Math.max(0, Math.ceil((AD.width - (width - Spacing.gutter * 2)) / 2));
  return (
    <View testID={testID} style={[styles.card, { backgroundColor: c.soft, marginHorizontal: -spill }]}>
      <View style={styles.head}>
        <T variant="caption" tone="secondary">Ad</T>
        <Pressable onPress={() => router.push('/pro')} accessibilityRole="button" accessibilityLabel="Remove ads with Pro" testID="ad-remove" style={styles.link}>
          <T variant="caption" tone="accent" style={{ fontWeight: '500' }}>Remove ads with Pro</T>
        </Pressable>
      </View>
      {ad}
    </View>
  );
}

export function AdStrip() {
  const c = useTheme();
  const { show, ad } = useSlot();
  useEffect(() => {
    stripNow.height = show ? AD.height + Spacing.two * 2 : 0;
    return () => {
      stripNow.height = 0;
    };
  }, [show]);
  if (!show) return null;
  return (
    <View testID="ad-strip" style={[styles.strip, { backgroundColor: c.soft, borderTopColor: c.border }]}>
      {ad}
    </View>
  );
}

const styles = StyleSheet.create({
  ad: { ...AD, alignSelf: 'center', overflow: 'hidden' },
  card: { borderRadius: Radius.lg, paddingBottom: Spacing.three },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: Spacing.three },
  link: { minHeight: 44, justifyContent: 'center' },
  strip: { borderTopWidth: StyleSheet.hairlineWidth, paddingVertical: Spacing.two },
});
