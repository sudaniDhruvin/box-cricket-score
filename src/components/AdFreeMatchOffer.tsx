import React, { useState } from 'react';
import { ActivityIndicator, Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { Ads, isAdFree, useAdsStore } from '../ads';
import { PNGs } from '../assets/images/pngs';
import { colors } from '../theme/colors';
import { fontSize, hp, wp } from '../utils';
import { showToast } from './ui';

/**
 * "Ad-free match" on the match setup screen: one rewarded video, then no ads
 * at all (banners, natives, interstitials, the return ad) until the match's
 * result sheet is closed. Hidden while ads are off or no rewarded unit is set.
 */
export function AdFreeMatchOffer() {
  const ready = useAdsStore(s => s.ready);
  const adFree = useAdsStore(isAdFree);
  const adFreeMatch = useAdsStore(s => s.adFreeMatch);
  // Re-render when the console turns the offer on or off.
  useAdsStore(s => s.config.adFreeMatchEnabled);
  const [loading, setLoading] = useState(false);

  if (adFree && adFreeMatch) {
    return (
      <View style={[styles.card, styles.cardOn]}>
        <Text style={styles.onTitle}>Ad-free match is on</Text>
        <Text style={styles.body}>No ads until this match ends. Enjoy the game!</Text>
      </View>
    );
  }
  // Ads already removed for a while, or no video to offer.
  if (adFree || !ready || !Ads.removeAdsAvailable('match')) {
    return null;
  }

  const watch = () => {
    if (loading) {
      return;
    }
    setLoading(true);
    showToast('Loading a short video…');
    Ads.removeAdsForAWhile('match')
      .then(outcome => {
        if (outcome === 'rewarded') {
          showToast('Thanks! No ads until this match ends');
        } else if (outcome === 'unavailable') {
          showToast('No video available right now. Try again later.', 'error');
        }
      })
      .finally(() => setLoading(false));
  };

  return (
    <Pressable
      onPress={watch}
      disabled={loading}
      style={({ pressed }) => [styles.card, pressed && styles.pressed]}
      accessibilityRole="button"
      accessibilityLabel="Watch a short video to play this match with no ads"
    >
      <View style={styles.iconWrap}>
        {loading ? (
          <ActivityIndicator size="small" color={colors.primary} />
        ) : (
          <Image source={PNGs.PLAY_ICON} style={styles.icon} resizeMode="contain" />
        )}
      </View>
      <View style={styles.text}>
        <Text style={styles.title}>Play this match ad-free</Text>
        <Text style={styles.body}>Watch one short video: no ads until the match ends.</Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: wp(3),
    borderRadius: wp(4),
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.primarySoft,
    paddingHorizontal: wp(4),
    paddingVertical: hp(1.6),
    marginBottom: hp(2),
  },
  cardOn: {
    flexDirection: 'column',
    alignItems: 'flex-start',
    gap: hp(0.4),
  },
  pressed: { opacity: 0.85 },
  iconWrap: {
    width: wp(10),
    height: wp(10),
    borderRadius: wp(5),
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.background,
  },
  icon: { width: wp(5), height: wp(5), tintColor: colors.primary },
  text: { flex: 1 },
  title: { color: colors.text, fontSize: fontSize(15), fontWeight: '800' },
  onTitle: { color: colors.primary, fontSize: fontSize(15), fontWeight: '800' },
  body: {
    color: colors.textMuted,
    fontSize: fontSize(12.5),
    lineHeight: fontSize(17),
    marginTop: hp(0.2),
  },
});
