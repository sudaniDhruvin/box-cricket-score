import { AdEventType } from 'react-native-google-mobile-ads';

/** What the interstitial and the App Open ad have in common (the library's own types do not unify). */
type LoadableAd = {
  load: () => void;
  removeAllListeners: () => void;
  addAdEventListener: (type: never, listener: never) => () => void;
};

type SlotOptions<A> = {
  create: (unit: string) => A;
  /** How long a loaded ad may still be shown. */
  ttlMs: number;
  mayRequest: () => boolean;
  /** Every request's outcome; no error when it was filled. */
  report: (error?: unknown) => void;
};

/** Holds the app's one full-screen ad of a format: loads it once, and hands it over to be shown once. */
export class AdSlot<A extends LoadableAd> {
  private ad: A | null = null;
  private unit = '';
  private loadedAt = 0;
  private pending: { promise: Promise<boolean>; end: (loaded: boolean) => void } | null = null;

  constructor(private readonly options: SlotOptions<A>) {}

  /** An ad is in hand and still fresh. */
  get ready(): boolean {
    return (
      this.ad != null &&
      this.loadedAt > 0 &&
      Date.now() - this.loadedAt < this.options.ttlMs
    );
  }

  get loading(): boolean {
    return this.pending != null;
  }

  /**
   * Resolves true when an ad is in hand. A call while a load is on its way
   * joins it. Nothing is requested while the format waits after a no-fill.
   */
  load(unit: string): Promise<boolean> {
    if (this.ready) {
      return Promise.resolve(true);
    }
    if (this.pending) {
      return this.pending.promise;
    }
    if (!this.options.mayRequest()) {
      return Promise.resolve(false);
    }
    if (!this.ad || this.unit !== unit) {
      this.ad?.removeAllListeners();
      this.ad = this.create(unit);
      this.unit = unit;
    }
    this.loadedAt = 0;
    let resolvePending: (loaded: boolean) => void = () => {};
    const promise = new Promise<boolean>(resolve => {
      resolvePending = resolve;
    });
    this.pending = {
      promise,
      end: loaded => {
        this.pending = null;
        resolvePending(loaded);
      },
    };
    this.ad.load();
    return promise;
  }

  /** The loaded ad, to be shown now; the slot is empty afterwards. */
  take(): A | null {
    if (!this.ready) {
      return null;
    }
    this.loadedAt = 0;
    return this.ad;
  }

  private create(unit: string): A {
    const ad = this.options.create(unit);
    const on = ad.addAdEventListener.bind(ad) as unknown as (
      type: AdEventType,
      listener: (payload?: unknown) => void,
    ) => void;
    on(AdEventType.LOADED, () => {
      this.loadedAt = Date.now();
      this.options.report();
      this.pending?.end(true);
    });
    on(AdEventType.ERROR, error => {
      // An error while showing is the presenter's business.
      if (this.pending) {
        this.options.report(error ?? new Error('no-fill'));
        this.pending.end(false);
      }
    });
    return ad;
  }
}
