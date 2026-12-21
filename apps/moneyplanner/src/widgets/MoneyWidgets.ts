// The web build and tests have no home-screen widgets (MoneyWidgets.ios.tsx and .android.tsx are the real ones).
import type { WidgetData } from '@/features/widgets/data';

export interface MoneyWidget {
  updateSnapshot(props: WidgetData): void;
}

export const MONEY_WIDGETS: MoneyWidget[] = [];
