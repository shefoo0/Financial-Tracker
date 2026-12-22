import '@/global.css';

import { Platform } from 'react-native';

// "Payday line" look (design canvas "Money Planner new look", chosen by the developer): a solid field of colour at the
// top of a screen holds the number that matters, and a plain sheet slides over it. The field's colour is the app
// colour (Looks below): green for everyone, the others and the white "calm" look with Pro.
// Contrast: text, textSecondary, accent, positive, negative and warning meet WCAG AA (4.5:1) on `background` and on
// `soft` in both schemes, and the field inks on every field (contrast.test.ts). Use positive/negative/warning together
// with a sign, word or icon, never colour alone.
/** Inks for content on a solid coloured card (HeroCard, `panel`). The same in both schemes because the cards are dark in both. */
const onHero = {
  ink: '#FFFFFF',
  inkSecondary: 'rgba(255,255,255,0.82)',
  positive: '#07663C',
  negative: '#B01E55',
  /** Chart gridlines, y/x labels, the zero line, the buffer line, the scrub cursor and the dot outline. */
  grid: 'rgba(255,255,255,0.16)',
  label: 'rgba(255,255,255,0.82)',
  zero: 'rgba(255,255,255,0.5)',
  buffer: 'rgba(255,255,255,0.85)',
  cursor: 'rgba(255,255,255,0.9)',
  dot: 'rgba(0,0,0,0.4)',
  /** Range chips: track, selected chip and its text; the small badge fill. */
  pill: 'rgba(255,255,255,0.16)',
  pillOn: '#FFFFFF',
  pillOnText: '#12142B',
  badge: 'rgba(255,255,255,0.22)',
  /** Scrub tooltip (light card): background, text, secondary text. */
  tipBg: 'rgba(255,255,255,0.96)',
  tipInk: '#12142B',
  tipSub: '#4A4D68',
  /** Shade over a profile avatar photo-like tile. */
  shade: 'rgba(0,0,0,0.18)',
} as const;

/** Colours the same in both schemes: scrims, tooltip shadow and the undo bar. */
const fixed = {
  /** Behind bottom sheets and pop-ups. */
  scrim: 'rgba(3,4,12,0.55)',
  scrimLight: 'rgba(0,0,0,0.4)',
  tooltipShadow: '0 6px 18px rgba(20,10,60,0.28)',
  /** Dark snackbar (undo bar): background, text, action. */
  toast: '#1D3A31',
  toastInk: '#FFFFFF',
  toastAction: '#8CEBC6',
  /** Thumb of a switch. */
  thumb: '#FFFFFF',
} as const;

export const Colors = {
  light: {
    text: '#10241D',
    /** The sheet and every plain screen. */
    background: '#FFFFFF',
    /** Solid surface for inputs, sheets and pressed rows. */
    backgroundElement: '#FFFFFF',
    textSecondary: '#52645C',
    border: '#DFE7E3',
    onAccent: '#FFFFFF',
    positive: '#0B6B53',
    negative: '#B3263F',
    onNegative: '#FFFFFF',
    warning: '#8A5200',
    /** The today mark and the payday dot, in every look. */
    gold: '#FFB945',
    onHero,
    ...fixed,
  },
  dark: {
    text: '#EDF6F2',
    background: '#0D1F1A',
    backgroundElement: '#132822',
    textSecondary: '#A3B8AF',
    border: '#294239',
    onAccent: '#06231B',
    positive: '#7CE3B8',
    negative: '#FF8C9B',
    onNegative: '#2A0A10',
    warning: '#FFC76B',
    gold: '#FFB945',
    onHero,
    ...fixed,
  },
} as const;

/** What the app colour decides, for one scheme. */
export interface LookColors {
  /** The solid colour at the top of a screen, headers and the opening. */
  field: string;
  fieldInk: string;
  fieldSub: string;
  /** Lines and bars drawn on the field. */
  fieldLine: string;
  /** Below zero or over budget, on the field. */
  fieldOver: string;
  /** Tracks, chips and round buttons on the field. */
  fieldFill: string;
  /** Links, bars and the selected tab, on the sheet. */
  accent: string;
  /** Primary buttons, with white text. */
  button: string;
  /** Soft panels on the sheet. */
  soft: string;
  /** Tracks, pressed rows and the selected tab's pill. */
  backgroundSelected: string;
}

