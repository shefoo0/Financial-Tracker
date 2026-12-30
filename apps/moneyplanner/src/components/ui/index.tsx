// Shared UI kit ("Payday line" look, see constants/theme.ts). One file per component
// (plus text.tsx, internal.tsx and surfaces.tsx); everything is re-exported from here.
// Every interactive element takes a `testID` (for Maestro) and has an
// accessibility label. Tap targets are at least 44pt tall. Text scales with the
// system font size.

export { T, type Tone } from './text';
export { Avatar, Card, HeroCard, IconBadge, Pill, StatTile } from './surfaces';
export { HeroAmount } from './HeroAmount';
export { Opening, OpeningStill, openingPlayed, setOpeningHold, skipOpening } from './Opening';
export { HeaderSave, headerSave } from './HeaderSave';
export { FieldButton, FieldHeightContext, fieldNow, Screen, ScreenHeader } from './Screen';
export { Sheet } from './Sheet';
export { Dialog } from './Dialog';
export { SectionHeader } from './SectionHeader';
export { Button } from './Button';
export { TextField } from './TextField';
export { KeyboardRoot } from './keyboard';
export { KeyboardDoneBar } from './KeyboardDoneBar';
export { MoneyField } from './MoneyField';
export { DateField } from './DateField';
export { type SelectOption, SelectField } from './SelectField';
export { Segmented } from './Segmented';
export { ToggleRow } from './ToggleRow';
export { ListRow } from './ListRow';
export { EmptyState } from './EmptyState';
export { Stat } from './Stat';
export { SkeletonScreen, useReduceMotion } from './Skeleton';
