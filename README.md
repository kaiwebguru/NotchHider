# Notch Hider

A simple Mac app that hides the black camera notch by drawing a black bar across the top of the screen, behind the menu bar, so the menu titles and icons stay visible.

| | |
|---|---|
| **Created by** | Developer Kai |
| **Date created** | December 12, 2026 |
| **Version** | 1.0 Beta |
| **Last updated** | December 24, 2026 |
| **Platform** | macOS 26 (Tahoe), MacBook with a notch |

---

## How to use

1. Double-click **`Notch Hider.app`**.
2. A small window opens with a **Hide Notch** switch. The notch is hidden as soon as the app opens.
3. Flip the switch to show or hide the black bar.
4. Closing the window keeps the bar. Click the app's Dock icon to bring the window back.
5. Quit the app (⌘Q) to remove the bar completely.

### Extras (1.0 Beta)
Each extra has its own switch in the app window, and all are on by default.

- **Round corners:** the screen gets rounded corners (12 pt): the top two just under the black bar, the bottom two at the bottom of the screen. Only available while **Hide Notch** is on; otherwise the switch is greyed out.
- **Timer (right of the notch):** shows **00:00**. Click to start (green), click again to pause, and click again to resume. **Double-click to save the session and reset to 00:00** for the next task. A dropdown opens below the timer with the latest logs first. Click **▾** beside the timer (or right-click → **Show time logs…**) to reopen it. Each log shows its end date/time, start → end time span, and active duration (pauses excluded). Logs are saved locally and remain after quitting. Right-click → **Reset timer** discards the current session without saving; existing logs remain. Single clicks wait briefly for your Mac’s double-click interval to distinguish the two gestures.

  The timer blinks while paused and becomes steady green when resumed. A fresh or reset timer stays steady white.

  Example: start at `2026-12-23 10:00:00am`, run for 37 seconds, then double-click: the log shows `2026-12-23 10:00:37am · 00:37 active` and the full start/end span. Dates use your Mac’s local time zone. If paused before saving, the end time is when you paused.
- **Mood (left of the notch):** shows **😊 Set mood**. Click it to pick a mood emoji from a menu. Choose **Add custom mood…** to enter your own emoji and mood name (up to 32 characters). Use **Choose emoji…** to open the Mac emoji picker, or type/paste an emoji. **Save mood** adds it to the menu and selects it immediately. Your custom moods and selected mood are remembered next time the app opens.
- **Block cursor at notch:** on whenever the app launches. The pointer stops just outside the physical camera cutout when moving or dragging into it from either side or below. Move down and around the notch to reach the other side. The mood, timer and visible menu bar remain reachable. Protection works with **Hide Notch** on or off and adapts when displays change. Switch it off to restore normal pointer movement; quitting the app also stops protection.

  The guard checks that macOS actually creates and enables its mouse-event filter. It does not require a broader Accessibility grant when macOS allows that filter directly. **Cursor stops at the physical notch** means the filter is active. If macOS denies the filter, the app explicitly reports **Not active** and provides **Allow access…**; use the corresponding Accessibility setting only in that case. The switch requests protection; the status confirms whether it is running. The guard handles mouse movement and dragging; it does not monitor keyboard input or save mouse events.

With **Hide Notch** on, the timer and mood sit on the black bar. With it off, the notch is drawn wider (black, with rounded bottom corners like the real notch) so the timer and mood sit inside it. They sit on top of the menu bar so they can be clicked. If an app has so many menus that they reach the notch, the last ones are covered.

### First launch after downloading
This app isn't signed with an Apple Developer ID, so macOS may say it "can't be opened" the first time. To open it anyway:
- **Right-click** (or Control-click) **Notch Hider** → **Open** → **Open**, or
- Go to **System Settings → Privacy & Security** and click **Open Anyway**.

You only need to do this once.

**Optional:**
- Drag the app into the **Applications** folder.
- To start it automatically at login, add it under **System Settings → General → Login Items**.

---

## Bar height: 33 pt

Measured on this MacBook's built-in display (1728 × 1117 pt, Retina 2×):

| Measurement | Value |
|---|---|
| Notch height (`safeAreaInsets.top`) | 32 pt |
| Menu bar height | 33 pt |
| **Bar height used** | **33 pt** |

The app never makes the bar shorter than the notch. On a Mac with a taller notch, it uses the notch height instead.

---

## How it works

- The black bar is a borderless window across the top of the display that has the notch.
- **Window layer:** it sits on the same layer as the system menu bar (layer 24), placed directly *behind* the menu bar. That way the menu titles (layer 24) and menu bar icons (layer 25) draw on top of the black.
- **Clicks pass through** the bar, so the menu bar works as usual.
- The bar shows on every desktop and over full-screen apps.

### Known limitation
On macOS 26 the menu bar picks light or dark text based on the **desktop wallpaper**, not on the bar behind it. With a dark wallpaper you get white icons on black (ideal). With a light wallpaper the menu bar text may stay dark and be hard to read. Use a darker wallpaper in that case.

---

## Project files

