// "Save" sits on the form's coloured header, so it must read on it: green words on the green header were 1.5:1.
import { fireEvent, render, screen } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';

import { LOOK_NAMES, Themes } from '@/constants/theme';
import { headerSave } from '../HeaderSave';

jest.mock('@/hooks/use-theme', () => ({ useTheme: () => jest.requireActual('@/constants/theme').Themes.green.light }));

it('draws Save in the header colours turned round, and saves', async () => {
  const onSave = jest.fn();
  const options = headerSave(onSave, 'x-save');
  await render(options.headerRight());
  const c = Themes.green.light;
  expect(StyleSheet.flatten(screen.getByText('Save').props.style).color).toBe(c.field);
  await fireEvent.press(screen.getByTestId('x-save'));
  expect(onSave).toHaveBeenCalledTimes(1);
});

it('never uses the header colour on itself, in any app colour', () => {
  for (const n of LOOK_NAMES) for (const s of ['light', 'dark'] as const) expect(Themes[n][s].field).not.toBe(Themes[n][s].fieldInk);
});

it('leaves out the grey bubble the iPhone adds', () => {
  const items = headerSave(() => {}, 'x-save').unstable_headerRightItems?.();
  expect(items?.[0]).toMatchObject({ type: 'custom', hidesSharedBackground: true });
});
