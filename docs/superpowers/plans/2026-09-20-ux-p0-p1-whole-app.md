# UX P0+P1 Whole-App Polish Implementation Plan

> **For agentic workers:** Execute task-by-task. Steps use checkbox (`- [ ]`) syntax.

**Goal:** Apply approved P0+P1 UX polish with shared `ScreenHeader` / `PrimaryButton` across the app.

**Architecture:** Thin UI primitives under `src/components/ui/`; screen-level wiring for ads, Continue strip, and icon toolbar. Keep teal brand tokens.

**Tech Stack:** React Native 0.85, react-native-svg, existing Zustand match store, AdMob natives/banner.

## Global Constraints

- No full theme redesign or new color palette
- Do not change ad unit IDs / RC keys — placement only
- Prefer existing PNGs + small SVG icons; no new icon packages
- Match existing `wp`/`hp`/`fontSize` / `colors` patterns

---

### Task 1: Shared UI primitives

**Files:**
- Create `src/components/ui/ScreenHeader.tsx`
- Create `src/components/ui/PrimaryButton.tsx`
- Create `src/components/ui/ToolbarIcons.tsx` (Share, Undo, Edit SVGs)

- [ ] Implement components
- [ ] Export from `src/components/ui/index.ts`

### Task 2: Live scoring toolbar + banner pad

**Files:**
- Modify `src/components/LiveScoringPanel.tsx`
- Modify `src/components/StickyBottomBannerAd.tsx` (optional minHeight / onSize)

- [ ] Icon-only Share / Undo / Edit
- [ ] Extra scroll bottom padding when banner strip present

### Task 3: Home ads + Continue strip

**Files:**
- Modify `src/screens/HomeScreen.tsx`

- [ ] Native ad every 4 matches
- [ ] Continue strip for live matches

### Task 4: Onboarding + Match detail

**Files:**
- Modify `src/screens/OnboardingScreen.tsx`
- Modify `src/screens/MatchDetailScreen.tsx`

- [ ] Ad below CTA
- [ ] Stronger Resume + Share live when live

### Task 5: Apply ScreenHeader app-wide

**Files:**
- Modify Match detail, LiveSpectator, ScanToWatch, NewMatch, LegalInfo headers

- [ ] Replace duplicated back toolbars with `ScreenHeader`
- [ ] Typecheck
