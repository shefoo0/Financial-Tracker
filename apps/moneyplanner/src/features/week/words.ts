// The line under the week's total (Pro).
import type { WeekView } from '@/engine';
import { formatCompact } from '@/lib/money';

/** "AED 240 less than your usual week"; within 5% it is "about the same". */
export function againstUsual({ total, usual }: Pick<WeekView, 'total' | 'usual'>, currency: string): string {
  if (usual == null) return 'Your usual week shows here after two full weeks.';
  const diff = total - usual;
  if (Math.abs(diff) <= usual * 0.05) return 'About the same as your usual week';
  return `${currency} ${formatCompact(Math.abs(diff))} ${diff < 0 ? 'less' : 'more'} than your usual week`;
}
