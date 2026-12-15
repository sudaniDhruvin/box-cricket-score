import remoteConfig from '@react-native-firebase/remote-config';
import { AppState, type AppStateStatus } from 'react-native';
import mobileAds, {
  AdEventType,
  AdsConsent,
  AdsConsentPrivacyOptionsRequirementStatus,
  InterstitialAd,
  RewardedAd,
  RewardedAdEventType,
  TestIds,
} from 'react-native-google-mobile-ads';
import { createMMKV } from 'react-native-mmkv';
import {
  AD_CONFIG_FALLBACK,
  AD_REMOTE_CONFIG_KEY,
  interstitialOn,
  parseAdConfig,
  type AdConfig,
  type InterstitialPlacement,
  type NativePlacement,
  nativeOn,
} from './adConfig';
import { AdPacing, classifyAdError, type AdFormat } from './adPacing';
import { isAdFree, useAdsStore } from './adsStore';

/**
 * AdMob for the whole app, in one place: Remote Config, consent (UMP),
 * pacing, one shared interstitial (also shown behind the splash when the
 * app opens, see {@link Ads.showLaunchInterstitial}), and the rewarded
 * "Remove ads for a while". Banners and native ads are components that ask
 * {@link Ads.mayRequest} first and report every outcome to {@link Ads.report}.
 *
 * Rules kept in code, whatever Remote Config says:
 * - one request per ad spot. When AdMob has no ad, that format waits (see
 *   AdPacing) instead of asking again: quick retries only add unmatched
 *   requests, which is what pulls the match rate down;
 * - no request while the app is in the background;
 * - one interstitial for the whole app (not one per screen), requested only
 *   when it could be shown within today's limit;
 * - no full-screen ad back to back (fullScreenGapSec), except the launch
 *   interstitial, which may show on every fresh start (the return one waits);
 * - banners and native ads wait until the splash is gone (launchSettled);
 * - debug builds always use Google's test units.
 */

const storage = createMMKV({ id: 'ads' });

const KEY_CONFIG = 'ads.config';
const KEY_LAUNCHES = 'ads.launches';
const KEY_AD_FREE_UNTIL = 'ads.ad_free_until';
const KEY_AD_FREE_MATCH = 'ads.ad_free_match';

/** An "ad-free match" that never ends (abandoned, app reinstalled…) still ends after this. */
const AD_FREE_MATCH_CAP_MIN = 6 * 60;

/** First install has no kept config: wait this long for Firebase, then use the built-in one. */
const FIRST_CONFIG_WAIT_MS = 3000;
/** The SDK start is not waited on longer than this (the splash is up). */
const SDK_START_WAIT_MS = 4000;
/** A loaded interstitial is only servable for a while. */
const INTERSTITIAL_TTL_MS = 55 * 60_000;
/** The splash's own step before the launch ad (its count to 100%) gets no longer than this. */
const BEFORE_SHOW_WAIT_MS = 1000;
/** How long the rewarded ad may take to load before giving up. */
const REWARDED_WAIT_MS = 10_000;
/** A full-screen ad that does not open within this after show() is given up. */
const OPEN_TIMEOUT_MS = 4000;

/**
 * Team phones that always get test ads, even in release builds, so testing
 * never makes live impressions or clicks. Add more from the console with
 * `testDeviceIds`. The ID is the one the SDK logs ("setTestDeviceIds"); it
 * differs between debug and release builds of the same phone.
 */
const DEVELOPER_TEST_DEVICES = [
  // Galaxy M14 (SM-M146B). The ID depends on the signing key, so each build type has its own.
  '11351052A30F8303752A9B8D22CBD278', // debug build
  'FC1EB5AD7DF1A1D79212BBC9DB2FC412', // release build
  // Realme RMX2117.
  'E91BBA34CE46B59BC645539D7D89D82A', // release build
];

/** Screens where coming back to the app never gets the return interstitial. */
const NO_RETURN_AD_ROUTES = new Set([
  'NewMatch', // live scoring
  'LiveSpectator',
  'ScanToWatch',
  'Onboarding',
  'GoogleSignIn',
  'CompleteProfile',
]);

