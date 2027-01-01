import type { Delivery } from '../types/match';

/** A batter going off retired hurt: recorded among the balls, but not a ball or a wicket. */
export function isRetirement(d: Delivery): boolean {
  return d.type === 'wicket' && d.retired === true;
}

export function isWicket(d: Delivery): boolean {
  return d.type === 'wicket' && !isRetirement(d);
}

/** Wides, no-balls and retirements do not consume a legal ball; all other types do (including bye). */
export function countsAsLegalBall(d: Delivery): boolean {
  return !isRetirement(d) && d.type !== 'wide' && d.type !== 'no-ball';
}

/** Total runs credited to the team from this delivery (approximation for extras). */
export function tallyDeliveryRuns(d: Delivery): number {
  switch (d.type) {
    case 'dot':
      return 0;
    case 'wicket':
      return d.wicketRuns ?? 0;
    case 'single':
      return 1;
    case 'two':
      return 2;
    case 'three':
      return 3;
    case 'five':
      return 5;
    case 'four':
      return 4;
    case 'six':
      return 6;
    case 'wide':
      return 1 + (d.wideRuns ?? 0);
    case 'no-ball':
      return 1 + (d.noBallRuns ?? 0);
    case 'bye':
    case 'leg-bye':
      return d.byeRuns ?? 1;
    case 'penalty': {
      const match = /^p\+(\d+)$/i.exec(d.label);
      return match ? Number(match[1]) : 0;
    }
    default:
      return 0;
  }
}
