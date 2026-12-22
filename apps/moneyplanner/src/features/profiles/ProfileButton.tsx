// The profile controls on the coloured field: the avatar on Home (opens Settings; press and hold to switch profile),
// and the pill with the name in Settings (opens the switcher).
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable } from 'react-native';

import { Avatar, T } from '@/components/ui';
import { Radius, Spacing } from '@/constants/theme';
import { LineIcon } from '@/features/budget/visuals';
import { useProfiles } from '@/data/profiles/ProfileProvider';
import { useTheme } from '@/hooks/use-theme';
import { ProfileSwitcherSheet } from './ProfileSwitcherSheet';

export function ProfileButton({ testID = 'profile-button' }: { testID?: string }) {
  const c = useTheme();
  const { active } = useProfiles();
  const [open, setOpen] = useState(false);
  return (
    <>
      <Pressable
        onPress={() => setOpen(true)}
        accessibilityRole="button"
        accessibilityLabel={`Profile: ${active.name}. Switch profile`}
        testID={testID}
        style={({ pressed }) => ({
          flexDirection: 'row',
          alignItems: 'center',
          gap: Spacing.two,
          minHeight: 44,
          maxWidth: 200,
          paddingVertical: Spacing.one,
          paddingLeft: Spacing.one,
          paddingRight: Spacing.three,
          borderRadius: Radius.pill,
          backgroundColor: c.fieldFill,
          opacity: pressed ? 0.7 : 1,
        })}>
        <Avatar name={active.name} color={active.color} size={36} />
        <T variant="label" numberOfLines={1} style={{ flexShrink: 1, color: c.fieldInk }} maxFontSizeMultiplier={1.4}>
          {active.name}
        </T>
        <LineIcon name="down" size={14} color={c.fieldSub} strokeWidth={2.4} />
      </Pressable>
      <ProfileSwitcherSheet visible={open} onClose={() => setOpen(false)} />
    </>
  );
}

/** The picture at the top of Home: Settings lives behind it. */
export function AvatarButton() {
  const c = useTheme();
  const router = useRouter();
  const { active } = useProfiles();
  const [open, setOpen] = useState(false);
  return (
    <>
      <Pressable
        onPress={() => router.push('/settings')}
        onLongPress={() => setOpen(true)}
        accessibilityRole="button"
        accessibilityLabel="Settings"
        accessibilityHint={`Profile ${active.name}. Press and hold to switch profile.`}
        accessibilityActions={[{ name: 'longpress', label: 'Switch profile' }]}
        onAccessibilityAction={() => setOpen(true)}
        testID="home-settings"
        hitSlop={6}
        style={({ pressed }) => ({ width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: c.fieldFill, opacity: pressed ? 0.7 : 1 })}>
        <Avatar name={active.name} color={active.color} size={36} />
      </Pressable>
      <ProfileSwitcherSheet visible={open} onClose={() => setOpen(false)} />
    </>
  );
}