/** How long a leave announced by {@link Ads.expectLeave} stays expected. */
const OWN_LEAVE_MS = 2 * 60_000;

/** What a rewarded video buys: ads off for removeAdsMinutes, or until the match in progress ends. */
export type RewardKind = 'minutes' | 'match';

export type RewardOutcome = 'rewarded' | 'closed' | 'unavailable';

/** What every full-screen format has in common (the library's own types do not unify). */
type FullScreenAd = {
  addAdEventListener: (
    type: AdEventType,
    listener: (...args: never[]) => void,
  ) => () => void;
  show: () => Promise<void>;
};

/** Resolves with `p`'s value, or undefined after `ms`; the timer never outlives the race. */
function withTimeout<T>(p: Promise<T>, ms: number): Promise<T | undefined> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<undefined>(resolve => {
    timer = setTimeout(() => resolve(undefined), ms);
  });
  return Promise.race([p, timeout]).finally(() => clearTimeout(timer));
}

function log(...args: unknown[]) {
  if (__DEV__) {
    console.log('[Ads]', ...args);
  }
}

class AdsController {
  readonly pacing = new AdPacing({
    getString: k => storage.getString(k),
    set: (k, v) => storage.set(k, v),
  });

  private started: Promise<void> | null = null;
  private firstSession = false;
  /** Settings kept from an earlier run were there at start (false on a first install). */
  private configKept = false;
  private appState: AppStateStatus = AppState.currentState;
  private route = '';
  /** Until then, leaving the app is the app's own doing (picker, permission, an ad…). */
  private ownLeaveUntil = 0;
  /** The launch or return interstitial is being fetched or shown. */
  private launchRunning = false;
  /**
   * The launch interstitial has had its turn in this run. Android can recreate
   * the activity mid-session (navigation mode, display or font size), which
   * mounts the app again: that is not a fresh launch, so no second launch ad.
   */
  private launchTried = false;
  /** A full-screen ad is showing, or closed this recently (epoch ms). */
  private fullScreenUntil = 0;
  private adFreeTimer: ReturnType<typeof setTimeout> | null = null;

  private get state() {
    return useAdsStore.getState();
  }

  get config(): AdConfig {
    return this.state.config;
  }

  // ---------------------------------------------------------------- start

  /** Starts everything once. Resolves when ads are ready, or it is clear they will not be. */
  start(): Promise<void> {
    this.started ??= this.doStart().catch(e => log('start failed', e));
    return this.started;
  }

  private async doStart() {
    // First, before any wait: the app's own AppState listener (the return
    // splash) relies on this one having seen every change.
    AppState.addEventListener('change', this.onAppState);

    const launches = Number(storage.getString(KEY_LAUNCHES) ?? 0) + 1;
    storage.set(KEY_LAUNCHES, String(launches));
    this.firstSession = launches === 1;

    const kept = parseAdConfig(storage.getString(KEY_CONFIG));
    this.configKept = kept != null;
    this.apply(kept ?? AD_CONFIG_FALLBACK);
    this.restoreAdFree();

    const fetched = this.fetchRemoteConfig();
    // With values kept from the last run the start does not wait for Firebase.
    if (!kept) {
      await withTimeout(fetched, FIRST_CONFIG_WAIT_MS);
    }

    if (this.state.off) {
      log('off for this run', { firstSession: this.firstSession });
      return;
    }

    const canRequest = await this.gatherConsent();
    if (!canRequest) {
      log('consent does not allow ad requests');
      return;
    }

    try {
      await mobileAds().setRequestConfiguration({
        testDeviceIdentifiers: [
          ...DEVELOPER_TEST_DEVICES,
          ...this.config.testDeviceIds,
        ],
      });
    } catch (e) {
      log('request configuration failed', e);
    }

    await withTimeout(
      mobileAds()
        .initialize()
        .then(() => {
          useAdsStore.setState({ ready: true });
          log('SDK ready');
        }),
      SDK_START_WAIT_MS,
    );
  }

