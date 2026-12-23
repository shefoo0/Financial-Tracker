import { type ReactNode } from 'react';
import { StyleSheet } from 'react-native';

import { Spacing } from '@/constants/theme';
import { Panel } from './internal';
import { T } from './text';

export function EmptyState({ title, message, action }: { title: string; message: string; action?: ReactNode }) {
  return (
    <Panel style={styles.empty}>
      <T variant="heading" accessibilityRole="header" style={{ textAlign: 'center' }}>
        {title}
      </T>
      <T tone="secondary" style={{ textAlign: 'center' }}>
        {message}
      </T>
      {action}
    </Panel>
  );
}

const styles = StyleSheet.create({
  empty: { alignItems: 'center', gap: Spacing.two, paddingVertical: Spacing.five, paddingHorizontal: Spacing.three },
});
