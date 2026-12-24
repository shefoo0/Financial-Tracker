// The Pro screen (milestone 4; three plans in P5, design/pro-widgets/pro-screen.png): the promise on the coloured top, a
// swipeable strip of what Pro adds with a small picture of each, the monthly, yearly (chosen first, 3 days free) and lifetime plans with prices from the store, the buy
// button, the renewal terms, Restore, Terms and Privacy. With Pro on: thanks, the plan, and a way to manage it.
import { Stack } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Alert, Linking, Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';

import { Button, Card, Screen, ScreenHeader, T, TextField } from '@/components/ui';
import { withAlpha } from '@/components/ui/internal';
import { Radius, Spacing } from '@/constants/theme';
import { manageSubscriptionUrl, PRIVACY_POLICY_URL, termsUrl } from '@/features/settings/links';
import { ProPreview, type PreviewName } from '@/features/pro/ProPreviews';
import { useTheme } from '@/hooks/use-theme';
import { haptic } from '@/lib/haptics';
import { usePro } from '@/lib/pro';
import { PRO_PLAN_IDS, yearlySaving, type PlanOffer, type ProPlan } from '@/lib/purchases';

export const PRO_FEATURES = [
  { preview: 'widgets', title: 'Home-screen widgets', text: 'Safe to spend, your budget and what is coming up, on the home screen and the iPhone Lock Screen.' },
  { preview: 'budget', title: 'Budget extras', text: 'Fill your budget from the last 3 months, carry over what is left, your own groups, and as many savings goals as you like.' },
  { preview: 'reports', title: 'Charts and reports', text: 'Every chart on Home, including budget history, and quarterly and yearly reports with budget vs actual and a PDF you can share.' },
  { preview: 'colours', title: 'Your colours', text: 'Change the whole app: the calm white look, or Ocean, Sunset, Graphite, Midnight, Rose, Desert and Lagoon.' },
  { preview: 'import', title: 'Statement import', text: 'CSV, Excel, OFX, PDF, photos and shared text, read on your phone. Files never leave it. Your first import is free.' },
  { preview: 'accounts', title: 'Several accounts', text: 'More bank and cash accounts, moving money between them, the account of each item and a default account.' },
] as const satisfies readonly { preview: PreviewName; title: string; text: string }[];

const FREE_NOTE =
  'Planning, the forecast, your budget, 2 savings goals, debts, cheques, alerts, profiles, the lock and backups stay free.';

const storeName = () => (process.env.EXPO_OS === 'ios' ? 'the App Store' : 'Google Play');

const PLAN_NAME: Record<ProPlan, string> = { monthly: 'Monthly', yearly: 'Yearly', lifetime: 'Lifetime' };

/** The small line under a plan's name. */
function planSubtitle(p: PlanOffer): string {
  if (p.plan === 'lifetime') return 'Pay once, keep it';
  if (p.trialDays) return `${p.trialDays} days free, then ${p.plan === 'yearly' ? 'yearly' : 'monthly'}`;
  return 'Cancel any time';
}

/** The words on the buy button for a plan. */
export function buyLabel(p: PlanOffer): string {
  if (p.trialDays) return 'Start free trial';
  if (p.plan === 'lifetime') return `Buy for ${p.price}`;
  return `Subscribe for ${p.price} a ${p.plan === 'yearly' ? 'year' : 'month'}`;
}

/** What the plan costs and how it renews, under the buy button (the stores require it in plain words). */
export function finePrint(p: PlanOffer, store = storeName()): string {
  if (p.plan === 'lifetime') return `One payment of ${p.price}. Not a subscription: nothing renews.`;
  const period = p.plan === 'yearly' ? 'a year' : 'a month';
  const start = p.trialDays ? `${p.trialDays} days free, then ${p.price} ${period}.` : `${p.price} ${period}.`;
  return `${start} Renews automatically until you cancel in ${store}, at least 24 hours before the ${p.trialDays ? 'trial or period' : 'period'} ends. Cancel any time.`;
}

async function open(url: string, what: string) {
  try {
    await Linking.openURL(url);
  } catch {
    Alert.alert(`Could not open ${what}`, 'Check that this phone has an app that can open it, then try again.');
  }
}

