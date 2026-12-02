// Pink theme for react-native-paper components (SegmentedButtons, Buttons,
// Cards, spinners...). Without it Paper falls back to its default purple,
// which showed up on selected buttons and press ripples.
import { MD3LightTheme } from 'react-native-paper';

const PINK = '#dc267f';
const PINK_DARK = '#b81d68';
const PINK_SOFT = '#fdeaf3';
const PINK_SOFTER = '#fff5f9';

const paperTheme = {
  ...MD3LightTheme,
  colors: {
    ...MD3LightTheme.colors,
    primary: PINK,
    onPrimary: '#ffffff',
    primaryContainer: PINK_SOFT,
    onPrimaryContainer: PINK_DARK,
    secondary: PINK,
    onSecondary: '#ffffff',
    secondaryContainer: PINK_SOFT, // selected SegmentedButtons background
    onSecondaryContainer: PINK_DARK,
    tertiary: PINK,
    onTertiary: '#ffffff',
    tertiaryContainer: PINK_SOFT,
    onTertiaryContainer: PINK_DARK,
    surfaceVariant: PINK_SOFTER,
    onSurfaceVariant: '#6b6472',
    outline: '#ddd6e1',
    outlineVariant: '#ece8ee',
    inversePrimary: '#f48fb1',
    elevation: {
      ...MD3LightTheme.colors.elevation,
      level1: PINK_SOFTER,
      level2: PINK_SOFTER,
      level3: PINK_SOFT,
    },
  },
};

export const PINK_RIPPLE = 'rgba(220, 38, 127, 0.12)';
export default paperTheme;
