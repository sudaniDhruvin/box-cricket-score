/**
 * Ad settings. Every value comes from the Firebase Remote Config key `ads`
 * (one JSON object) and falls back to {@link AD_CONFIG_FALLBACK} field by
 * field: a console value that is missing or of the wrong type only resets
 * that one setting, never the whole config.
 *
 * The original flags (isAds, isHomeBanner, isBanner, isInter, isNative) keep
 * their names, so the JSON already in the console still works. Keep the sixth,
 * isOpenApp, in that JSON too: older versions of the app need all six.
 * Every other field is optional.
 *
 * The values last received are kept on the phone (see ads.ts), so the next
 * start has the console's settings at once, without waiting for Firebase.
 *
 * The AdMob App ID cannot come from here: Android reads it from
 * AndroidManifest.xml (app.json) before any JS runs.
 */

/** Firebase Remote Config key; its value is a JSON object of {@link AdConfig}. */
export const AD_REMOTE_CONFIG_KEY = 'ads';

/** Spots that can show a native ad (`nativeScreens`). */
export type NativePlacement =
  | 'home_list'
  | 'match_detail'
  | 'over_complete'
  | 'onboarding'
  /** The match-over sheet (result). */
  | 'match_over'
  /** Stats mode dashboard. */
  | 'stats'
  /** Group feed, between posts (see feedNativeEvery). */
  | 'feed';

/** Moments that can show an interstitial (`interPlacements`). */
export type InterstitialPlacement =
  /** Tapping New Match on Home (off by default: the launch ad just ran, players are waiting). */
  | 'new_match'
  | 'innings_break'
  /** Match over → Done. */
  | 'match_end'
  /** Match over → Repeat match. */
  | 'repeat_match';

export type BannerSizeName = 'adaptive' | 'standard';

export type AdConfig = {
  // ---- Master switches (original keys) ----
  isAds: boolean;
  isHomeBanner: boolean;
  isBanner: boolean;
  /**
   * The App Open ad when the app opens or is returned to. A new key: the old
   * `isOpenApp` is no longer read, so it can stay off in the console for
   * version 2.1.0, which showed an interstitial there (AdMob does not allow
   * that), without turning this off.
   */
  isAppOpen: boolean;
  isInter: boolean;
  isNative: boolean;

  // ---- Who sees ads ----
  /** Google's consent form (UMP) for the EEA/UK. Off until a GDPR message is set up in AdMob > Privacy & messaging. */
  consentEnabled: boolean;
  /** Ads in the very first run after install. Off: a new install sees (and requests) no ad until its second start. */
  firstSessionAds: boolean;

  // ---- Pacing ----
  /** After AdMob had no ad, a format waits this long before asking again, doubling per miss in a row… */
  noFillWaitSec: number;
  /** …up to this. */
  noFillWaitMaxSec: number;
  /**
   * Shortest time between two full-screen ads (App Open, interstitial, rewarded).
   */
  fullScreenGapSec: number;

  // ---- Banner ----
  /** Ad unit tiers tried in order (high floor → low floor). One pass per screen; then the no-fill wait. */
  bannerIds: string[];
  homeBannerIds: string[];
  /** adaptive (full width, best eCPM) or standard (320×50). */
  bannerSize: BannerSizeName;

  // ---- Native ----
  nativeId: string;
  /** Comma-separated {@link NativePlacement}s that show a native ad. */
  nativeScreens: string;
  /** Comma-separated {@link NativePlacement}s that show a banner when no native ad came. Empty: none. */
  nativeBackupScreens: string;
  /** Banner unit for that backup. Empty: the last (lowest floor) of bannerIds. */
  nativeBackupId: string;
  /** How long those spots wait for the native ad before the banner takes its place. */
  nativeWaitMs: number;
  /** Home list: one native ad after every N matches in a day. */
  homeNativeEvery: number;
  /** Group feed: one native ad after every N posts. */
  feedNativeEvery: number;

  // ---- Interstitial ----
  interstitialId: string;
  /** Comma-separated {@link InterstitialPlacement}s that show an interstitial. */
  interPlacements: string;
  /** Most interstitials per day (the phone's own day). */
  interstitialPerDay: number;

  // ---- App Open ad at launch and return (switch: isAppOpen; the launchInter… keys keep their old names) ----
  appOpenId: string;
  /**
   * Longest the splash (and its progress bar) waits for the App Open ad. One
   * that arrives later is not shown late: it is kept for the next return.
   */
  launchInterWaitMs: number;
  /**
   * The same splash and ad when the person comes back to the app
   * (Home, another app, screen off), not only when it starts. Never after a
   * screen the app opened itself (photo picker, permission, Google sign-in,
   * review, update, an ad), and never on scoring / spectating / scan /
   * onboarding / sign-in screens.
   */
  launchInterOnReturn: boolean;
  /** How long the person must have been away for a return to count. 0: any return does. */
  launchInterMinAwaySec: number;

  // ---- Rewarded: "Remove ads for a while" ----
  /** Rewarded unit behind "Remove ads" (drawer) and "Ad-free match" (match setup). Empty hides both. */
  rewardedId: string;
  removeAdsEnabled: boolean;
  removeAdsMinutes: number;
  /** "Watch a video: no ads until this match ends", offered on the match setup screen. */
  adFreeMatchEnabled: boolean;

  // ---- Developer phones ----
  /** AdMob test-device IDs (from logcat "setTestDeviceIds"): these phones get test ads, even in release. */
  testDeviceIds: string[];
};

