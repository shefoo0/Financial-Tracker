// The add sheet with its button from the tab bar, for tests that open it without the whole tab layout.
import { useEffect } from 'react';

import { AddTab } from '@/features/nav/TabBar';
import { QuickAddHost, useQuickAdd } from '@/features/quickadd/QuickAdd';

function Button({ defaultDate }: { defaultDate?: string }) {
  const { setDate } = useQuickAdd();
  useEffect(() => setDate(defaultDate), [setDate, defaultDate]);
  return <AddTab />;
}

export const QuickAddButton = (props: { defaultDate?: string }) => (
  <QuickAddHost>
    <Button {...props} />
  </QuickAddHost>
);
