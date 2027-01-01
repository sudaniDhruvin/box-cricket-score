import type { Delivery } from '../types/match';
import { isRetirement } from '../utils/deliveryScoring';

export const PELLET_COLORS = {
  dot: { bg: '#EAF2FC', fg: '#074089' },
  single: { bg: '#C9DDF8', fg: '#074089' },
  two: { bg: '#7EADF0', fg: '#074089' },
  three: { bg: '#2B74E0', fg: '#FFFFFF' },
  four: { bg: '#1573EA', fg: '#FFFFFF' },
  five: { bg: '#0B569F', fg: '#FFFFFF' },
  six: { bg: '#000000', fg: '#FFFFFF' },
  wicket: { bg: '#000000', fg: '#FFFFFF' },
  wide: { bg: '#B1B3B4', fg: '#000000' },
  noBall: { bg: '#074089', fg: '#FFFFFF' },
  bye: { bg: '#074089', fg: '#FFFFFF' },
  penalty: { bg: '#000000', fg: '#FFFFFF' },
} as const;

export const RUN_BUBBLE_COLORS = {
  0: PELLET_COLORS.dot,
  1: PELLET_COLORS.single,
  2: PELLET_COLORS.two,
  3: PELLET_COLORS.three,
  4: PELLET_COLORS.four,
  5: PELLET_COLORS.five,
  6: PELLET_COLORS.six,
} as const;

export interface PelletStyle {
  bg: string;
  fg: string;
  label: string;
  a11yLabel: string;
}

function extraRunsLabel(prefix: string, runs: number | undefined): string {
  return runs != null && runs > 0 ? `${prefix}+${runs}` : prefix;
}

function runCountLabel(count: number): string {
  return count === 1 ? '1 run' : `${count} runs`;
}

function isLegBye(ball: Delivery): boolean {
  return ball.type === 'leg-bye' ||
    (ball.type === 'bye' && /^lb\b/i.test(ball.label));
}

function penaltyRuns(ball: Delivery): number | undefined {
  if (ball.type !== 'penalty') {
    return undefined;
  }
  const match = /^p\+(\d+)$/i.exec(ball.label);
  return match ? Number(match[1]) : undefined;
}

export function getPelletStyle(ball: Delivery): PelletStyle {
  switch (ball.type) {
    case 'wicket':
      if (isRetirement(ball)) {
        return { ...PELLET_COLORS.dot, label: 'Ret', a11yLabel: 'Retired hurt' };
      }
      return { ...PELLET_COLORS.wicket, label: 'W', a11yLabel: 'Wicket' };
    case 'no-ball': {
      const label = extraRunsLabel('Nb', ball.noBallRuns);
      const a11yLabel = ball.noBallRuns
        ? `No-ball, ${runCountLabel(ball.noBallRuns)} off the bat`
        : 'No-ball';
      return { ...PELLET_COLORS.noBall, label, a11yLabel };
    }
    case 'wide': {
      const label = extraRunsLabel('Wd', ball.wideRuns);
      const a11yLabel = ball.wideRuns
        ? `Wide, ${runCountLabel(ball.wideRuns)} completed`
        : 'Wide';
      return { ...PELLET_COLORS.wide, label, a11yLabel };
    }
    case 'bye':
    case 'leg-bye': {
      const legBye = isLegBye(ball);
      const runs = ball.byeRuns ?? 1;
      return {
        ...PELLET_COLORS.bye,
        label: `${legBye ? 'Lb' : 'B'}${runs > 1 ? runs : ''}`,
        a11yLabel: `${legBye ? 'Leg bye' : 'Bye'}${runs > 1 ? `, ${runCountLabel(runs)}` : ''}`,
      };
    }
    case 'penalty': {
      const runs = penaltyRuns(ball);
      return {
        ...PELLET_COLORS.penalty,
        label: runs ? `P+${runs}` : 'P',
        a11yLabel: runs ? `Penalty, ${runCountLabel(runs)}` : 'Penalty',
      };
    }
    case 'dot':
      return { ...PELLET_COLORS.dot, label: '•', a11yLabel: 'Dot ball' };
    case 'single':
      return { ...PELLET_COLORS.single, label: '1', a11yLabel: 'One run' };
    case 'two':
      return { ...PELLET_COLORS.two, label: '2', a11yLabel: 'Two runs' };
    case 'three':
      return { ...PELLET_COLORS.three, label: '3', a11yLabel: 'Three runs' };
    case 'five':
      return { ...PELLET_COLORS.five, label: '5', a11yLabel: 'Five runs' };
    case 'four':
      return { ...PELLET_COLORS.four, label: '4', a11yLabel: 'Four runs' };
    case 'six':
      return { ...PELLET_COLORS.six, label: '6', a11yLabel: 'Six runs' };
  }
}