const ID = 'ca-app-pub-7085320120847108';

export const AD_CONFIG_FALLBACK: AdConfig = {
  isAds: true,
  isHomeBanner: true,
  isBanner: true,
  isAppOpen: true,
  isInter: true,
  isNative: true,

  consentEnabled: false,
  firstSessionAds: true,

  noFillWaitSec: 600,
  noFillWaitMaxSec: 21600,
  fullScreenGapSec: 60,

  bannerIds: [`${ID}/6252473767`, `${ID}/2313228757`, `${ID}/3570078520`],
  homeBannerIds: [`${ID}/2308829093`, `${ID}/8682665755`, `${ID}/3317668756`],
  bannerSize: 'adaptive',

  nativeId: `${ID}/3733730051`,
  nativeScreens:
    'home_list,match_detail,over_complete,onboarding,match_over,stats,feed',
  nativeBackupScreens: 'onboarding,match_detail',
  nativeBackupId: '',
  nativeWaitMs: 3000,
  homeNativeEvery: 4,
  feedNativeEvery: 5,

  interstitialId: `${ID}/3218724737`,
  interPlacements: 'innings_break,match_end,repeat_match',
  interstitialPerDay: 6,

  appOpenId: `${ID}/9427768222`,
  launchInterWaitMs: 6000,
  launchInterOnReturn: true,
  launchInterMinAwaySec: 30,

  rewardedId: '',
  removeAdsEnabled: true,
  removeAdsMinutes: 30,
  adFreeMatchEnabled: true,

  testDeviceIds: [],
};

/** The longest the console can make the ad-free time: a day. */
export const MAX_REMOVE_ADS_MINUTES = 1440;

type Raw = Record<string, unknown>;

function flag(raw: Raw, key: keyof AdConfig): boolean {
  const v = raw[key];
  return typeof v === 'boolean' ? v : (AD_CONFIG_FALLBACK[key] as boolean);
}

function count(
  raw: Raw,
  key: keyof AdConfig,
  min = 0,
  max = 1 << 30,
): number {
  const v = raw[key];
  const n =
    typeof v === 'number' && Number.isFinite(v)
      ? Math.round(v)
      : (AD_CONFIG_FALLBACK[key] as number);
  return Math.min(max, Math.max(min, n));
}

function text(raw: Raw, key: keyof AdConfig): string {
  const v = raw[key];
  return typeof v === 'string' ? v.trim() : (AD_CONFIG_FALLBACK[key] as string);
}

const isUnitId = (v: unknown): v is string =>
  typeof v === 'string' && v.trim().startsWith('ca-app-pub-');

/** An ad unit ID; a value that is not one keeps the built-in ID. Empty string is allowed (= off). */
function unit(raw: Raw, key: keyof AdConfig): string {
  const v = raw[key];
  if (v === '') {
    return '';
  }
  return isUnitId(v) ? v.trim() : (AD_CONFIG_FALLBACK[key] as string);
}

/** A list of ad unit IDs (array, or comma-separated string). Invalid entries are dropped. */
function units(raw: Raw, key: 'bannerIds' | 'homeBannerIds'): string[] {
  const v = raw[key];
  const list = Array.isArray(v)
    ? v
    : typeof v === 'string'
      ? v.split(',')
      : null;
  if (!list) {
    return AD_CONFIG_FALLBACK[key];
  }
  const ids = list.filter(isUnitId).map(s => s.trim());
  return ids.length > 0 ? ids : AD_CONFIG_FALLBACK[key];
}