  private async fetchRemoteConfig() {
    try {
      const rc = remoteConfig();
      await rc.setConfigSettings({
        minimumFetchIntervalMillis: __DEV__ ? 0 : 3_600_000,
      });
      await rc.setDefaults({
        [AD_REMOTE_CONFIG_KEY]: JSON.stringify(AD_CONFIG_FALLBACK),
      });
      await rc.fetchAndActivate();
      const raw = rc.getValue(AD_REMOTE_CONFIG_KEY).asString();
      const config = parseAdConfig(raw);
      if (!config) {
        console.warn(`Remote Config "${AD_REMOTE_CONFIG_KEY}" is not JSON. Keeping ad settings.`);
        return;
      }
      storage.set(KEY_CONFIG, JSON.stringify(config));
      this.apply(config);
      log('config', config);
    } catch (e) {
      console.warn('Remote Config fetch failed. Keeping ad settings.', e);
    }
  }

  private apply(config: AdConfig) {
    this.pacing.noFillWaitMs = config.noFillWaitSec * 1000;
    this.pacing.noFillWaitMaxMs = Math.max(
      config.noFillWaitSec,
      config.noFillWaitMaxSec,
    ) * 1000;
    const off = !config.isAds || (this.firstSession && !config.firstSessionAds);
    useAdsStore.setState({ config, off });
  }

  private async gatherConsent(): Promise<boolean> {
    if (!this.config.consentEnabled) {
      return true;
    }
    try {
      const info = await AdsConsent.gatherConsent();
      useAdsStore.setState({
        privacyOptionsRequired:
          info.privacyOptionsRequirementStatus ===
          AdsConsentPrivacyOptionsRequirementStatus.REQUIRED,
      });
      return info.canRequestAds;
    } catch (e) {
      log('consent failed', e);
      // Consent kept from an earlier run may still allow requests.
      try {
        const info = await AdsConsent.getConsentInfo();
        return info.canRequestAds;
      } catch {
        return false;
      }
    }
  }

  /** Drawer > Ad privacy options (EEA/UK). */
  async showPrivacyOptions() {
    try {
      await AdsConsent.showPrivacyOptionsForm();
    } catch (e) {
      log('privacy options failed', e);
    }
  }

  // ---------------------------------------------------------- foreground

  private onAppState = (next: AppStateStatus) => {
    const prev = this.appState;
    this.appState = next;
    if (next === 'active' && prev !== 'active') {
      // The leave the app announced has happened (or never will now).
      this.ownLeaveUntil = 0;
      useAdsStore.setState(s => ({ resumes: s.resumes + 1 }));
    }
  };

  /** Set from the NavigationContainer: the screen on show. */
  setRoute(name: string | undefined) {
    this.route = name ?? '';
  }

  /**
   * The app is about to send the person somewhere (photo picker, a
   * permission, Google sign-in, review, update): coming back from there is
   * not "opening the app" and gets no return ad.
   */
  expectLeave() {
    this.ownLeaveUntil = Date.now() + OWN_LEAVE_MS;
  }

  /** A banner or native ad was tapped: the person is on the way to the advertiser. */
  noteAdClicked() {
    this.expectLeave();
  }

  /** The app's splash is over the app (true) or gone (false); banners and native ads wait while it is up. */
  setSplashUp(up: boolean) {
    if (!up) {
      // The app is open: the launch has been handled, with an ad or not.
      this.launchTried = true;
    }
    useAdsStore.setState({ launchSettled: !up });
  }

  // -------------------------------------------------------------- pacing

  /** True when no ad may show now: off, not ready, or the person removed ads. */
  get blocked(): boolean {
    const s = this.state;
    return s.off || !s.ready || isAdFree(s);
  }

  /** Whether a request for `format` may go out now. Every request asks here first. */
  mayRequest(format: AdFormat): boolean {
    // Banners and native ads are not asked for behind the splash.
    if (format !== 'interstitial' && !this.state.launchSettled) {
      return false;
    }
    return (
      !this.blocked &&
      this.appState === 'active' &&
      this.pacing.mayRequest(format)
    );
  }

