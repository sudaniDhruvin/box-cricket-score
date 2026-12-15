import { create } from 'zustand';
import { AD_CONFIG_FALLBACK, type AdConfig } from './adConfig';

/** What the screens react to. Written only by ads.ts. */
export type AdsState = {
  /** Consent allows ad requests and the SDK has started. */
  ready: boolean;
  /** No ad at all in this run (off in the console, or first session with it off). */
  off: boolean;
  config: AdConfig;
  /** Epoch ms until which the person removed ads (rewarded); 0 when not. */
  adFreeUntil: number;
  /** That ad-free time is an "ad-free match": it ends when the match does (or at adFreeUntil, a cap). */
  adFreeMatch: boolean;
  /**
   * No splash is over the app: the launch interstitial is decided (shown,
   * missed, or not possible), and no return splash is up. Banners and native
   * ads wait for it: nothing is requested while hidden behind the splash,
   * and the splash's ad gets the connection to itself.
   */
  launchSettled: boolean;
  /** Counts returns to the foreground: paced ad slots listen to ask again. */
  resumes: number;
  /** The law needs a way to change consent (EEA/UK): show "Ad privacy options". */
  privacyOptionsRequired: boolean;
};

export const useAdsStore = create<AdsState>(() => ({
  ready: false,
  off: false,
  config: AD_CONFIG_FALLBACK,
  adFreeUntil: 0,
  adFreeMatch: false,
  launchSettled: false,
  resumes: 0,
  privacyOptionsRequired: false,
}));

/** True while the person has removed ads and that time is not over. */
export const isAdFree = (s: Pick<AdsState, 'adFreeUntil'>) =>
  s.adFreeUntil > Date.now();