/** Builds a full config from any object; unknown or bad fields keep their built-in value. */
export function readAdConfig(value: unknown): AdConfig {
  const raw: Raw = value && typeof value === 'object' ? (value as Raw) : {};
  const size = text(raw, 'bannerSize');
  return {
    isAds: flag(raw, 'isAds'),
    isHomeBanner: flag(raw, 'isHomeBanner'),
    isBanner: flag(raw, 'isBanner'),
    isAppOpen: flag(raw, 'isAppOpen'),
    isInter: flag(raw, 'isInter'),
    isNative: flag(raw, 'isNative'),

    consentEnabled: flag(raw, 'consentEnabled'),
    firstSessionAds: flag(raw, 'firstSessionAds'),

    noFillWaitSec: count(raw, 'noFillWaitSec', 0, 86400),
    noFillWaitMaxSec: count(raw, 'noFillWaitMaxSec', 0, 86400),
    fullScreenGapSec: count(raw, 'fullScreenGapSec', 0, 86400),

    bannerIds: units(raw, 'bannerIds'),
    homeBannerIds: units(raw, 'homeBannerIds'),
    bannerSize: size === 'standard' ? 'standard' : 'adaptive',

    nativeId: unit(raw, 'nativeId'),
    nativeScreens: text(raw, 'nativeScreens'),
    nativeBackupScreens: text(raw, 'nativeBackupScreens'),
    nativeBackupId: unit(raw, 'nativeBackupId'),
    nativeWaitMs: count(raw, 'nativeWaitMs', 500, 15000),
    homeNativeEvery: count(raw, 'homeNativeEvery', 2, 50),
    feedNativeEvery: count(raw, 'feedNativeEvery', 2, 50),

    interstitialId: unit(raw, 'interstitialId'),
    interPlacements: text(raw, 'interPlacements'),
    interstitialPerDay: count(raw, 'interstitialPerDay', 0, 30),

    appOpenId: unit(raw, 'appOpenId'),
    launchInterWaitMs: count(raw, 'launchInterWaitMs', 1000, 12000),
    launchInterOnReturn: flag(raw, 'launchInterOnReturn'),
    launchInterMinAwaySec: count(raw, 'launchInterMinAwaySec', 0, 86400),

    rewardedId: unit(raw, 'rewardedId'),
    removeAdsEnabled: flag(raw, 'removeAdsEnabled'),
    removeAdsMinutes: count(raw, 'removeAdsMinutes', 1, MAX_REMOVE_ADS_MINUTES),
    adFreeMatchEnabled: flag(raw, 'adFreeMatchEnabled'),

    testDeviceIds: Array.isArray(raw.testDeviceIds)
      ? raw.testDeviceIds.filter(
          (v): v is string => typeof v === 'string' && /^[A-Fa-f0-9]{16,64}$/.test(v),
        )
      : [],
  };
}

/** Parses the Remote Config / stored JSON. Null when it is empty or not a JSON object. */
export function parseAdConfig(json: string | null | undefined): AdConfig | null {
  if (!json || !json.trim()) {
    return null;
  }
  try {
    const parsed: unknown = JSON.parse(json);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return null;
    }
    return readAdConfig(parsed);
  } catch {
    return null;
  }
}

const list = (csv: string) =>
  csv
    .split(',')
    .map(s => s.trim())
    .filter(Boolean);

export function nativeOn(config: AdConfig, placement: NativePlacement): boolean {
  return (
    config.isAds &&
    config.isNative &&
    config.nativeId !== '' &&
    list(config.nativeScreens).includes(placement)
  );
}

/** Whether a banner may take the place of a missing native ad in `placement`. */
export function nativeBackupOn(
  config: AdConfig,
  placement: NativePlacement,
): boolean {
  return (
    nativeOn(config, placement) &&
    config.isBanner &&
    list(config.nativeBackupScreens).includes(placement)
  );
}

/** The backup's banner unit: its own, or the lowest-floor sticky banner unit. */
export function nativeBackupUnit(config: AdConfig): string {
  return config.nativeBackupId || config.bannerIds[config.bannerIds.length - 1];
}

export function interstitialOn(
  config: AdConfig,
  placement: InterstitialPlacement,
): boolean {
  return (
    config.isAds &&
    config.isInter &&
    config.interstitialId !== '' &&
    config.interstitialPerDay > 0 &&
    list(config.interPlacements).includes(placement)
  );
}
