/**
 * Decides when an ad may be requested and when a full-screen ad may show.
 *
 * AdMob's match rate is matched requests ÷ all requests. A phone that was
 * just told "no ad" nearly always hears the same a few seconds later, so
 * every quick retry only adds an unmatched request. After a no-fill the
 * format waits instead: `noFillWaitMs` the first time, twice as long after
 * each further miss in a row, up to `noFillWaitMaxMs`. The wait is saved, so
 * closing and reopening the app does not start the requests again. One
 * filled request clears it.
 *
 * A request that failed for lack of a connection never reached AdMob: it is
 * retried sooner and only remembered for this run.
 */

export type AdFormat =
  | 'banner'
  | 'native'
  /** The banner in place of a missing native ad: paced apart from the sticky one. */
  | 'native_backup'
  | 'interstitial'
  | 'app_open'
  | 'rewarded';

export type AdMiss = 'no_fill' | 'network';

/** Minimal key-value store (MMKV in the app, a Map in tests). */
export type PacingStore = {
  getString: (key: string) => string | undefined;
  set: (key: string, value: string) => void;
};

const NETWORK_WAIT_MS = 30_000;
const NETWORK_WAIT_MAX_MS = 10 * 60_000;

/**
 * Sorts an AdMob load error. react-native-google-mobile-ads errors look like
 * `[googleMobileAds/network-error] …` or carry `code: 'googleMobileAds/no-fill'`.
 * Anything that is not clearly "offline" counts as no fill.
 */
export function classifyAdError(error: unknown): AdMiss {
  const e = error as { code?: unknown; message?: unknown } | null | undefined;
  const textOf = (v: unknown) => (typeof v === 'string' ? v : '');
  const all = `${textOf(e?.code)} ${textOf(e?.message)} ${String(
    error ?? '',
  )}`.toLowerCase();
  return all.includes('network-error') ||
    all.includes('network error') ||
    all.includes('unable to resolve host') ||
    all.includes('timeout')
    ? 'network'
    : 'no_fill';
}

/** `base` for the first miss, doubled per further miss, at most `max`. */
export function growWait(base: number, misses: number, max: number): number {
  if (base <= 0) {
    return 0;
  }
  let wait = base;
  for (let i = 1; i < misses && wait < max; i += 1) {
    wait *= 2;
  }
  return Math.min(wait, max);
}

const dayOf = (d: Date) =>
  d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate();

export class AdPacing {
  noFillWaitMs = 10 * 60_000;
  noFillWaitMaxMs = 6 * 3_600_000;

  private readonly networkUntil = new Map<AdFormat, number>();
  private readonly networkMisses = new Map<AdFormat, number>();

  constructor(
    private readonly store: PacingStore,
    private readonly now: () => number = Date.now,
  ) {}

  private read(key: string): number {
    try {
      const n = Number(this.store.getString(key));
      return Number.isFinite(n) ? n : 0;
    } catch {
      return 0;
    }
  }

  private write(key: string, value: number) {
    try {
      this.store.set(key, String(value));
    } catch {
      // Storage unavailable: pace within this run only.
    }
  }

  private static untilKey = (f: AdFormat) => `ads.pace.${f}.until`;
  private static missesKey = (f: AdFormat) => `ads.pace.${f}.misses`;

  /** Milliseconds `format` still has to wait; 0 when a request may go out. */
  waitFor(format: AdFormat): number {
    const now = this.now();
    let wait = 0;
    const until = this.read(AdPacing.untilKey(format));
    if (until > now) {
      // A clock set back must not lock ads out longer than the longest wait.
      wait = Math.min(until - now, this.noFillWaitMaxMs);
    }
    const network = this.networkUntil.get(format);
    if (network != null && network - now > wait) {
      wait = network - now;
    }
    return wait;
  }

  mayRequest(format: AdFormat): boolean {
    return this.waitFor(format) === 0;
  }

  /** How many requests in a row found no ad. */
  misses(format: AdFormat): number {
    return this.read(AdPacing.missesKey(format));
  }

  filled(format: AdFormat) {
    this.networkUntil.delete(format);
    this.networkMisses.delete(format);
    if (this.read(AdPacing.missesKey(format)) !== 0) {
      this.write(AdPacing.missesKey(format), 0);
    }
    if (this.read(AdPacing.untilKey(format)) !== 0) {
      this.write(AdPacing.untilKey(format), 0);
    }
  }

  missed(format: AdFormat, why: AdMiss) {
    const now = this.now();
    if (why === 'network') {
      const n = (this.networkMisses.get(format) ?? 0) + 1;
      this.networkMisses.set(format, n);
      this.networkUntil.set(
        format,
        now + growWait(NETWORK_WAIT_MS, n, NETWORK_WAIT_MAX_MS),
      );
      return;
    }
    const n = this.misses(format) + 1;
    this.write(AdPacing.missesKey(format), n);
    this.write(
      AdPacing.untilKey(format),
      now + growWait(this.noFillWaitMs, n, this.noFillWaitMaxMs),
    );
  }

  // ---- Full-screen ads ----

  /** Whether `gapMs` has passed since the last full-screen ad, in any run. */
  fullScreenGapOver(gapMs: number): boolean {
    const last = this.read('ads.pace.full_screen');
    if (last <= 0) {
      return true;
    }
    const since = this.now() - last;
    // Negative: the clock was set back. Do not hold ads back over that.
    return since < 0 || since >= gapMs;
  }

  fullScreenShown() {
    this.write('ads.pace.full_screen', this.now());
  }

  interstitialsToday(): number {
    return this.read('ads.pace.inter_day') === dayOf(new Date(this.now()))
      ? this.read('ads.pace.inter_count')
      : 0;
  }

  interstitialShown() {
    const n = this.interstitialsToday() + 1;
    this.write('ads.pace.inter_day', dayOf(new Date(this.now())));
    this.write('ads.pace.inter_count', n);
    this.fullScreenShown();
  }
}
