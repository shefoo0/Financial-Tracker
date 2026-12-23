import { useWindowDimensions } from 'react-native';

/**
 * True when the phone's text size leaves too little width for a name and an amount side by side (such as 2x text on any
 * phone, or 1.3x on a 320-point one). Rows then put the amount under the name instead of squeezing both.
 */
export function useBigText(): boolean {
  const { width, fontScale } = useWindowDimensions();
  return fontScale > 1 && width / fontScale < 260;
}