  /** Every request's outcome comes here, so the no-fill waits are kept in one place. */
  report(format: AdFormat, error?: unknown) {
    if (error == null) {
      this.pacing.filled(format);
      log(format, 'filled');
      return;
    }
    const why = classifyAdError(error);
    this.pacing.missed(format, why);
    log(format, why, `wait ${Math.round(this.pacing.waitFor(format) / 1000)}s`, String(error));
  }

  // ------------------------------------------------------------- units

  bannerUnits(home: boolean): string[] {
    if (__DEV__) {
      return [TestIds.ADAPTIVE_BANNER];
    }
    return home ? this.config.homeBannerIds : this.config.bannerIds;
  }

  nativeUnit(): string {
    return __DEV__ ? TestIds.NATIVE : this.config.nativeId;
  }

  nativeOn(placement: NativePlacement): boolean {
    const s = this.state;
    return !s.off && !isAdFree(s) && nativeOn(s.config, placement);
  }

  private get interstitialUnit() {
    return __DEV__ ? TestIds.INTERSTITIAL : this.config.interstitialId;
  }

  private get rewardedUnit() {
    return __DEV__ ? TestIds.REWARDED : this.config.rewardedId;
  }

  // ---------------------------------------------------- full-screen gate

  private fullScreenMayShow(): boolean {
    return (
      !this.blocked &&
      this.appState === 'active' &&
      Date.now() > this.fullScreenUntil &&
      this.pacing.fullScreenGapOver(this.config.fullScreenGapSec * 1000)
    );
  }

  /** Shows a loaded full-screen ad; resolves true once it closed, false if it never opened. */
  private presentFullScreen(
    anyAd: InterstitialAd | RewardedAd,
    onShown: () => void,
  ): Promise<boolean> {
    const ad = anyAd as unknown as FullScreenAd;
    return new Promise(resolve => {
      let opened = false;
      let done = false;
      const subs: Array<() => void> = [];
      const finish = (result: boolean) => {
        if (done) {
          return;
        }
        done = true;
        subs.forEach(off => off());
        // The activity pausing and resuming around the ad is not a "return".
        this.fullScreenUntil = Date.now() + 2000;
        resolve(result);
      };
      subs.push(
        ad.addAdEventListener(AdEventType.OPENED, () => {
          opened = true;
          onShown();
        }),
        ad.addAdEventListener(AdEventType.CLOSED, () => finish(true)),
        ad.addAdEventListener(AdEventType.ERROR, () => finish(opened)),
      );
      this.fullScreenUntil = Number.MAX_SAFE_INTEGER;
      setTimeout(() => {
        if (!opened) {
          finish(false);
        }
      }, OPEN_TIMEOUT_MS);
      ad.show().catch(() => finish(false));
    });
  }

  // ------------------------------------------------------- interstitial

  private inter: InterstitialAd | null = null;
  private interUnitInUse = '';
  private interLoading: Promise<boolean> | null = null;
  private interWaiters: Array<(loaded: boolean) => void> = [];
  private interLoadedAt = 0;

  private interstitialAllowed(placement: InterstitialPlacement): boolean {
    return (
      interstitialOn(this.config, placement) &&
      this.pacing.interstitialsToday() < this.config.interstitialPerDay
    );
  }

  private get interReady() {
    return (
      this.inter != null &&
      this.interLoadedAt > 0 &&
      Date.now() - this.interLoadedAt < INTERSTITIAL_TTL_MS
    );
  }