const coloured = (label: string, l: [string, string, string, string], d: [string, string, string, string], soft: [string, string], selected: [string, string], pro = true) => ({
  label,
  pro,
  light: { field: l[0], fieldInk: '#FFFFFF', fieldSub: l[1], fieldLine: l[2], fieldOver: '#FFC2CA', fieldFill: 'rgba(255,255,255,0.16)', accent: l[3], button: l[3], soft: soft[0], backgroundSelected: selected[0] } as LookColors,
  dark: { field: d[0], fieldInk: '#FFFFFF', fieldSub: d[1], fieldLine: d[2], fieldOver: '#FFC2CA', fieldFill: 'rgba(255,255,255,0.16)', accent: d[3], button: l[3], soft: soft[1], backgroundSelected: selected[1] } as LookColors,
});

/** The app colours, the one list. Each: field, quiet text on it, lines on it, and the accent on the sheet. */
export const Looks = {
  green: coloured('Green', ['#0C4A3B', '#C4E3D7', '#8CEBC6', '#0B6B53'], ['#0F5444', '#C4E3D7', '#8CEBC6', '#7CE3B8'], ['#F1F6F3', '#142B24'], ['#DFECE6', '#203D33'], false),
  // Pro from here.
  calm: {
    label: 'Calm',
    pro: true,
    light: { field: '#FFFFFF', fieldInk: '#10241D', fieldSub: '#52645C', fieldLine: '#0B6B53', fieldOver: '#B3263F', fieldFill: '#EEF4F1', accent: '#0B6B53', button: '#0B6B53', soft: '#F1F6F3', backgroundSelected: '#DFECE6' } as LookColors,
    dark: { field: '#0D1F1A', fieldInk: '#EDF6F2', fieldSub: '#A3B8AF', fieldLine: '#8CEBC6', fieldOver: '#FF8C9B', fieldFill: '#1B332B', accent: '#7CE3B8', button: '#0B6B53', soft: '#142B24', backgroundSelected: '#203D33' } as LookColors,
  },
  ocean: coloured('Ocean', ['#12386B', '#C6D9F2', '#9CC8FF', '#1D4F9E'], ['#17457F', '#CBDDF5', '#9CC8FF', '#9AC4FF'], ['#F1F5FB', '#142730'], ['#DEE8F6', '#20384A']),
  sunset: coloured('Sunset', ['#7A2E12', '#F5D3C5', '#FFC3A3', '#9C3D16'], ['#8A3617', '#F8DACE', '#FFC3A3', '#FFB493'], ['#FBF4F1', '#2A2520'], ['#F5E3DB', '#43342B']),
  graphite: coloured('Graphite', ['#262E3A', '#CBD3DE', '#C9D5E4', '#3B4656'], ['#303A48', '#CFD7E2', '#C9D5E4', '#C0CCDC'], ['#F4F5F7', '#1B292A'], ['#E3E7EC', '#2D3C40']),
  midnight: coloured('Midnight', ['#231F56', '#D3D0F3', '#C0BBFF', '#3F38A0'], ['#2D2868', '#D8D5F6', '#C0BBFF', '#BDB8FF'], ['#F4F4FC', '#1B2633'], ['#E4E3F7', '#2C364C']),
  rose: coloured('Rose', ['#6E1740', '#F3CEDF', '#FFB3D1', '#9D1F59'], ['#801D4B', '#F6D4E3', '#FFB3D1', '#FFA6CC'], ['#FCF3F7', '#2A2429'], ['#F7E0EA', '#42313C']),
  desert: coloured('Desert', ['#5C3D0E', '#EFDDBE', '#F3D08F', '#7A5210'], ['#6C4913', '#F2E2C6', '#F3D08F', '#F0C57A'], ['#FAF6EE', '#27271D'], ['#F1E7D3', '#3E3A28']),
  lagoon: coloured('Lagoon', ['#0D4A58', '#C3E2EA', '#93E3F2', '#0E6577'], ['#115767', '#C8E6ED', '#93E3F2', '#7ED9EC'], ['#F0F7F9', '#12292B'], ['#DCECF0', '#1E3D41']),
};

