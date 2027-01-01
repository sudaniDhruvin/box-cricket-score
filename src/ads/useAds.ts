import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { NativeAd, NativeAdEventType } from 'react-native-google-mobile-ads';
import { nativeBackupOn, type NativePlacement } from './adConfig';
import { Ads } from './ads';
import { isAdFree, useAdsStore } from './adsStore';
import { NativePool } from './nativePool';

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
      isAppOpen: on && config.isAppOpen,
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

/** Native ads somebody has seen: not to be shown again in another slot. */
const seenAds = new WeakSet<NativeAd>();

const nativePool = new NativePool<NativeAd>({
  load: async unit => {
    const ad = await NativeAd.createForAdRequest(unit);
    ad.addAdEventListener(NativeAdEventType.IMPRESSION, () => seenAds.add(ad));
    ad.addAdEventListener(NativeAdEventType.CLICKED, () => Ads.noteAdClicked());
    return ad;
  },
  mayRequest: () => Ads.mayRequest('native'),
  report: error => Ads.report('native', error),
});

export type NativeAdState = {
  nativeAd: NativeAd | null;
  /** This spot may show an ad in this run (it may still find none). */
  enabled: boolean;
  /** No native ad will show here (off, waiting after a no-fill, or the request failed). */
  failed: boolean;
  /** Show a banner here instead: no native ad came, or not in time (`nativeBackupScreens`). */
  backup: boolean;
  /** Fetch a fresh ad (e.g. after the over-complete sheet closed). */
  loadNext: () => void;
};

/**
 * One native ad for `placement`, from the shared {@link NativePool}. When
 * AdMob has no ad the slot closes, or turns to its backup banner, and stays
 * so until the pacing wait is over and the app comes back to the front. An ad
 * that comes too late is kept for the next slot.
 */
export function useNativeAd(placement: NativePlacement): NativeAdState {
  const { ready, resumes, adFree } = useAdTriggers();
  const config = useAdsStore(s => s.config);
  const off = useAdsStore(s => s.off);
  const enabled = !off && !adFree && Ads.nativeOn(placement);
  const hasBackup = enabled && nativeBackupOn(config, placement);
  const [nativeAd, setNativeAd] = useState<NativeAd | null>(null);
  const [failed, setFailed] = useState(false);
  const [backup, setBackup] = useState(false);
  const [generation, setGeneration] = useState(0);
  const adRef = useRef<{ ad: NativeAd; unit: string } | null>(null);

  const release = useCallback(() => {
    const held = adRef.current;
    adRef.current = null;
    if (held) {
      nativePool.giveBack(held.ad, held.unit, seenAds.has(held.ad));
    }
  }, []);

  useEffect(() => {
    if (!enabled) {
      release();
      setNativeAd(null);
      setFailed(true);
      setBackup(false);
      return;
    }
    // The backup banner stays once it has the slot: no swapping under a finger.
    if (adRef.current || (backup && hasBackup)) {
      return;
    }
    setBackup(false);
    if (!ready) {
      setFailed(true);
      return;
    }
    setFailed(false);
    let timer: ReturnType<typeof setTimeout> | undefined;
    const giveUp = () => {
      clearTimeout(timer);
      setFailed(true);
      setBackup(hasBackup);
    };
    const unit = Ads.nativeUnit();
    const cancel = nativePool.take(
      unit,
      ad => {
        clearTimeout(timer);
        adRef.current = { ad, unit };
        setNativeAd(ad);
      },
      giveUp,
    );
    if (hasBackup && !adRef.current) {
      timer = setTimeout(() => {
        cancel();
        giveUp();
      }, config.nativeWaitMs);
    }
    return () => {
      clearTimeout(timer);
      cancel();
    };
    // `backup` is only read: turning to the banner must not ask again.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled, hasBackup, ready, resumes, generation, config.nativeId, release]);

  useEffect(() => release, [release]);

  const loadNext = useCallback(() => {
    release();
    setNativeAd(null);
    setBackup(false);
    setGeneration(g => g + 1);
  }, [release]);

  return {
    nativeAd,
    enabled,
    failed: failed || !enabled,
    backup: backup && hasBackup,
    loadNext,
  };
}
