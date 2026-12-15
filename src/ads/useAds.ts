import { useEffect, useMemo, useRef, useState } from 'react';
import { NativeAd, NativeAdEventType } from 'react-native-google-mobile-ads';
import type { NativePlacement } from './adConfig';
import { Ads } from './ads';
import { isAdFree, useAdsStore } from './adsStore';

/**
 * The master switches as screens read them: false while ads are off for
 * this run or the person removed them for a while.
 */
export function useAdFlags() {
  const config = useAdsStore(s => s.config);
  const off = useAdsStore(s => s.off);
  const adFree = useAdsStore(isAdFree);
  return useMemo(() => {
    const on = config.isAds && !off && !adFree;
    return {
      isAds: on,
      isHomeBanner: on && config.isHomeBanner,
      isBanner: on && config.isBanner,
      isOpenApp: on && config.isOpenApp,
      isInter: on && config.isInter,
      isNative: on && config.isNative,
    };
  }, [config, off, adFree]);
}

/** Re-renders when ads become ready (and the splash is gone), the app returns, or the ad-free time starts/ends. */
function useAdTriggers() {
  // Not behind the splash: the launch ad goes first.
  const ready = useAdsStore(s => s.ready && s.launchSettled);
  const resumes = useAdsStore(s => s.resumes);
  const adFree = useAdsStore(isAdFree);
  return { ready, resumes, adFree };
}

export type NativeAdState = {
  nativeAd: NativeAd | null;
  /** Nothing will show here (off, waiting after a no-fill, or the request failed). */
  failed: boolean;
  /** Fetch a fresh ad (e.g. after the over-complete sheet closed). */
  loadNext: () => void;
};

/**
 * One native ad for `placement`. One request when the slot appears; when
 * AdMob has no ad the slot closes and stays closed until the pacing wait is
 * over and the app comes back to the front. Destroyed on unmount.
 */
export function useNativeAd(placement: NativePlacement): NativeAdState {
  const { ready, resumes, adFree } = useAdTriggers();
  const config = useAdsStore(s => s.config);
  const off = useAdsStore(s => s.off);
  const enabled = !off && !adFree && Ads.nativeOn(placement);
  const [nativeAd, setNativeAd] = useState<NativeAd | null>(null);
  const [failed, setFailed] = useState(false);
  const [generation, setGeneration] = useState(0);
  const adRef = useRef<NativeAd | null>(null);

  useEffect(() => {
    if (!enabled) {
      adRef.current?.destroy();
      adRef.current = null;
      setNativeAd(null);
      setFailed(true);
      return;
    }
    if (adRef.current) {
      return;
    }
    if (!ready || !Ads.mayRequest('native')) {
      // Not yet, or waiting after a no-fill: keep the slot closed.
      setFailed(true);
      return;
    }
    let cancelled = false;
    setFailed(false);
    NativeAd.createForAdRequest(Ads.nativeUnit())
      .then(ad => {
        Ads.report('native');
        if (cancelled) {
          ad.destroy();
          return;
        }
        ad.addAdEventListener(NativeAdEventType.CLICKED, () =>
          Ads.noteAdClicked(),
        );
        adRef.current = ad;
        setNativeAd(ad);
      })
      .catch(error => {
        Ads.report('native', error);
        if (!cancelled) {
          setFailed(true);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [enabled, ready, resumes, generation, config.nativeId]);

  useEffect(
    () => () => {
      adRef.current?.destroy();
      adRef.current = null;
    },
    [],
  );

  const loadNext = useMemo(
    () => () => {
      adRef.current?.destroy();
      adRef.current = null;
      setNativeAd(null);
      setGeneration(g => g + 1);
    },
    [],
  );

  return { nativeAd, failed: failed || !enabled, loadNext };
}