export type LookName = keyof typeof Looks;
export const LOOK_NAMES = Object.keys(Looks) as LookName[];

/** Whether an app colour needs Pro. */
export const isProLook = (name: LookName): boolean => Looks[name].pro;

/** A stored or restored value that is no app colour becomes green. Without Pro a Pro colour shows as green (the choice is kept, so a restored purchase brings it back). */
export function lookOf(v: unknown, isPro = true): LookName {
  const name = typeof v === 'string' && (LOOK_NAMES as readonly string[]).includes(v) ? (v as LookName) : 'green';
  return !isPro && isProLook(name) ? 'green' : name;
}

/** Category and profile colours (icon tiles and avatars). Each meets AA (4.5:1) with white text on top. */
export const Palette = ['#B85A1E', '#1E4FA8', '#14855A', '#C93A4E', '#17739C', '#9A6A00', '#0F766E', '#5E6B85'] as const;

/** The opening is always the icon's green, whatever the app colour: the phone draws the same picture first. */
export const Brand = { field: '#0C4A3B', line: '#8CEBC6', gold: '#FFB945' } as const;

export const Radius = { sm: 12, md: 18, lg: 22, xl: 28, sheet: 28, pill: 999 } as const;

export type ThemeColors = (typeof Colors)['light' | 'dark'] & LookColors & {
  /** Solid cards with white text (HeroCard): the field, or green in the calm look, whose field is the paper. */
  panel: string;
};
/** Keys whose value is a single colour (not the onHero group). */
export type ThemeColor = { [K in keyof ThemeColors]: ThemeColors[K] extends string ? K : never }[keyof ThemeColors];

/** Every colour for a scheme and app colour, one object each so it can be a hook result. */
export const Themes = Object.fromEntries(
  LOOK_NAMES.map((n) => {
    const panel = Looks[n === 'calm' ? 'green' : n];
    return [n, { light: { ...Colors.light, ...Looks[n].light, panel: panel.light.field }, dark: { ...Colors.dark, ...Looks[n].dark, panel: panel.dark.field } }];
  }),
) as Record<LookName, { light: ThemeColors; dark: ThemeColors }>;

/** The app's typeface (Readex Pro, OFL: it also covers Arabic), one file per weight. */
export const FontFamily = { regular: 'ReadexPro-Regular', medium: 'ReadexPro-Medium', semibold: 'ReadexPro-SemiBold' } as const;
/** The font file for a font weight. */
export function fontFor(weight: unknown): string {
  const w = weight === 'bold' ? 700 : Number(weight) || 400;
  return w >= 700 ? FontFamily.semibold : w >= 500 ? FontFamily.medium : FontFamily.regular;
}

export const Fonts = Platform.select({
  ios: {
    /** iOS `UIFontDescriptorSystemDesignDefault` */
    sans: 'system-ui',
    /** iOS `UIFontDescriptorSystemDesignSerif` */
    serif: 'ui-serif',
    /** iOS `UIFontDescriptorSystemDesignRounded` */
    rounded: 'ui-rounded',
    /** iOS `UIFontDescriptorSystemDesignMonospaced` */
    mono: 'ui-monospace',
  },
  default: {
    sans: 'normal',
    serif: 'serif',
    rounded: 'normal',
    mono: 'monospace',
  },
  web: {
    sans: 'var(--font-display)',
    serif: 'var(--font-serif)',
    rounded: 'var(--font-rounded)',
    mono: 'var(--font-mono)',
  },
});

export const Spacing = {
  half: 2,
  one: 4,
  two: 8,
  three: 16,
  /** Left and right margin of a screen. */
  gutter: 20,
  four: 24,
  five: 32,
  six: 64,
} as const;

export const BottomTabInset = Platform.select({ ios: 50, android: 80 }) ?? 0;
export const MaxContentWidth = 800;