/** The swipeable strip of what Pro adds, with dots. */
function FeatureStrip() {
  const c = useTheme();
  const { width } = useWindowDimensions();
  const cardW = Math.min(320, Math.round((width - Spacing.gutter * 2) * 0.88));
  const step = cardW + Spacing.two;
  const [page, setPage] = useState(0);
  return (
    <View style={{ gap: Spacing.two }}>
      <ScrollView
        horizontal
        // To the edges of the screen, so cards slide off it and are not cut at the margin.
        style={{ marginHorizontal: -Spacing.gutter }}
        showsHorizontalScrollIndicator={false}
        snapToInterval={step}
        decelerationRate="fast"
        contentContainerStyle={{ gap: Spacing.two, paddingHorizontal: Spacing.gutter }}
        onScroll={(e) => setPage(Math.max(0, Math.min(PRO_FEATURES.length - 1, Math.round(e.nativeEvent.contentOffset.x / step))))}
        scrollEventThrottle={32}
        testID="pro-features">
        {PRO_FEATURES.map((f) => (
          <Card key={f.title} style={{ width: cardW }}>
            <View accessible accessibilityLabel={`${f.title}. ${f.text}`} style={{ gap: Spacing.one }}>
              <ProPreview name={f.preview} />
              <T variant="heading" accessibilityRole="header" style={{ marginTop: Spacing.two }}>{f.title}</T>
              <T variant="caption" tone="secondary">
                {f.text}
              </T>
            </View>
          </Card>
        ))}
      </ScrollView>
      <View style={styles.dots} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        {PRO_FEATURES.map((f, i) => (
          <View key={f.title} style={[styles.dot, { backgroundColor: i === page ? c.accent : c.border }, i === page && styles.dotOn]} />
        ))}
      </View>
      <T variant="caption" tone="secondary" style={styles.center}>
        The pictures show example numbers.
      </T>
    </View>
  );
}

/** One plan as a radio row: name and terms on the left, price on the right, a "Save" badge on yearly. */
function PlanRow({ offer, selected, save, onPress }: { offer: PlanOffer; selected: boolean; save: number | null; onPress: () => void }) {
  const c = useTheme();
  const right = offer.plan === 'yearly' ? offer.perMonth : offer.plan === 'monthly' ? 'a month' : 'one time';
  const badge = offer.plan === 'yearly' ? (save ? `SAVE ${save}%` : 'BEST VALUE') : null;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="radio"
      accessibilityState={{ selected, checked: selected }}
      accessibilityLabel={`${PLAN_NAME[offer.plan]}, ${offer.price}${right ? `, ${right}` : ''}. ${planSubtitle(offer)}${badge ? `. ${badge.toLowerCase()}` : ''}`}
      testID={`pro-plan-${offer.plan}`}
      style={({ pressed }) => [
        styles.plan,
        {
          backgroundColor: selected ? withAlpha(c.accent, 0.1) : c.soft,
          borderColor: selected ? c.accent : c.border,
          opacity: pressed ? 0.85 : 1,
        },
      ]}>
      <View style={[styles.radio, { borderColor: selected ? c.accent : c.border }]}>{selected ? <View style={[styles.radioDot, { backgroundColor: c.accent }]} /> : null}</View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <T variant="heading">{PLAN_NAME[offer.plan]}</T>
        <T variant="caption" tone="secondary">
          {planSubtitle(offer)}
        </T>
      </View>
      <View style={{ alignItems: 'flex-end', flexShrink: 0 }}>
        <T variant="heading">{offer.price}</T>
        {right ? (
          <T variant="caption" tone="secondary">
            {right}
          </T>
        ) : null}
      </View>
      {badge ? (
        <View style={[styles.badge, { backgroundColor: c.negative }]} testID="pro-save">
          <T variant="caption" style={{ color: c.onNegative, fontWeight: '800' }}>
            {badge}
          </T>
        </View>
      ) : null}
    </Pressable>
  );
}

/** For Google Play's reviewers: a small link that opens a field for their code (Android only). */
function CodeEntry({ redeem }: { redeem: (code: string) => Promise<boolean> }) {
  const [open, setOpen] = useState(false);
  const [code, setCode] = useState('');
  if (!open) return <Button label="Have a code?" variant="plain" onPress={() => setOpen(true)} testID="pro-code-open" />;
  return (
    <View style={{ gap: Spacing.two }}>
      <TextField label="Code" value={code} onChangeText={setCode} testID="pro-code" />
      <Button label="Use code" variant="secondary" onPress={() => void redeem(code)} disabled={!code.trim()} testID="pro-code-use" />
    </View>
  );
}

