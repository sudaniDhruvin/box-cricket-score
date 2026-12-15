import { BottomTabBarHeightContext } from '@react-navigation/bottom-tabs';
import React, { useCallback, useContext, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AdBanner } from '../ads';
import { colors } from '../theme/colors';
import { hp } from '../utils';

type StickyBottomBannerAdProps = {
  /** Fired when a banner is on screen, and again when it is removed. */
  onVisibilityChange?: (visible: boolean) => void;
  /** Home's own ad units. */
  home?: boolean;
};

/**
 * The adaptive banner anchored to the bottom of a screen (paced, tiered).
 *
 * The app draws edge to edge, so the screen runs under the system navigation
 * bar (gesture pill or 3 buttons). The strip takes that inset itself: the ad
 * sits just above the bar, never under it, and the strip's background fills
 * the area behind the bar. On a tab screen the tab bar does that instead. Nothing is drawn until an ad is in, so a screen
 * without one keeps its own bottom padding (see `onVisibilityChange`).
 */
export function StickyBottomBannerAd({
  onVisibilityChange,
  home = false,
}: StickyBottomBannerAdProps) {
  const insets = useSafeAreaInsets();
  // On a tab screen the tab bar below already keeps clear of the system bar.
  const aboveTabBar = useContext(BottomTabBarHeightContext) != null;
  const [visible, setVisible] = useState(false);
  const onChange = useCallback(
    (next: boolean) => {
      setVisible(next);
      onVisibilityChange?.(next);
    },
    [onVisibilityChange],
  );

  return (
    <View
      style={
        visible
          ? [styles.strip, { paddingBottom: aboveTabBar ? 0 : insets.bottom }]
          : undefined
      }
    >
      <AdBanner home={home} onVisibilityChange={onChange} />
    </View>
  );
}

const styles = StyleSheet.create({
  strip: {
    alignItems: 'center',
    backgroundColor: colors.background,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
    paddingTop: hp(0.6),
  },
});