```
NotchHider/
├── Notch Hider.app     The app: double-click to run
├── README.md           This file
├── build.sh            Rebuilds the app from src/
├── src/
│   ├── app.js          App code: control window + black bar
│   ├── icon.js         Draws the app icon
│   ├── CursorGuard.m   Native mouse-event filter and helper lifecycle
│   └── CursorBoundary.h  Notch collision geometry
├── bug-screenshots/    User-reported glitches and BUG-REPORTS.md
├── notch.js            Earlier script-only version (no window)
└── hide_notch.sh       Turns the script-only version on/off
```

---

## Building

The main app uses **JavaScript for Automation (JXA)**, built into macOS. The cursor guard is an Objective-C helper compiled with Apple's Command Line Tools (`xcrun clang`); full Xcode is not required. Packaging uses `osacompile`, `sips`, `iconutil`, `plutil`, and `codesign`. The helper is bundled inside the app and exits when the main app quits; no login item or launch agent is installed.

Run regression checks with `node tests/timer.cjs` and `node tests/moods.cjs` (requires Node.js).

Test cursor geometry without moving the pointer or granting permissions:

```sh
xcrun clang -Wall -Wextra -framework CoreGraphics tests/cursor-boundary.c -o /tmp/notch-cursor-tests
/tmp/notch-cursor-tests
```

After building, run `python3 tests/cursor-helper.py` to check helper startup, on/off status, permission-state handling, and cleanup when the parent exits. This does not request or grant Accessibility permission. Live physical pointer blocking should also be checked after allowing access: approach from below, left and right, try a fast sweep and a drag, and check the mood/timer, Hide Notch on/off, another display, and quitting.

Test release after repeated edge contact using unposted events (no actual pointer movement or access needed):

```sh
xcrun clang -fobjc-arc -Wall -Wextra -Wno-unused-parameter -framework AppKit -framework ApplicationServices tests/cursor-events.m -o /tmp/notch-cursor-event-tests
/tmp/notch-cursor-event-tests
```

Local development builds use an ad-hoc signature by default. macOS ties privacy grants to that exact build; an old permission row can remain checked after the executable changes while the new filter is denied. Save the timer and fully quit before replacing a build. If a fresh build reports **Not active** despite a checked row, remove only Notch Hider from the Accessibility list, add this exact app again, and verify that the app reports the filter active. Avoid replacing/re-signing the app again after granting access.

If an existing Apple Development or Developer ID identity is available, use the same identity for the helper and app across builds:

```sh
NOTCH_HIDER_SIGN_IDENTITY="Your existing code-signing identity" ./build.sh
```

The build script does not create certificates or change Keychain trust.

After editing `src/app.js`, quit the app and rebuild:

```sh
./build.sh
```

---

## Contact

Questions, bug reports or ideas: **kaiwebguru@gmail.com**. You can also click the **Contact** link at the bottom of the app window.

---

## Changelog

**December 24, 2026 (1.0 Beta)**
- Cursor release follow-up: explicitly disable hardware-event suppression for each boundary correction, restore the default immediately afterward, and then restore tracking. Re-associating tracking alone was insufficient on the test Mac.
- Fixed the permission loop: start the mouse-only event filter based on its actual availability instead of rejecting it because a broader Accessibility trust check is false. Report active only after the filter is enabled.
- Fixed the cursor sticking after touching the notch: restore physical tracking immediately after each boundary correction, and keep active tracking history across helper status checks.
- Cursor guard: automatically enabled at launch, with a physical notch boundary for mouse movement and dragging, display-aware geometry, on/off switch, and clear Accessibility access status.
- Add custom moods with an emoji and mood name, alongside the built-in choices. Custom moods and the selected mood persist after quitting.

**December 23, 2026 (1.0 Beta)**
- Double-click the timer to save and reset a session, with persistent date/time spans and active durations in a dropdown below the timer. Use ▾ to review past logs.
- Round corners: optional rounded screen corners.
- Timer next to the notch: starts at 00:00, click to start and stop, right-click to reset.
- Mood next to the notch: a smiley with "Set mood" by default; click to choose another emoji.
- New switches in the app window turn each extra on or off.
- With Hide Notch off, the notch is drawn wider to hold the timer and mood, instead of them showing up as loose black boxes (or not at all).
- Round corners can only be turned on while Hide Notch is on. With the notch visible, the top corners hung below the menu bar.

**December 17, 2026**
- Fixed the black bar sometimes showing up in the middle of the screen instead of at the top. macOS could move the bar's window without telling the app, and the app only placed the bar once, at launch. The app now moves the bar back whenever displays change (monitor plugged in or out, lid, resolution, wake, Spaces). It also checks every 2 seconds where the bar is really drawn and fixes it if it has moved.
- With several displays, the bar is now placed behind the menu bar of the notch display specifically.
- If the built-in display isn't in use (lid closed), no bar is drawn.
- Added a short note from Kai at the bottom of the app window, with a clickable email link for bug reports.

**December 12, 2026**
- Measured the notch and menu bar, and confirmed a 33 pt bar height.
- Created the first version: a script (`hide_notch.sh`) that turns the bar on or off.
- Built `Notch Hider.app` with an on/off switch window and its own icon.
- Fixed menu bar icons being hidden: the bar now sits behind the menu bar instead of on top of it.