export default function ProScreen() {
  const c = useTheme();
  const pro = usePro();
  const [chosen, setChosen] = useState<ProPlan>('yearly');
  const offer = pro.plans.find((p) => p.plan === chosen) ?? pro.plans.find((p) => p.plan === 'yearly') ?? pro.plans[0] ?? null;
  const save = yearlySaving(pro.plans);
  const sub = pro.plan === 'monthly' || pro.plan === 'yearly';

  return (
    <Screen
      testID="pro-screen"
      hero={
        <View style={{ gap: Spacing.one }} testID="pro-hero">
          <ScreenHeader onField title={pro.isPro ? 'Pro is unlocked' : 'Plan better. No ads.'} />
          <T style={{ color: c.fieldSub }}>
            {pro.isPro
              ? pro.plan === 'lifetime'
                ? 'Lifetime Pro: paid once, yours to keep. Thank you for supporting Money Planner.'
                : 'Thank you for supporting Money Planner. Everything below is yours on this phone.'
              : 'Widgets, budget extras, reports, statement import and your own app colour.'}
          </T>
        </View>
      }>
      <Stack.Screen options={{ title: 'Money Planner Pro' }} />

      <FeatureStrip />

      {pro.message ? (
        <View accessibilityLiveRegion="polite" accessibilityRole="alert" testID="pro-message">
          <T>{pro.message}</T>
        </View>
      ) : null}

      {pro.isPro ? (
        sub && pro.plan ? (
          <View style={{ gap: Spacing.two }}>
            <T tone="secondary" testID="pro-plan-on">{`You're on the ${PLAN_NAME[pro.plan].toLowerCase()} plan. Change or cancel it in ${storeName()}.`}</T>
            <Button
              label="Manage subscription"
              variant="secondary"
              onPress={() => open(manageSubscriptionUrl(PRO_PLAN_IDS[pro.plan as ProPlan]), storeName())}
              accessibilityHint={`Opens your subscriptions in ${storeName()}`}
              testID="pro-manage"
            />
          </View>
        ) : null
      ) : pro.loading ? (
        <ActivityIndicator accessibilityLabel="Checking Pro" />
      ) : pro.available ? (
        <View style={{ gap: Spacing.two }}>
          {pro.plans.length ? (
            <View accessibilityRole="radiogroup" style={{ gap: Spacing.two, paddingTop: Spacing.two }} testID="pro-plans">
              {(['yearly', 'monthly', 'lifetime'] as ProPlan[]).map((plan) => {
                const o = pro.plans.find((p) => p.plan === plan);
                return o ? <PlanRow key={plan} offer={o} selected={offer?.plan === plan} save={save} onPress={() => {
                      haptic.select();
                      setChosen(plan);
                    }} /> : null;
              })}
            </View>
          ) : (
            <T tone="secondary" testID="pro-prices-loading">
              Getting prices from {storeName()}…
            </T>
          )}
          <Button
            label={offer ? buyLabel(offer) : 'Unlock Pro'}
            onPress={() => offer && pro.buy(offer.plan)}
            disabled={pro.busy || !offer}
            accessibilityHint={offer ? finePrint(offer) : 'Prices are still loading'}
            testID="pro-buy"
          />
          {offer ? (
            <T variant="caption" tone="secondary" style={styles.center} testID="pro-fine-print">
              {finePrint(offer)}
            </T>
          ) : null}
          <T variant="caption" tone="secondary" style={styles.center}>
            Paid through {storeName()} with your store account. Money Planner never sees your payment details.
          </T>
          <View style={styles.links}>
            <Button label="Restore purchase" variant="plain" onPress={pro.restore} disabled={pro.busy} accessibilityHint="Unlocks Pro again if this store account already bought it" testID="pro-restore" />
            <Button label="Terms" variant="plain" onPress={() => open(termsUrl(), 'the terms')} accessibilityHint="Opens in your browser" testID="pro-terms" />
            {PRIVACY_POLICY_URL ? (
              <Button label="Privacy" variant="plain" onPress={() => open(PRIVACY_POLICY_URL as string, 'the privacy policy')} accessibilityHint="Opens in your browser" testID="pro-privacy" />
            ) : null}
          </View>
        </View>
      ) : (
        <T tone="secondary" testID="pro-unavailable">
          Pro can&apos;t be bought in this version of the app. Install Money Planner from Google Play or the App Store to unlock it.
        </T>
      )}

      {!pro.isPro && !pro.loading && pro.redeem ? <CodeEntry redeem={pro.redeem} /> : null}

      <T variant="caption" tone="secondary" style={styles.center} testID="pro-free-note">
        {FREE_NOTE}
      </T>
    </Screen>
  );
}

const styles = StyleSheet.create({
  dots: { flexDirection: 'row', justifyContent: 'center', gap: 6 },
  dot: { width: 7, height: 7, borderRadius: 4 },
  dotOn: { width: 20 },
  plan: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two, padding: Spacing.three, borderRadius: Radius.lg, borderWidth: 2 },
  radio: { width: 24, height: 24, borderRadius: 12, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  radioDot: { width: 12, height: 12, borderRadius: 6 },
  badge: { position: 'absolute', top: -12, right: Spacing.three, paddingHorizontal: 10, paddingVertical: 2, borderRadius: Radius.pill },
  center: { textAlign: 'center' },
  links: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: Spacing.one },
});
