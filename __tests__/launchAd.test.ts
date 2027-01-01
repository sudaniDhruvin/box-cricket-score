import { AppOpenAd, InterstitialAd } from 'react-native-google-mobile-ads';
import { Ads, useAdsStore } from '../src/ads';
import { AD_CONFIG_FALLBACK } from '../src/ads/adConfig';

type Listener = (payload?: unknown) => void;

/** An ad that loads and opens at once, and closes when shown. */
function workingAd() {
  const listeners = new Map<string, Set<Listener>>();
  const emit = (type: string) => listeners.get(type)?.forEach(l => l());
  return {
    load: jest.fn(() => emit('loaded')),
    show: jest.fn(async () => {
      emit('opened');
      emit('closed');
    }),
    removeAllListeners: jest.fn(),
    addAdEventListener: (type: string, listener: Listener) => {
      if (!listeners.has(type)) listeners.set(type, new Set());
      listeners.get(type)!.add(listener);
      return () => listeners.get(type)!.delete(listener);
    },
  };
}

it('shows an App Open ad on return, never an interstitial, and not again within the gap', async () => {
  const ad = workingAd();
  jest.spyOn(AppOpenAd, 'createForAdRequest').mockReturnValue(ad as unknown as AppOpenAd);
  const interstitial = jest.spyOn(InterstitialAd, 'createForAdRequest');
  jest.spyOn(Ads, 'start').mockResolvedValue();
  // The app is in front (Jest has no real app state).
  (Ads as unknown as { appState: string }).appState = 'active';
  useAdsStore.setState({ ready: true, off: false, adFreeUntil: 0, config: AD_CONFIG_FALLBACK });

  expect(Ads.returnAdDue(29_000)).toBe(false);
  expect(Ads.returnAdDue(31_000)).toBe(true);
  expect(await Ads.showLaunchAd(undefined, 'return')).toBe(true);
  expect(ad.show).toHaveBeenCalledTimes(1);
  expect(interstitial).not.toHaveBeenCalled();

  const later = Date.now() + 30_000;
  const now = jest.spyOn(Date, 'now').mockReturnValue(later);
  // Pacing holds the real clock from when it was made.
  (Ads.pacing as unknown as { now: () => number }).now = () => Date.now();
  expect(Ads.returnAdDue(31_000)).toBe(false);
  expect(Ads.launchAdPossible()).toBe(false);
  // Leaving within the gap still allows an ad on a return after it.
  Ads.setRoute('Home');
  expect(Ads.returnAdPossible()).toBe(true);
  Ads.setRoute('NewMatch');
  expect(Ads.returnAdPossible()).toBe(false);
  now.mockReturnValue(later + AD_CONFIG_FALLBACK.fullScreenGapSec * 1000);
  expect(Ads.returnAdDue(31_000)).toBe(true);

  useAdsStore.setState({ config: { ...AD_CONFIG_FALLBACK, isAppOpen: false } });
  expect(Ads.returnAdDue(31_000)).toBe(false);
  now.mockRestore();
});
