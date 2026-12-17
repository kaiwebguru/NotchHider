# Notch Hider

A simple Mac app that hides the black camera notch by drawing a black bar across the top of the screen, behind the menu bar, so the menu titles and icons stay visible.

| | |
|---|---|
| **Created by** | Developer Kai |
| **Date created** | December 12, 2026 |
| **Last updated** | December 17, 2026 |
| **Platform** | macOS 26 (Tahoe), MacBook with a notch |

---

## How to use

1. Double-click **`Notch Hider.app`**.
2. A small window opens with a **Hide Notch** switch. The notch is hidden as soon as the app opens.
3. Flip the switch to show or hide the black bar.
4. Closing the window keeps the bar. Click the app's Dock icon to bring the window back.
5. Quit the app (⌘Q) to remove the bar completely.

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
│   └── icon.js         Draws the app icon
├── bug-screenshots/    User-reported glitches and BUG-REPORTS.md
├── notch.js            Earlier script-only version (no window)
└── hide_notch.sh       Turns the script-only version on/off
```

---

## Building

You don't need Xcode. The app is written in **JavaScript for Automation (JXA)**, which is built into macOS, and is packaged with macOS's built-in tools (`osacompile`, `sips`, `iconutil`, `plutil`, `codesign`).

After editing `src/app.js`, quit the app and rebuild:

```sh
./build.sh
```

---

## Contact

Questions, bug reports or ideas: **kaiwebguru@gmail.com**. You can also click the **Contact** link at the bottom of the app window.

---

## Changelog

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
