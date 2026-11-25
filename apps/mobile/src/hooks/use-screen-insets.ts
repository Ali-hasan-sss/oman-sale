import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useScreenInsetsContext } from '../context/screen-insets-context';

/** Approximate tab bar content height (excluding safe-area bottom). */
const TAB_BAR_CONTENT_HEIGHT = 74;
/** Extra scroll space for the center FAB overlapping content. */
const TAB_BAR_FAB_CLEARANCE = 36;
/** Gap between the floating tab bar and the screen edge / home indicator. */
export const TAB_BAR_FLOAT_GAP = 12;
export const TAB_BAR_SIDE_INSET = 14;

/**
 * Floating AppHeader stack height (margins + padding + logo),
 * excluding the status-bar inset.
 */
export const APP_HEADER_CONTENT_HEIGHT = 8 + 16 + 60 + 6;
export const APP_HEADER_SIDE_INSET = 14;

type ScreenInsetsOptions = {
  /** Override tab bar visibility for this screen (defaults to MainShell context). */
  withTabBar?: boolean;
  /** Override header visibility for this screen (defaults to MainShell context). */
  withHeader?: boolean;
};

export function useScreenInsets(options?: ScreenInsetsOptions) {
  const insets = useSafeAreaInsets();
  const { withTabBar: contextWithTabBar, withHeader: contextWithHeader } = useScreenInsetsContext();
  const withTabBar = options?.withTabBar ?? contextWithTabBar;
  const withHeader = options?.withHeader ?? contextWithHeader;

  const tabBarBottom = Math.max(insets.bottom, 10);
  const scrollBottomPadding = withTabBar
    ? TAB_BAR_CONTENT_HEIGHT + TAB_BAR_FAB_CLEARANCE + tabBarBottom + TAB_BAR_FLOAT_GAP
    : Math.max(insets.bottom, 16);

  const scrollTopPadding = withHeader ? insets.top + APP_HEADER_CONTENT_HEIGHT : 0;

  return {
    insets,
    scrollTopPadding,
    scrollBottomPadding,
    tabBarBottom,
    withHeader,
    withTabBar
  };
}
