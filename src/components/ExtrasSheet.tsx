import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { colors } from '../theme/colors';
import { RUN_BUBBLE_COLORS } from '../theme/pelletColors';
import type { Delivery } from '../types/match';
import { fontSize, hp, wp } from '../utils';
import { byeDelivery } from '../utils/applyScoringDelivery';
import { tallyDeliveryRuns } from '../utils/deliveryScoring';
import { AppSheet } from './ui';

type ExtraRow = {
  code: string;
  label: string;
  /** Wides and no-balls add these runs to their own one run. */
  plus: boolean;
  delivery: (runs: number) => Delivery;
};

const ROWS: ExtraRow[] = [
  {
    code: 'WD',
    label: 'Wide',
    plus: true,
    delivery: runs => ({ type: 'wide', label: `Wd+${runs}`, wideRuns: runs }),
  },
  {
    code: 'NB',
    label: 'No-ball',
    plus: true,
    delivery: runs => ({ type: 'no-ball', label: `Nb+${runs}`, noBallRuns: runs }),
  },
  { code: 'B', label: 'Bye', plus: false, delivery: runs => byeDelivery('bye', runs) },
  { code: 'LB', label: 'Leg bye', plus: false, delivery: runs => byeDelivery('leg-bye', runs) },
];

const COLUMNS = [1, 2, 3, 4, 6] as const;

/** A six needs the bat, so only a no-ball can have one. */
const possible = (row: ExtraRow, runs: number) => runs !== 6 || row.code === 'NB';

/** Extras with more than the usual one run: every kind is in view, so each is one tap. */
export function ExtrasSheet({
  onClose,
  onSelect,
}: {
  onClose: () => void;
  onSelect: (delivery: Delivery) => void;
}) {
  return (
    <AppSheet visible title="Add extra runs" onClose={onClose}>
      <View style={styles.rows}>
        {ROWS.map(row => (
          <View key={row.code} style={styles.row}>
            <View style={styles.name}>
              <Text style={styles.label} numberOfLines={1} adjustsFontSizeToFit>
                {row.label}
              </Text>
              <Text style={styles.meaning} numberOfLines={1} adjustsFontSizeToFit>
                {row.plus ? '1 + runs' : 'Runs only'}
              </Text>
            </View>
            {COLUMNS.map(runs => {
              if (!possible(row, runs)) {
                return <View key={runs} style={styles.blank} />;
              }
              const delivery = row.delivery(runs);
              const tone = RUN_BUBBLE_COLORS[runs];
              return (
                <Pressable
                  key={runs}
                  onPress={() => {
                    onSelect(delivery);
                    onClose();
                  }}
                  style={({ pressed }) => [
                    styles.run,
                    { backgroundColor: tone.bg },
                    pressed && styles.runPressed,
                  ]}
                  accessibilityRole="button"
                  accessibilityLabel={`${row.label}, ${runs} ${runs === 1 ? 'run' : 'runs'}, ${tallyDeliveryRuns(delivery)} in total`}
                >
                  <Text style={[styles.runText, { color: tone.fg }]}>{row.plus ? `+${runs}` : runs}</Text>
                </Pressable>
              );
            })}
          </View>
        ))}
      </View>
    </AppSheet>
  );
}

// Round and coloured like the balls in "This over": deeper blue for more runs, black for a six.
const styles = StyleSheet.create({
  rows: {
    gap: hp(1),
    marginBottom: hp(1.8),
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: wp(2),
    paddingVertical: hp(1.1),
    paddingHorizontal: wp(3),
    borderRadius: wp(4),
    backgroundColor: colors.primaryFaint,
  },
  name: {
    width: wp(18),
  },
  label: {
    fontSize: fontSize(15),
    fontWeight: '800',
    color: colors.text,
  },
  meaning: {
    fontSize: fontSize(11),
    color: colors.textMuted,
  },
  run: {
    flex: 1,
    aspectRatio: 1,
    borderRadius: wp(10),
    alignItems: 'center',
    justifyContent: 'center',
  },
  blank: {
    flex: 1,
  },
  runPressed: {
    opacity: 0.88,
    transform: [{ scale: 0.92 }],
  },
  runText: {
    fontSize: fontSize(18),
    fontWeight: '900',
  },
});
