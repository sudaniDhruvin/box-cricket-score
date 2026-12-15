import type { StateCreator } from 'zustand';
import { createPersistStore } from './persist-wrapper';
import type { AppMode } from '../navigation/AppRuntimeContext';

export interface UserState {
  hasCompletedOnboarding: boolean;
  /** The mode chosen last time; null shows the mode picker. */
  appMode: AppMode | null;
  setAppMode: (mode: AppMode | null) => void;
  completedMatchesForReview: number;
  lastInAppReviewPromptAt: number | null;
  completeOnboarding: () => void;
  setCompletedMatchesForReview: (count: number) => void;
  markInAppReviewPrompted: () => void;
  resetReviewPromptState: () => void;
}

const createUserState: StateCreator<UserState> = set => ({
  hasCompletedOnboarding: false,
  appMode: null,
  setAppMode: appMode => set({ appMode }),
  completedMatchesForReview: 0,
  lastInAppReviewPromptAt: null,
  completeOnboarding: () => set({ hasCompletedOnboarding: true }),
  setCompletedMatchesForReview: completedMatchesForReview =>
    set({ completedMatchesForReview }),
  markInAppReviewPrompted: () =>
    set({ lastInAppReviewPromptAt: Date.now() }),
  resetReviewPromptState: () =>
    set({ completedMatchesForReview: 0, lastInAppReviewPromptAt: null }),
});

export const useUserStore = createPersistStore<UserState>(
  'user-storage',
  createUserState,
);
