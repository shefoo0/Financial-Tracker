import '@/global.css';

import { Platform } from 'react-native';

// 2026 redesign ("Bold cards + Glass fintech", design/redesign-2026.png), main colour emerald (developer's choice):
// an aurora background, frosted glass cards and a gradient hero card.
// Contrast: text, textSecondary, accent, positive, negative and warning meet
// WCAG AA (4.5:1) on `background` and on `glass` over the aurora in both
// schemes. Use positive/negative/warning together with a sign, word or icon,
// never colour alone. White text meets AA on every hero gradient stop.
/**
 * Ink and chart colours for content drawn on a gradient hero card (white text, white-ish chart lines, a light
 * tooltip). The same in both schemes because the gradients are. Every ink meets AA on every gradient stop.
 */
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
  /** Scrub tooltip (light card on the gradient): background, text, secondary text. */
  tipBg: 'rgba(255,255,255,0.96)',
  tipInk: '#12142B',
  tipSub: '#4A4D68',
  /** Decorative highlight blob on the hero card. */
  sheen: 'rgba(255,255,255,0.12)',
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
  toast: '#1B1E3F',
  toastInk: '#FFFFFF',
  toastAction: '#34D399',
  /** Thumb of a switch. */
  thumb: '#FFFFFF',
} as const;

export const Colors = {
  light: {
    text: '#12142B',
    background: '#F4F5FB',
    /** Solid surface for inputs, sheets and pressed rows. */
    backgroundElement: '#FFFFFF',
    backgroundSelected: '#DCF2E9',
    textSecondary: '#555A75',
    border: '#DCDDEB',
    accent: '#0B7A5E',
    onAccent: '#FFFFFF',
    positive: '#087A48',
    negative: '#D02A64',
    onNegative: '#FFFFFF',
    warning: '#9A5C00',
    /** Frosted glass card fill and its hairline border. */
    glass: 'rgba(255,255,255,0.66)',
    glassBorder: 'rgba(255,255,255,0.95)',
    /** Soft shadow under glass cards (light mode only; dark uses the border). */
    shadow: 'rgba(14,80,60,0.10)',
    /** Three aurora blobs behind every screen: top-left, right, bottom-left. */
    aurora: ['#CDEFE2', '#D7E8FF', '#E3F6D8'],
    /** Main gradient (emerald): primary buttons, selected options, the + button; white text on top (AA). */
    hero: ['#0A6B53', '#0B7A5E', '#11866A'],
    /** Glow colour for chart lines and the selected tab. */
    glow: '#0B7A5E',
    tabBar: 'rgba(255,255,255,0.80)',
    onHero,
    ...fixed,
  },
  dark: {
    text: '#EEF2FF',
    background: '#070914',
    backgroundElement: '#151831',
    backgroundSelected: '#17342C',
    textSecondary: '#A9B0CC',
    border: '#2C3152',
    accent: '#34D399',
    onAccent: '#052E22',
    positive: '#3EE39A',
    negative: '#FF6B9A',
    onNegative: '#2A0A14',
    warning: '#FFC25A',
    glass: 'rgba(255,255,255,0.07)',
    glassBorder: 'rgba(255,255,255,0.14)',
    shadow: 'rgba(0,0,0,0)',
    aurora: ['#0B4D3E', '#123A66', '#0B5A52'],
    hero: ['#0A6B53', '#0B7A5E', '#11866A'],
    glow: '#34D399',
    tabBar: 'rgba(10,12,24,0.85)',
    onHero,
    ...fixed,
  },
} as const;


/**
 * Backgrounds for the dashboard balance card. 'plain' is solid white (light) or near-black (dark) with the normal text
 * colours; the others are gradients with white text (every stop has at least 4.5:1 contrast with white).
 */
/** Line colours of the balance chart: the recorded (actual, solid) and the forecast (dashed) parts. */
export interface ChartLineColors {
  actual: string;
  forecast: string;
}
const onGradient: ChartLineColors = { actual: '#FFFFFF', forecast: '#FFE45C' };
const onGradientBoth = { light: onGradient, dark: onGradient };

