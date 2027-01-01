/**
 * Hands native ads to the slots that want one, with one request at a time for
 * the whole app.
 *
 * Several slots can appear together (a list, a sheet over a screen). Asking
 * for each at once sends several requests before the first "no ad" can start
 * the wait in AdPacing. Here they queue: when AdMob has no ad, one request was
 * spent and every waiting slot is told.
 *
 * An ad nobody has seen is never thrown away while it is fresh: one that
 * arrives after its slot has gone, or that a slot gives back unseen, is kept
 * for the next slot.
 */

type Destroyable = { destroy: () => void };

type Waiter<T> = { onAd: (ad: T) => void; onNone: () => void };

type PoolOptions<T> = {
  load: (unit: string) => Promise<T>;
  /** Whether a request may go out now (AdPacing and the switches). */
  mayRequest: () => boolean;
  /** Every request's outcome; no error when it was filled. */
  report: (error?: unknown) => void;
  now?: () => number;
};

/** AdMob drops native ads after an hour. */
export const NATIVE_TTL_MS = 55 * 60_000;

export class NativePool<T extends Destroyable> {
  private spare: { ad: T; unit: string } | null = null;
  private loading = false;
  private waiters: Waiter<T>[] = [];
  private readonly loadedAt = new WeakMap<T, number>();

  constructor(private readonly options: PoolOptions<T>) {}

  private now() {
    return (this.options.now ?? Date.now)();
  }

  private fresh(ad: T) {
    return this.now() - (this.loadedAt.get(ad) ?? 0) < NATIVE_TTL_MS;
  }

  /**
   * Asks for an ad. One of the callbacks runs once, maybe before this returns.
   * The returned function gives up the place in the queue.
   */
  take(unit: string, onAd: (ad: T) => void, onNone: () => void): () => void {
    const kept = this.spare;
    this.spare = null;
    if (kept) {
      if (kept.unit === unit && this.fresh(kept.ad)) {
        onAd(kept.ad);
        return () => {};
      }
      kept.ad.destroy();
    }
    const waiter: Waiter<T> = { onAd, onNone };
    this.waiters.push(waiter);
    this.requestNext(unit);
    return () => {
      this.waiters = this.waiters.filter(w => w !== waiter);
    };
  }

  /** A slot is done with its ad. One nobody saw is kept for the next slot. */
  giveBack(ad: T, unit: string, seen: boolean) {
    if (seen || !this.fresh(ad)) {
      ad.destroy();
      return;
    }
    this.deliver(ad, unit);
  }

  private deliver(ad: T, unit: string) {
    const waiter = this.waiters.shift();
    if (waiter) {
      waiter.onAd(ad);
      return;
    }
    this.spare?.ad.destroy();
    this.spare = { ad, unit };
  }

  private requestNext(unit: string) {
    if (this.loading || this.waiters.length === 0) {
      return;
    }
    if (!this.options.mayRequest()) {
      this.tellNone();
      return;
    }
    this.loading = true;
    this.options.load(unit).then(
      ad => {
        this.loading = false;
        this.loadedAt.set(ad, this.now());
        this.options.report();
        this.deliver(ad, unit);
        this.requestNext(unit);
      },
      error => {
        this.loading = false;
        this.options.report(error ?? new Error('no-fill'));
        this.tellNone();
      },
    );
  }

  private tellNone() {
    const waiting = this.waiters;
    this.waiters = [];
    waiting.forEach(w => w.onNone());
  }
}
