// Opening the app: the phone's splash shows the icon's line, faint, on green. Then the line draws itself, the gold
// payday dot pops in, and the green lifts to become the top of Home while the sheet and the tab bar appear under it.
// Once per start, about a second and a half, only moves and fades (they run off the JS thread, which is busy loading).
// Never shown when the phone asks for reduced motion. The picture and its size match store/graphics/splash.html.
import { useEffect, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, StyleSheet, useWindowDimensions, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { Brand, Radius } from '@/constants/theme';
import { hiddenFromA11y } from './internal';
import { fieldNow } from './Screen';

const SIZE = 200;
const LINE = 'M330 498 L426 498 L476 622 L592 622 L668 432';
/** The icon's drawing area, cropped to the mark. */
const BOX = { x: 272, y: 272, side: 480 };
const DOT = { size: (124 / BOX.side) * SIZE, left: ((668 - 62 - BOX.x) / BOX.side) * SIZE, top: ((432 - 62 - BOX.y) / BOX.side) * SIZE };

const state: { played: boolean; hold: (() => Promise<unknown>) | null } = { played: false, hold: null };
/** True once the opening has run (or was skipped): later waits show plain screens. */
export const openingPlayed = () => state.played;
/** No opening this time, e.g. when the app opens on the lock screen. */
export function skipOpening() {
  state.played = true;
}

/** Something to wait for after the line is drawn, before the app appears (an ad). Returns whether an opening will wait. */
export function setOpeningHold(hold: (() => Promise<unknown>) | null): boolean {
  state.hold = hold;
  return !state.played;
}
const held = () => (state.hold ? state.hold().catch(() => undefined) : Promise.resolve());

function Line({ opacity = 1 }: { opacity?: number }) {
  return (
    <Svg width={SIZE} height={SIZE} viewBox={`${BOX.x} ${BOX.y} ${BOX.side} ${BOX.side}`}>
      <Path d={LINE} fill="none" stroke={Brand.line} strokeOpacity={opacity} strokeWidth={62} strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}

/** The splash picture as a view, for the moment between the phone's splash and the first screen. */
export function OpeningStill({ testID }: { testID?: string }) {
  return (
    <View style={[StyleSheet.absoluteFill, styles.center, { backgroundColor: Brand.field }]} testID={testID} accessible accessibilityLabel="Opening Money Planner">
      <Line opacity={0.3} />
    </View>
  );
}

export function Opening() {
  const [on, setOn] = useState(() => !state.played);
  const { height } = useWindowDimensions();
  const [draw] = useState(() => new Animated.Value(0));
  const [dot] = useState(() => new Animated.Value(0));
  const [lift] = useState(() => new Animated.Value(0));
  const [leave] = useState(() => new Animated.Value(0));
  const [target, setTarget] = useState(0);

  useEffect(() => {
    if (!on) return;
    let alive = true;
    const done = () => {
      state.played = true;
      if (alive) setOn(false);
    };
    const go = (v: Animated.Value, duration: number, delay: number, easing: (t: number) => number) =>
      Animated.timing(v, { toValue: 1, duration, delay, easing, useNativeDriver: true });
    const play = () =>
      Animated.parallel([
        go(draw, 850, 60, Easing.bezier(0.5, 0, 0.3, 1)),
        go(dot, 320, 640, Easing.bezier(0.3, 1.7, 0.5, 1)),
      ]).start(async () => {
        await held();
        if (!alive) return;
        // Up to the top part of the screen behind: Home's green field (or away, where a screen has none).
        setTarget(Math.max(0, fieldNow.height - Radius.sheet));
        Animated.parallel([go(lift, 500, 0, Easing.bezier(0.22, 0.8, 0.2, 1)), go(leave, 220, 320, Easing.linear)]).start(done);
      });
    AccessibilityInfo.isReduceMotionEnabled()
      .then((reduce) => alive && (reduce ? held().then(done) : play()))
      .catch(done);
    return () => {
      alive = false;
      state.played = true;
    };
  }, [on, draw, dot, lift, leave]);

  if (!on) return null;
  const move = (v: Animated.Value, from: number, to: number) => v.interpolate({ inputRange: [0, 1], outputRange: [from, to] });
  // The mark rides up to where Home draws the real line, fading on the way.
  const chartAt = Math.max(0, target - 100);
  return (
    <Animated.View style={[StyleSheet.absoluteFill, { opacity: move(leave, 1, 0) }]} testID="opening" {...hiddenFromA11y}>
      <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: Brand.field, transform: [{ translateY: move(lift, 0, target - height) }] }]} />
      <Animated.View style={[StyleSheet.absoluteFill, styles.center, { opacity: lift.interpolate({ inputRange: [0, 0.8, 1], outputRange: [1, 0, 0] }), transform: [{ translateY: move(lift, 0, chartAt - height / 2) }] }]}>
        <View style={styles.mark}>
          <View style={StyleSheet.absoluteFill}>
            <Line opacity={0.3} />
          </View>
          {/* Two opposite moves uncover the line from left to right while it stays in place. */}
          <Animated.View style={[styles.mark, styles.clip, { transform: [{ translateX: move(draw, -SIZE, 0) }] }]}>
            <Animated.View style={{ transform: [{ translateX: move(draw, SIZE, 0) }] }}>
              <Line />
            </Animated.View>
          </Animated.View>
          <Animated.View style={[styles.dot, { transform: [{ scale: dot }] }]} />
        </View>
      </Animated.View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  center: { alignItems: 'center', justifyContent: 'center' },
  mark: { width: SIZE, height: SIZE },
  clip: { overflow: 'hidden' },
  dot: { position: 'absolute', left: DOT.left, top: DOT.top, width: DOT.size, height: DOT.size, borderRadius: DOT.size / 2, backgroundColor: Brand.gold },
});