/**
 * Two clearly different hues per card style (plus solid vs dashed, so colour-blind users can tell them apart).
 * Plain light: deep ink blue vs the emerald accent; plain dark: white vs the emerald accent; gradients: white vs a warm yellow.
 * Every colour is at least 3:1 against its card (graphics), checked in ChartStyleSetting.test.
 */
export const ChartStyles = {
  plain: { label: 'Plain', gradient: null, lines: { light: { actual: '#1E3A8A', forecast: '#0B7A5E' }, dark: { actual: '#FFFFFF', forecast: '#34D399' } } },
  ocean: { label: 'Ocean', gradient: ['#1F4FD8', '#1670C7', '#0B7F8F'], lines: onGradientBoth },
  emerald: { label: 'Emerald', gradient: ['#0E7A4F', '#0A7F62', '#0A7E86'], lines: onGradientBoth },
  sunset: { label: 'Sunset', gradient: ['#B45309', '#C2410C', '#B91C1C'], lines: onGradientBoth },
  graphite: { label: 'Graphite', gradient: ['#1F2937', '#374151'], lines: onGradientBoth },
  // Pro styles (a one-time unlock; free users see them with a lock).
  midnight: { label: 'Midnight', gradient: ['#1E1B4B', '#312E81', '#1E3A8A'], lines: onGradientBoth, pro: true },
  rose: { label: 'Rose', gradient: ['#9D174D', '#BE185D', '#86198F'], lines: onGradientBoth, pro: true },
  desert: { label: 'Desert', gradient: ['#92400E', '#A16207', '#854D0E'], lines: onGradientBoth, pro: true },
  lagoon: { label: 'Lagoon', gradient: ['#0E7490', '#0F766E', '#1D4ED8'], lines: onGradientBoth, pro: true },
} satisfies Record<string, { label: string; gradient: readonly string[] | null; lines: { light: ChartLineColors; dark: ChartLineColors }; pro?: boolean }>;

/** The card styles, derived from ChartStyles (the one list). */
export type ChartStyleName = keyof typeof ChartStyles;
export const CHART_STYLE_NAMES = Object.keys(ChartStyles) as ChartStyleName[];

/** Whether a card style needs Pro. */
export const isProChartStyle = (name: ChartStyleName): boolean => 'pro' in ChartStyles[name] && ChartStyles[name].pro === true;

/**
 * A stored or restored value that is no longer a card style (e.g. the removed 'violet') becomes 'plain'. With
 * `isPro` false, a Pro style shows as 'plain' (the setting is kept, so a restored purchase brings it back).
 */
export function chartStyleOf(v: unknown, isPro = true): ChartStyleName {
  const name = typeof v === 'string' && (CHART_STYLE_NAMES as readonly string[]).includes(v) ? (v as ChartStyleName) : 'plain';
  return !isPro && isProChartStyle(name) ? 'plain' : name;
}

/** Solid card colours for the 'plain' style. */
export const PlainCard = { light: { bg: '#FFFFFF', border: '#DCDDEB' }, dark: { bg: '#0B0D14', border: '#2C3152' } } as const;

/** Category and profile colours (icon tiles and avatars). Each meets AA (4.5:1) with white text on top. */
export const Palette = ['#B85A1E', '#1E4FA8', '#14855A', '#C93A4E', '#17739C', '#9A6A00', '#0F766E', '#5E6B85'] as const;

export const Radius = { sm: 12, md: 18, lg: 22, xl: 28, pill: 999 } as const;

/** Keys whose value is a single colour (not the aurora/hero lists or the onHero group). */
export type ThemeColor = {
  [K in keyof typeof Colors.light]: (typeof Colors.light)[K] extends string ? K : never;
}[keyof typeof Colors.light];
export type ThemeColors = (typeof Colors)['light'] | (typeof Colors)['dark'];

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
  four: 24,
  five: 32,
  six: 64,
} as const;

export const BottomTabInset = Platform.select({ ios: 50, android: 80 }) ?? 0;
export const MaxContentWidth = 800;
