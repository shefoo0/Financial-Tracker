import { Themes, type ThemeColors } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { useLook } from '@/hooks/use-look';

/** Every colour for the current light or dark scheme and the app colour. */
export function useTheme(): ThemeColors {
  const scheme = useColorScheme();
  return Themes[useLook()][scheme === 'dark' ? 'dark' : 'light'];
}
