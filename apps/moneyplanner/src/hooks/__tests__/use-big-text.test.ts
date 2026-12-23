import { renderHook } from '@testing-library/react-native';
import { Dimensions } from 'react-native';

import { useBigText } from '../use-big-text';

const size = Dimensions.get('window');
const at = async (width: number, fontScale: number) => {
  Dimensions.set({ window: { width, height: 800, scale: 2, fontScale } });
  return (await renderHook(() => useBigText())).result.current;
};
afterAll(() => Dimensions.set({ window: size }));

it('is on only when enlarged text leaves too little width for a name and an amount', async () => {
  expect(await at(320, 1)).toBe(false);
  expect(await at(390, 1.35)).toBe(false);
  expect(await at(320, 1.3)).toBe(true);
  expect(await at(390, 2)).toBe(true);
  expect(await at(800, 2)).toBe(false);
});