  /**
   * Loads the shared interstitial, once: resolves true when one is in hand.
   * A call while a load is on its way joins it. Nothing is requested while
   * the format waits after a no-fill.
   */
  private loadInterstitial(): Promise<boolean> {
    if (this.interReady) {
      return Promise.resolve(true);
    }
    if (this.interLoading) {
      return this.interLoading;
    }
    if (!this.mayRequest('interstitial')) {
      return Promise.resolve(false);
    }
    const unit = this.interstitialUnit;
    if (!this.inter || this.interUnitInUse !== unit) {
      this.inter?.removeAllListeners();
      const ad = InterstitialAd.createForAdRequest(unit);
      this.inter = ad;
      this.interUnitInUse = unit;
      ad.addAdEventListener(AdEventType.LOADED, () => {
        this.interLoadedAt = Date.now();
        this.report('interstitial');
        this.endInterstitialLoad(true);
      });
      ad.addAdEventListener(AdEventType.ERROR, error => {
        // An error while showing is presentFullScreen's business.
        if (this.interLoading) {
          this.report('interstitial', error);
          this.endInterstitialLoad(false);
        }
      });
    }
    this.interLoadedAt = 0;
    this.interLoading = new Promise<boolean>(resolve => {
      this.interWaiters.push(resolve);
    });
    const loading = this.interLoading;
    this.inter.load();
    return loading;
  }

  private endInterstitialLoad(loaded: boolean) {
    const waiters = this.interWaiters;
    this.interWaiters = [];
    this.interLoading = null;
    waiters.forEach(resolve => resolve(loaded));
  }

  /**
   * Gets the shared interstitial ready for `placement`. Nothing is requested
   * when today's limit is used up, one is already loaded or on its way, or
   * the format is waiting after a no-fill.
   */
  prepareInterstitial(placement: InterstitialPlacement) {
    if (!this.interstitialAllowed(placement) || this.interReady || this.interLoading) {
      return;
    }
    log('interstitial requested for', placement);
    this.loadInterstitial();
  }

  /** Whether {@link showInterstitial} would show an ad right now (lets a screen hold its UI only then). */
  canShowInterstitial(placement: InterstitialPlacement): boolean {
    return (
      this.inter != null &&
      this.interReady &&
      this.interstitialAllowed(placement) &&
      this.fullScreenMayShow()
    );
  }

  /**
   * The person reached `placement`. Shows the interstitial if one is in
   * hand and every rule allows it, then resolves (true if one was shown).
   * Never waits for a load: the action goes on at once without an ad.
   */
  async showInterstitial(placement: InterstitialPlacement): Promise<boolean> {
    const ad = this.inter;
    if (!ad || !this.canShowInterstitial(placement)) {
      this.prepareInterstitial(placement);
      return false;
    }
    this.interLoadedAt = 0;
    const shown = await this.presentFullScreen(ad, () =>
      this.pacing.interstitialShown(),
    );
    // Fetch the next one a little later, so the next moment has one in hand.
    setTimeout(() => this.prepareInterstitial(placement), 3000);
    return shown;
  }

  // ------------------------------------------------ launch interstitial

  /**
   * Whether this start could end in the launch interstitial. Known at once,
   * from the kept (or built-in) settings, before the SDK has started: the
   * splash shows its progress bar only when an ad may really follow, and
   * not while ads are off, removed for a while, or waiting after AdMob had
   * none last time.
   */
  private launchAdAllowed(inForeground = true): boolean {
    const s = this.state;
    const c = s.config;
    return (
      c.isAds &&
      c.isInter &&
      c.isOpenApp &&
      c.interstitialId !== '' &&
      !s.off &&
      !isAdFree(s) &&
      (!inForeground || this.appState === 'active') &&
      Date.now() > this.fullScreenUntil &&
      (this.interReady ||
        this.interLoading != null ||
        this.pacing.mayRequest('interstitial'))
    );
  }

  /** Starts ads (if not yet) and says whether the splash should wait for a launch ad. */
  launchAdPossible(): boolean {
    // start() applies the kept settings synchronously, before its first wait.
    this.start();
    return !this.launchTried && !this.launchRunning && this.launchAdAllowed();
  }

  /**
   * The person is leaving the app now: should the splash go over it, so the
   * return opens on it with the interstitial? Not when the app sent them
   * (picker, permission, sign-in, an ad), on screens where an ad would
   * interrupt, or when a full-screen ad is what covers the app.
   */
  returnAdPossible(): boolean {
    const c = this.config;
    return (
      c.launchInterOnReturn &&
      !this.launchRunning &&
      this.state.ready &&
      Date.now() >= this.ownLeaveUntil &&
      this.returnGapOver() &&
      !NO_RETURN_AD_ROUTES.has(this.route) &&
      this.launchAdAllowed(false)
    );
  }

