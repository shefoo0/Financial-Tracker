// Accessibility (milestone 4): text and status colours meet WCAG AA contrast on the sheet, on soft panels and
// on the coloured field, in every app colour, light and dark. Normal text needs 4.5:1; the accent and status colours are used for bold labels and numbers
// (large or bold text), which need 3:1, and we hold them to 4.5:1 on cards where the app uses them for words.
import { LOOK_NAMES, Looks, Palette, Themes } from '../theme';

const hex = (h: string) => {
  const v = h.replace('#', '');
  return [0, 2, 4].map((i) => parseInt(v.slice(i, i + 2), 16) / 255);
};
const lum = (h: string) => {
  const [r, g, b] = hex(h).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
export const contrast = (a: string, b: string) => {
  const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
};

/** `rgba(255,255,255,a)` over a solid colour. */
const over = (rgba: string, ground: string) => {
  if (rgba.startsWith('#')) return rgba;
  const [r, g, b, a] = rgba.match(/[\d.]+/g)!.map(Number);
  return `#${hex(ground).map((v, i) => Math.round((v * (1 - a) + ([r, g, b][i] / 255) * a) * 255).toString(16).padStart(2, '0')).join('')}`;
};

describe.each(LOOK_NAMES.flatMap((name) => (['light', 'dark'] as const).map((mode) => [name, mode] as const)))('%s, %s: contrast', (name, mode) => {
  const c = Themes[name][mode];
  const low = (pairs: [string, string, string][], min: number) => pairs.filter(([, a, b]) => contrast(a, b) < min).map(([n, a, b]) => `${n} ${contrast(a, b).toFixed(2)}`);

  it('words on the sheet and on soft panels are AA (4.5:1)', () => {
    const inks = ['text', 'textSecondary', 'accent', 'positive', 'negative', 'warning'] as const;
    expect(low(inks.flatMap((k) => [[`${k} on background`, c[k], c.background], [`${k} on soft`, c[k], c.soft]] as [string, string, string][]), 4.5)).toEqual([]);
  });
  it('words on the coloured field, and on its round buttons, are AA', () => {
    const fill = over(c.fieldFill, c.field);
    expect(low([['ink', c.fieldInk, c.field], ['sub', c.fieldSub, c.field], ['over', c.fieldOver, c.field], ['line label', c.fieldLine, c.field], ['ink on fill', c.fieldInk, fill]], 4.5)).toEqual([]);
  });
  it('buttons have AA text, and lines and bars stand out (3:1)', () => {
    expect(low([['button', '#FFFFFF', c.button], ['selected', c.onAccent, c.accent], ['destructive', c.onNegative, c.negative], ['panel', '#FFFFFF', c.panel], ['toast', c.toastInk, c.toast], ['undo', c.toastAction, c.toast]], 4.5)).toEqual([]);
    expect(low([['line', c.fieldLine, c.field], ['bar', c.accent, c.soft]], 3)).toEqual([]);
  });
});

it('white initials are AA on every category and profile colour', () => {
  for (const p of Palette) expect(contrast('#FFFFFF', p)).toBeGreaterThanOrEqual(4.5);
  expect(Object.keys(Looks)).toEqual(LOOK_NAMES);
});
