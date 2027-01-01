import type { AppMode } from '../navigation/AppRuntimeContext';

/**
 * Stats Mode is not ready yet. While this is false, anyone who chose it before
 * gets the mode picker, where its card says "Coming soon". When turning it on,
 * also make that card in ModeSelectionScreen tappable again.
 */
export const STATS_MODE_AVAILABLE: boolean = false;

/**
 * The mode to open for the saved choice; null shows the mode picker. The saved
 * choice itself is left alone, so those people return to Stats Mode once it is
 * available, unless they picked Quick Mode meanwhile.
 */
export function modeToOpen(
  saved: AppMode | null,
  statsAvailable: boolean = STATS_MODE_AVAILABLE,
): AppMode | null {
  return saved === 'stats' && !statsAvailable ? null : saved;
}
