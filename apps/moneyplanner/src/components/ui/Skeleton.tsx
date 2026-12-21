// Loading placeholders (UX polish U2): soft blocks in the shape of the screen that is coming, gently pulsing, instead
// of a spinner on an empty page. The pulse stops when the phone asks for reduced motion.
import { useEffect, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, View, type DimensionValue, type StyleProp, type ViewStyle } from 'react-native';

import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { hiddenFromA11y, withAlpha } from './internal';
import { Screen } from './Screen';

/** True when the phone asks apps to cut down on motion. */
export function useReduceMotion(): boolean {
  const [reduce, setReduce] = useState(false);
  useEffect(() => {
    let alive = true;
    AccessibilityInfo.isReduceMotionEnabled?.()
      .then((v) => alive && setReduce(!!v))
      .catch(() => {});
    const sub = AccessibilityInfo.addEventListener?.('reduceMotionChanged', (v: boolean) => setReduce(!!v));
    return () => {
      alive = false;
      sub?.remove();
    };
  }, []);
  return reduce;
}

/** A shared 0.45 ↔ 1 opacity pulse for every block on the screen. */
function usePulse(): Animated.Value {
  const reduce = useReduceMotion();
  const [v] = useState(() => new Animated.Value(1));
  useEffect(() => {
    if (reduce) {
      v.setValue(0.7);
      return;
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(v, { toValue: 0.45, duration: 700, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
        Animated.timing(v, { toValue: 1, duration: 700, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [reduce, v]);
  return v;
}

function Block({ pulse, width = '100%', height, radius = Radius.sm, style }: { pulse: Animated.Value; width?: DimensionValue; height: number; radius?: number; style?: StyleProp<ViewStyle> }) {
  const c = useTheme();
  return <Animated.View style={[{ width, height, borderRadius: radius, backgroundColor: withAlpha(c.textSecondary.slice(0, 7), 0.16), opacity: pulse }, style]} />;
}

function Row({ pulse }: { pulse: Animated.Value }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: Spacing.two }}>
      <Block pulse={pulse} width={38} height={38} radius={12} />
      <View style={{ flex: 1, gap: 6 }}>
        <Block pulse={pulse} width="55%" height={12} />
        <Block pulse={pulse} width="35%" height={10} />
      </View>
      <Block pulse={pulse} width={64} height={14} />
    </View>
  );
}

/**
 * A whole loading screen. 'home': the balance card, three tiles and a list; 'budget': a ring card and category rows;
 * 'list': a header and rows (the month view).
 */
export function SkeletonScreen({ layout = 'list' }: { layout?: 'home' | 'budget' | 'list' }) {
  const pulse = usePulse();
  const c = useTheme();
  const card = { backgroundColor: c.glass, borderColor: c.glassBorder, borderWidth: 1, borderRadius: Radius.lg, padding: Spacing.three, gap: Spacing.three };
  return (
    <Screen>
      <View accessible accessibilityLabel="Loading" accessibilityRole="progressbar" testID="skeleton" style={{ gap: Spacing.three }}>
        <View {...hiddenFromA11y} style={{ gap: Spacing.three }}>
          <Block pulse={pulse} width="45%" height={26} />
          {layout === 'home' ? (
            <>
              <Block pulse={pulse} height={190} radius={Radius.xl} />
              <View style={{ flexDirection: 'row', gap: Spacing.two }}>
                {[0, 1, 2].map((i) => (
                  <Block key={i} pulse={pulse} height={88} radius={Radius.md} style={{ flex: 1 }} />
                ))}
              </View>
            </>
          ) : layout === 'budget' ? (
            <View style={[card, { flexDirection: 'row', alignItems: 'center' }]}>
              <Block pulse={pulse} width={96} height={96} radius={48} />
              <View style={{ flex: 1, gap: 8 }}>
                <Block pulse={pulse} width="70%" height={14} />
                <Block pulse={pulse} width="50%" height={22} />
                <Block pulse={pulse} width="60%" height={10} />
              </View>
            </View>
          ) : (
            <Block pulse={pulse} height={44} radius={Radius.md} />
          )}
          <View style={card}>
            {[0, 1, 2, 3, 4].map((i) => (
              <Row key={i} pulse={pulse} />
            ))}
          </View>
        </View>
      </View>
    </Screen>
  );
}
