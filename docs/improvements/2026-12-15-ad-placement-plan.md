# Crick Shots — where ads go (plan, 2026-12-15)

Rule of thumb used throughout:

- **Full-screen ads (interstitial) only at natural breaks**, where the person has just finished
  something and nobody is waiting: app start / return, innings break, match end. Never while a
  ball is being scored, never while someone is scanning or showing a QR code.
- **Banners on screens people stay on for a long time** (scorer, spectator) — the banner refreshes
  every 60 s, so time on screen = impressions.
- **Native ads inside content** (lists, summaries, feeds), styled like the cards around them —
  best eCPM after interstitials and least annoying.
- **Rewarded only when the person asks for it**, in exchange for something they want.

## 1. Today vs. recommended

| Where | Today | Recommended | Why |
|---|---|---|---|
| App start | Interstitial behind splash | **Keep** | Done; best-earning slot. Watch day-1 retention. |
| Return to app | Interstitial behind splash | **Keep**, but set `launchInterMinAwaySec` to **30** | Quick app switches (WhatsApp, camera) should not get an ad every time. |
| Onboarding | Native | Keep | One time only. |
| Home — match list | Native every 4 matches | Keep | In-list native, looks like a card. |
| Home — empty | Banner | Keep | |
| **New Match tap** | Interstitial | **Remove** (`interPlacements` without `new_match`) | Launch ad just ran; players are waiting to start. |
| New Match setup | Sticky banner | Keep | |
| Scorer (live scoring) | Sticky banner | Keep — **most valuable banner** (longest screen time) | Keep the gap above it: it sits under Wide / No-ball, accidental clicks are a policy risk. |
| Over complete sheet | Native | Keep | Every over = a natural pause. |
| Innings break | Interstitial | Keep | Natural break. |
| **Match over → Done** | — | **Add interstitial `match_end`** | Best break in the app: match finished, nobody waiting. Replaces New Match. |
| **Match over sheet** | — | **Add native** (like the over-complete one) | People read and screenshot the result. |
| Match over → Repeat match | Interstitial | Keep | The other button on the same sheet: with `match_end`, every finished match gets one interstitial, whichever button is tapped. |
| Match details | Native | Keep | |
| **Live spectator** | — | **Add sticky banner + native under the scorecard** | Biggest gap today: spectators watch a whole match passively, and each is a separate phone = new users. **No interstitials** here (live score). |
| Share QR / Scan to watch | — | **None** | Camera and QR must stay clear. |
| **Stats dashboard** (Stats mode) | — | **Add native** between profile and scorecards | Browsing screen. |
| **Group feed** (Community) | — | **Add native every 5 posts** | In-feed native is the standard best performer. |
| Group stats / members / matches tabs | — | **Add one banner** at the bottom | Browsing, low risk. |
| Profile / account, sign-in, mode pick, legal, settings | — | None | Trust screens; low value. |
| Drawer | Rewarded "Remove ads" | **Turn on** (see §2) | Hidden today: `rewardedId` is empty. |

## 2. Rewarded ads

1. **Set `rewardedId`.** "Remove ads for 30 min" exists in the drawer but is hidden in release
   builds because no rewarded unit is configured. Create a Rewarded unit in AdMob and put its ID in
   Remote Config `rewardedId`.
2. **Add "Ad-free match"** — on the New Match setup screen (and the match-over sheet): *"Watch a
   short video: no ads until this match ends."* Scorers hate interruptions mid-match; this turns
   that dislike into a rewarded view (highest eCPM) instead of an uninstall. Reuses the existing
   ad-free mechanism with "until the match is completed" instead of minutes.
3. Optional later: rewarded to unlock the **shareable stats card / scorecard image** without the
   app watermark.

## 3. Limits (keep as they are)

- One full-screen ad at a time; at least `fullScreenGapSec` = 60 s between them (the launch /
  return ad ignores the gap but starts it).
- `interstitialPerDay` = 6 for placement interstitials.
- No-fill backoff per format (already in `AdPacing`) — protects the match rate.

A typical match session then looks like: launch interstitial → setup banner → scorer banner +
over-complete natives → innings-break interstitial → match-end interstitial (+ native on the
result). That is 2–3 full-screen ads per match, all at breaks.

## 4. Remote Config changes (no release needed)

```json
"interPlacements": "innings_break,match_end,repeat_match",
"launchInterMinAwaySec": 30,
"rewardedId": "ca-app-pub-7085320120847108/<new rewarded unit>"
```

`match_end`, the new native spots (`match_over`, `spectator`, `stats`, `feed`) and the spectator
banner need code; `nativeScreens` would then list them so each can be switched off from the
console.

## 5. Order to build

1. Remote Config: drop `new_match`, `launchInterMinAwaySec` 30, rewarded unit ID. *(no code)*
2. `match_end` interstitial + native on the match-over sheet. *(small)*
3. Live spectator banner + native. *(small, biggest new reach)*
4. "Ad-free match" rewarded. *(medium)*
5. Stats mode: stats native, group feed native, group tabs banner. *(medium)*

## Built (2026-12-15)

All of §1–§2 except creating the rewarded unit (needs the AdMob console):

- Defaults: `interPlacements` `innings_break,match_end,repeat_match` (New Match off),
  `nativeScreens` adds `match_over,spectator,stats,feed`, `launchInterMinAwaySec` 30,
  new `feedNativeEvery` (5) and `adFreeMatchEnabled` (true).
- Match over: Done → `match_end` interstitial; native on the result sheet (loads when it opens);
  no review prompt right after an ad.
- Live spectator: sticky banner + native under the score.
- "Play this match ad-free" card on match setup → rewarded → `adFreeMatch` (no ads of any kind;
  ends when the result sheet is closed, without an ad; 6 h cap). Drawer shows "No ads until your
  match ends".
- Stats dashboard native; group feed native after every 5 posts (max 3); banner on the group
  Stats / Members / Matches tabs.

If the console's `ads` JSON sets `interPlacements` or `nativeScreens` itself, those values win
over these defaults: update them there too.

## Changed (2026-12-27)

These replace what is said above:

- **App start and return:** an App Open ad (`appOpenId`, switch `isAppOpen`) instead of the
  interstitial, which AdMob does not allow there. It now waits `fullScreenGapSec` after any other
  full-screen ad (now 60 s by default), at start too, checked when the person comes back. `isOpenApp` is no longer read; set it to `false` for 2.1.0.
- **Interstitial loading:** requested in the last over, at the last wicket, or with 10 or fewer runs
  to get, not when scoring opens.
- **Live spectator:** the sticky banner only, no native ad.
- **Native ads:** one request at a time for all spots; unseen ads are kept for the next spot. On
  onboarding and match details a banner stands in when no native ad comes (`nativeBackupScreens`,
  `nativeBackupId`, `nativeWaitMs`).
