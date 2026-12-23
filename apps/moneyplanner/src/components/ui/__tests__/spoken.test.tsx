// What a screen reader hears without looking for it: errors as they appear, and headings to jump between.
import { render, screen } from '@testing-library/react-native';
import { AccessibilityInfo } from 'react-native';

import { SectionHeader, T, TextField } from '..';

const props = { label: 'Name', value: '', onChangeText: () => {}, testID: 'x' };

it('reads a field error out once, with the name of the field', async () => {
  const say = jest.spyOn(AccessibilityInfo, 'announceForAccessibility').mockImplementation(() => {});
  const view = await render(<TextField {...props} />);
  expect(say).not.toHaveBeenCalled();
  await view.rerender(<TextField {...props} error="Enter a name." />);
  await view.rerender(<TextField {...props} error="Enter a name." />);
  expect(say.mock.calls).toEqual([['Name, error: Enter a name.']]);
  await render(<T>Plain text</T>);
  expect(say).toHaveBeenCalledTimes(1);
  say.mockRestore();
});

it('marks a section title as a heading', async () => {
  await render(<SectionHeader title="Schedule" />);
  expect(screen.getByRole('header', { name: 'Schedule' })).toBeTruthy();
});