  /**
   * A return is not a fresh launch: like any other interstitial it waits
   * fullScreenGapSec after the last full-screen ad (a match-end ad, then 30 s
   * away, must not open on a second one).
   */
  private returnGapOver(): boolean {
    return this.pacing.fullScreenGapOver(this.config.fullScreenGapSec * 1000);
  }

  /** Back after `awayMs` with the splash up: is the return interstitial still on? */
  returnAdDue(awayMs: number): boolean {
    return (
      awayMs >= this.config.launchInterMinAwaySec * 1000 &&
      !this.launchRunning &&
      this.returnGapOver() &&
      this.state.ready &&
      this.launchAdAllowed()
    );
  }

  /** The longest the splash waits for the launch interstitial (its count runs over this). */
  get launchWaitMs(): number {
    return this.config.launchInterWaitMs;
  }

  /**
   * The interstitial when the app opens, behind the splash. Loads it, shows
   * it, and resolves once it has closed (true), or as soon as it is clear
   * that none will be shown (false): at the latest after launchInterWaitMs.
   * One that arrives after that is not shown late; it is kept for the next
   * interstitial placement.
   *
   * `beforeShow` runs when the ad is in, just before it goes on screen: the
   * splash finishes its count to 100% there.
   *
   * `kind` 'return': the same when the person comes back (the caller has
   * checked {@link returnAdDue}). The caller takes the splash down with
   * {@link setSplashUp}, which lets banners and native ads load.
   */
  async showLaunchInterstitial(
    beforeShow?: () => Promise<void>,
    kind: 'launch' | 'return' = 'launch',
  ): Promise<boolean> {
    const waited = Date.now();
    const possible =
      kind === 'launch' ? this.launchAdPossible() : !this.launchRunning;
    if (!possible) {
      return false;
    }
    if (kind === 'launch') {
      this.launchTried = true;
    }
    this.launchRunning = true;
    try {
      let deadline = Date.now() + this.config.launchInterWaitMs;
      const left = () => Math.max(0, deadline - Date.now());

      await withTimeout(this.start(), left());
      // A first install waited for its settings and the SDK's first start
      // (its slowest): the ad still gets its whole wait from here.
      if (!this.configKept && this.state.ready) {
        deadline = Math.max(deadline, Date.now() + this.config.launchInterWaitMs);
      }
      // Remote Config may have arrived meanwhile and said no.
      if (!this.state.ready || !this.launchAdAllowed()) {
        log(`${kind}: no interstitial (ads not started, or off)`);
        return false;
      }

      const loaded = await withTimeout(this.loadInterstitial(), left());
      if (!loaded || !this.interReady) {
        log(`${kind}: no interstitial after ${Date.now() - waited} ms`);
        return false;
      }
      log(`${kind}: interstitial ready after ${Date.now() - waited} ms`);
      if (beforeShow) {
        await withTimeout(beforeShow().catch(() => undefined), BEFORE_SHOW_WAIT_MS);
      }
      const ad = this.inter;
      // The person left while the splash was up: never over another app.
      if (!ad || !this.interReady || this.appState !== 'active' ||
          Date.now() <= this.fullScreenUntil) {
        return false;
      }
      this.interLoadedAt = 0;
      // Counts for the gap (no placement interstitial right after it), not
      // for the daily limit of placement interstitials.
      return await this.presentFullScreen(ad, () => this.pacing.fullScreenShown());
    } catch (e) {
      log(`${kind} failed`, e);
      return false;
    } finally {
      this.launchRunning = false;
    }
  }

  // --------------------------------------------- rewarded: remove ads

  /** Whether the drawer shows "Remove ads": ads are running and a rewarded unit is set. */
  removeAdsAvailable(kind: RewardKind = 'minutes'): boolean {
    const s = this.state;
    const on =
      kind === 'minutes' ? s.config.removeAdsEnabled : s.config.adFreeMatchEnabled;
    return s.ready && !s.off && on && this.rewardedUnit !== '';
  }

