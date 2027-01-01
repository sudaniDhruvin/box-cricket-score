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
 * Bottom insets from this height (dp) up are Android's 2 or 3 button bar
 * (48); the gesture pill (about 24) and the iPhone home indicator (34) are
 * shorter.
 */
const BUTTON_BAR_MIN_INSET = 40;

/**
 * Space to keep under the banner. With a gesture pill there is none: the ad
 * goes to the very bottom of the screen and the pill is drawn over its edge.
 * System buttons would cover the ad and take its taps, so it stays above them.
 */
export function bannerBottomPadding(bottomInset: number): number {
  return bottomInset >= BUTTON_BAR_MIN_INSET ? bottomInset : 0;
}

/**
 * The adaptive banner anchored to the bottom of a screen (paced, tiered).
 *
 * The app draws edge to edge, so the banner sits at the very bottom, inside
 * the gesture area (see `bannerBottomPadding`). On a tab screen it sits on the
 * tab bar instead. Nothing is drawn until an ad is in, so a screen without one
 * keeps its own bottom padding (see `onVisibilityChange`).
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
          ? [styles.strip, { paddingBottom: aboveTabBar ? 0 : bannerBottomPadding(insets.bottom) }]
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
