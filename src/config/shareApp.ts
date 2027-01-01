import { Share } from 'react-native';
import { Ads } from '../ads';

const STORE_URL =
  'https://play.google.com/store/apps/details?id=com.zestarc.boxcricketscore';

/** Opens the phone's share sheet with a link to the app. */
export async function shareApp(): Promise<void> {
  try {
    // Coming back from the app shared to is not a return that gets an ad.
    Ads.expectLeave();
    await Share.share({
      message: `Score your box cricket matches with Crick Shots: ${STORE_URL}`,
    });
  } catch (error) {
    console.warn('Sharing the app failed', error);
  }
}