  /**
   * The match has ended (its result sheet was closed): an "ad-free match"
   * is over, and ads come back with the next screen. True when one was on,
   * so the match-end interstitial is skipped: the person paid for no ads in
   * this match, the result included.
   */
  endAdFreeMatch(): boolean {
    if (!this.state.adFreeMatch) {
      return false;
    }
    const wasOn = isAdFree(this.state);
    storage.remove(KEY_AD_FREE_UNTIL);
    storage.remove(KEY_AD_FREE_MATCH);
    if (this.adFreeTimer) {
      clearTimeout(this.adFreeTimer);
      this.adFreeTimer = null;
    }
    useAdsStore.setState({ adFreeUntil: 0, adFreeMatch: false });
    log('ad-free match over');
    return wasOn;
  }

  /**
   * Loads and shows the rewarded ad. Watched to the end, every ad is off for
   * removeAdsMinutes (it survives a restart), then back.
   */
  removeAdsForAWhile(kind: RewardKind = 'minutes'): Promise<RewardOutcome> {
    if (!this.removeAdsAvailable(kind) || this.appState !== 'active') {
      return Promise.resolve('unavailable');
    }
    const ad = RewardedAd.createForAdRequest(this.rewardedUnit);
    let earned = false;
    let loaded = false;
    return new Promise<RewardOutcome>(resolve => {
      const subs: Array<() => void> = [];
      const end = (outcome: RewardOutcome) => {
        subs.forEach(off => off());
        ad.removeAllListeners();
        resolve(outcome);
      };
      const timeout = setTimeout(() => {
        this.report('rewarded', new Error('network-error: timeout'));
        end('unavailable');
      }, REWARDED_WAIT_MS);
      subs.push(
        ad.addAdEventListener(RewardedAdEventType.EARNED_REWARD, () => {
          earned = true;
        }),
        ad.addAdEventListener(RewardedAdEventType.LOADED, () => {
          loaded = true;
          clearTimeout(timeout);
          this.report('rewarded');
          this.presentFullScreen(ad, () => this.pacing.fullScreenShown()).then(
            shown => {
              if (earned) {
                if (kind === 'match') {
                  this.setAdFree(AD_FREE_MATCH_CAP_MIN, true);
                } else {
                  this.setAdFree(this.config.removeAdsMinutes);
                }
              }
              end(earned ? 'rewarded' : shown ? 'closed' : 'unavailable');
            },
          );
        }),
        ad.addAdEventListener(AdEventType.ERROR, error => {
          if (loaded) {
            return; // presentFullScreen handles errors while showing.
          }
          clearTimeout(timeout);
          // A person who asked for an ad is not paced: report only for the log.
          log('rewarded failed', String(error));
          end('unavailable');
        }),
      );
      ad.load();
    });
  }

  private setAdFree(minutes: number, match = false) {
    const until = Date.now() + minutes * 60_000;
    storage.set(KEY_AD_FREE_UNTIL, String(until));
    storage.set(KEY_AD_FREE_MATCH, match ? '1' : '0');
    useAdsStore.setState({ adFreeUntil: until, adFreeMatch: match });
    this.scheduleAdFreeEnd(until);
    log('ad-free until', new Date(until).toISOString());
  }

  private restoreAdFree() {
    const until = Number(storage.getString(KEY_AD_FREE_UNTIL) ?? 0);
    if (until > Date.now()) {
      useAdsStore.setState({
        adFreeUntil: until,
        adFreeMatch: storage.getString(KEY_AD_FREE_MATCH) === '1',
      });
      this.scheduleAdFreeEnd(until);
    }
  }

  private scheduleAdFreeEnd(until: number) {
    if (this.adFreeTimer) {
      clearTimeout(this.adFreeTimer);
    }
    // setTimeout is clamped near 24.8 days; the ad-free time is at most a day.
    this.adFreeTimer = setTimeout(() => {
      this.adFreeTimer = null;
      useAdsStore.setState({ adFreeUntil: 0, adFreeMatch: false });
    }, Math.max(0, until - Date.now()) + 500);
  }
}

export const Ads = new AdsController();
