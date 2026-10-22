import { Platform, useWindowDimensions } from 'react-native';

export const DESKTOP_BREAKPOINT = 900;
export const WIDE_BREAKPOINT = 1280;

export function useResponsive() {
  const { width, height } = useWindowDimensions();
  const isWeb = Platform.OS === 'web';
  return {
    isWeb,
    width,
    height,
    isDesktop: isWeb && width >= DESKTOP_BREAKPOINT,
    isWide: isWeb && width >= WIDE_BREAKPOINT,
  };
}

export function columnsFor(containerWidth, { min = 1, max = 3, itemMin = 300 } = {}) {
  if (!containerWidth) return min;
  return Math.max(min, Math.min(max, Math.floor(containerWidth / itemMin)));
}
