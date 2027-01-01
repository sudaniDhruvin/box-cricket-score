import React, { useCallback, useEffect, useRef, useState } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { BannerAd, BannerAdSize } from 'react-native-google-mobile-ads';
import { Ads } from './ads';
import { isAdFree, useAdsStore } from './adsStore';
import { classifyAdError } from './adPacing';

type AdBannerProps = {
  /** Home's empty-state units instead of the sticky banner's. */
  home?: boolean;
  /** Set for the banner in place of a missing native ad: the width (dp) of its slot. */
  backupWidth?: number;
  /** Fired when a banner is on screen, and again when it is removed. */
  onVisibilityChange?: (visible: boolean) => void;
  style?: StyleProp<ViewStyle>;
};

/** About the height of the native card it stands in for (dp). */
const BACKUP_MAX_HEIGHT = 120;

/**
 * A banner that tries the configured unit tiers once (high floor → low
 * floor), then reports a no-fill and waits (see AdPacing) instead of
 * asking again on every screen. The slot stays collapsed until an ad is on
 * screen, so a failed request leaves no empty strip.
 *
 * A showing banner survives one refresh that found no ad, and any refresh
 * that failed for lack of a connection: the last ad stays. A second no-fill
 * in a row hides it, since AdMob has nothing for this phone right now.
 */
export function AdBanner({
  home = false,
  backupWidth,
  onVisibilityChange,
  style,
}: AdBannerProps) {
  const backup = backupWidth != null;
  const format = backup ? 'native_backup' : 'banner';
  const config = useAdsStore(s => s.config);
  // Not behind the splash: the launch ad goes first.
  const ready = useAdsStore(s => s.ready && s.launchSettled);
  const off = useAdsStore(s => s.off);
  const resumes = useAdsStore(s => s.resumes);
  const adFree = useAdsStore(isAdFree);
  const switchOn =
    config.isAds && !off && !adFree && (home ? config.isHomeBanner : config.isBanner);

  const units = backup ? Ads.nativeBackupUnits() : Ads.bannerUnits(home);
  const [tier, setTier] = useState(0);
  const [loaded, setLoaded] = useState(false);
  /** A request may go out (decided when the slot appears / the app returns). */
  const [requesting, setRequesting] = useState(false);
  const refreshMisses = useRef(0);

  useEffect(() => {
    if (!switchOn || !ready) {
      setRequesting(false);
      setLoaded(false);
      return;
    }
    if (!loaded && !requesting && Ads.mayRequest(format)) {
      setTier(0);
      setRequesting(true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [switchOn, ready, resumes]);

  const visible = switchOn && requesting && loaded;
  useEffect(() => {
    onVisibilityChange?.(visible);
  }, [visible, onVisibilityChange]);

  const onLoaded = useCallback(() => {
    refreshMisses.current = 0;
    setLoaded(true);
    Ads.report(format);
  }, [format]);

  const onFailed = useCallback(
    (error: Error) => {
      if (loaded) {
        // A refresh of a showing banner.
        if (classifyAdError(error) === 'network') {
          return;
        }
        refreshMisses.current += 1;
        if (refreshMisses.current < 2) {
          return;
        }
        Ads.report(format, error);
        setLoaded(false);
        setRequesting(false);
        return;
      }
      if (tier + 1 < units.length && classifyAdError(error) === 'no_fill') {
        setTier(tier + 1);
        return;
      }
      Ads.report(format, error);
      setRequesting(false);
    },
    [format, loaded, tier, units.length],
  );

  const unitId = units[Math.min(tier, units.length - 1)];
  if (!switchOn || !requesting || !unitId) {
    return null;
  }

  return (
    <View
      collapsable={false}
      pointerEvents={loaded ? 'auto' : 'none'}
      accessibilityElementsHidden={!loaded}
      importantForAccessibility={loaded ? 'auto' : 'no-hide-descendants'}
      style={loaded ? [styles.wrap, style] : styles.hidden}
      accessibilityLabel={loaded ? 'Advertisement' : undefined}>
      <BannerAd
        key={unitId}
        unitId={unitId}
        size={
          backup
            ? BannerAdSize.INLINE_ADAPTIVE_BANNER
            : config.bannerSize === 'standard'
              ? BannerAdSize.BANNER
              : BannerAdSize.ANCHORED_ADAPTIVE_BANNER
        }
        width={backupWidth}
        maxHeight={backup ? BACKUP_MAX_HEIGHT : undefined}
        onAdLoaded={onLoaded}
        onAdFailedToLoad={onFailed}
        onAdOpened={() => Ads.noteAdClicked()}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    width: '100%',
    alignItems: 'center',
  },
  hidden: {
    height: 0,
    overflow: 'hidden',
  },
});
