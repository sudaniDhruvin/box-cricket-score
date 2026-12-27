# UX P0+P1 whole-app polish — Design

**Status:** Approved (Approach 2)  
**Date:** 2026-09-20

## Goal

Ship highest-impact UX fixes (P0 + P1 quick wins) with **shared chrome** so Home, Live scoring, Match detail, Spectator, Scan, setup, and Onboarding feel like one product — without a full theme redesign.

## Non-goals

- New color palette / dark mode / motion system overhaul
- Shared AppBar library beyond a thin `ScreenHeader` + `PrimaryButton`
- Changing ad unit IDs or remote-config flags (placement/density only)

## Changes

### 1. Live scoring toolbar (P0)

- Replace text Share / Undo / Edit with **icon-only** hit targets (≥44pt)
- Keep accessibility labels
- Keep sharing status bar when live sharing is active
- Icons: small SVG (teal tint); Share highlights when sharing

### 2. Ads density & pad space (P0)

- Home list: insert native ads **every 4 matches** (not between every match); at most one trailing ad per day section when section has ≥4 matches
- Sticky bottom banner: ensure live scoring scroll content has bottom padding ≥ banner strip height so the pad isn’t covered
- Onboarding: move native ad **below** the Get started CTA

### 3. Continue scoring strip (P1)

- On Home, when any saved match is live, show a top strip under the dual CTAs: team names + score + “Continue”
- Tap → `NewMatch` with `resumeMatchId`

### 4. Match detail Resume (P1)

- Strengthen live “Continue scoring” as primary filled CTA
- When live, add secondary “Share live” that opens the existing share modal / host share flow

### 5. Whole-app chrome (P1 light)

- `ScreenHeader`: back chevron + label, optional title, optional right slot — used on Match detail, Spectator, Scan, New match, Legal
- `PrimaryButton`: filled teal CTA used for Get started, Continue scoring, key actions
- Keep existing teal tokens in `src/theme/colors.ts`

## Success criteria

- Scoring toolbar is icon-only and less crowded
- Home shows fewer native ads; Continue strip appears for live matches
- Onboarding CTA appears before any ad
- Headers look consistent across stack screens
- No new palette; typecheck passes
