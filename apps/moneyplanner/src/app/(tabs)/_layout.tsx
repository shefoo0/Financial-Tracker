// The tabs, and the first-launch redirect to the setup wizard. Owned by the lead.
// Switching tabs: the screens slide a little and cross-fade, while one coloured field stays put behind them and only
// changes height, so the top of the app feels like one surface. Without motion, screens simply swap.
import { Redirect, Tabs } from 'expo-router';
import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { ActivityIndicator, Animated, Easing, StyleSheet, View } from 'react-native';

import { Button, EmptyState, FieldHeightContext, fieldNow, Screen, useReduceMotion } from '@/components/ui';
import { hiddenFromA11y } from '@/components/ui/internal';
import { useRepoQuery } from '@/data/DataProvider';
import { AdStrip } from '@/features/ads/AdCard';
import { TabBar, TABS } from '@/features/nav/TabBar';
import { QuickAddHost } from '@/features/quickadd/QuickAdd';
import { useTheme } from '@/hooks/use-theme';

const EASE = Easing.bezier(0.22, 0.8, 0.2, 1);
const TRANSITION = { animation: 'timing' as const, config: { duration: 340, easing: EASE } };
const SLIDE = 44;
const slideAndFade = ({ current }: { current: { progress: Animated.Value } }) => ({
  sceneStyle: {
    opacity: current.progress.interpolate({ inputRange: [-1, -0.7, 0, 0.7, 1], outputRange: [0, 0, 1, 0, 0] }),
    transform: [{ translateX: current.progress.interpolate({ inputRange: [-1, 0, 1], outputRange: [-SLIDE, 0, SLIDE] }) }],
  },
});

const STRIP_TABS = new Set(['month', 'plan']);
const TALL = 1200;

/** The one field behind all tabs, moved up or down to the height the open tab asks for. */
function Field({ height, still }: { height: number; still: boolean }) {
  const c = useTheme();
  const [y] = useState(() => new Animated.Value(0));
  useEffect(() => {
    if (still) {
      y.setValue(height);
      return;
    }
    const anim = Animated.timing(y, { toValue: height, duration: 360, easing: EASE, useNativeDriver: true });
    anim.start();
    return () => anim.stop();
  }, [height, still, y]);
  return <Animated.View style={[styles.field, { backgroundColor: c.field, transform: [{ translateY: y }] }]} {...hiddenFromA11y} />;
}

function Scene({ name, onHeight, children }: { name: string; onHeight: (name: string, height: number) => void; children: ReactNode }) {
  const report = useCallback((h: number) => onHeight(name, h), [name, onHeight]);
  return <FieldHeightContext.Provider value={report}>{children}</FieldHeightContext.Provider>;
}

export default function TabLayout() {
  const c = useTheme();
  const reduce = useReduceMotion();
  const { data: settings, loading, error, reload } = useRepoQuery((r) => r.getSettings());
  const [heights, setHeights] = useState<Record<string, number>>({});
  const [tab, setTab] = useState('index');
  const onHeight = useCallback((name: string, h: number) => setHeights((m) => (Math.abs((m[name] ?? 0) - h) < 1 ? m : { ...m, [name]: h })), []);
  const height = heights[tab] ?? 0;
  useEffect(() => {
    fieldNow.height = height;
  }, [height]);
  const screenOptions = useMemo(
    () => ({
      headerShown: false,
      sceneStyle: { backgroundColor: 'transparent' },
      ...(reduce ? { animation: 'none' as const } : { transitionSpec: TRANSITION, sceneStyleInterpolator: slideAndFade }),
    }),
    [reduce],
  );

  if (error && !settings) {
    return (
      <Screen>
        <EmptyState
          title="Your settings couldn't be loaded"
          message="Nothing has been deleted. Try again."
          action={<Button label="Try again" onPress={reload} testID="tabs-retry" />}
        />
      </Screen>
    );
  }
  // Never unmount the tabs while settings reload: every save reloads them, and
  // swapping the tab bar for a spinner reset it to Home (after saving an item
  // the app jumped back to Home — found by the emulator flows). Only wait for
  // fresh settings before sending someone to the setup wizard: right after the
  // wizard finishes, the cached value still says onboarded = false.
  if (!settings || (!settings.onboarded && loading)) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: c.background }}>
        <ActivityIndicator accessibilityLabel="Loading" color={c.accent} />
      </View>
    );
  }
  if (!settings.onboarded) return <Redirect href="/onboarding" />;

  return (
    <QuickAddHost>
      <View style={[styles.fill, { backgroundColor: c.background }]}>
        <Field height={height} still={reduce} />
        <Tabs
          tabBar={(props) => (
            <>
              {/* Home and Budget have a card in the page instead: one ad on a screen. */}
              {STRIP_TABS.has(props.state.routes[props.state.index].name) ? <AdStrip /> : null}
              <TabBar {...props} />
            </>
          )}
          screenOptions={screenOptions}
          screenListeners={{
            state: (e) => {
              const s = (e.data as { state?: { index: number; routes: { name: string }[] } }).state;
              if (s) setTab(s.routes[s.index].name);
            },
          }}
          screenLayout={({ route, children }) => (
            <Scene name={route.name} onHeight={onHeight}>
              {children}
            </Scene>
          )}>
          {TABS.map((t) => (
            <Tabs.Screen key={t.name} name={t.name} options={{ title: t.label }} />
          ))}
        </Tabs>
      </View>
    </QuickAddHost>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1, overflow: 'hidden' },
  // Its bottom edge is at the top of the screen until it is moved down.
  field: { position: 'absolute', left: 0, right: 0, top: -TALL, height: TALL },
});
