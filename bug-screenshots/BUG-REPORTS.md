# Bug Reports

User-reported glitches, with the screenshot, what went wrong, and what was fixed. Add new reports at the top.

---

## Black bar shows up in the middle of the screen

| | |
|---|---|
| **Screenshot** | `Screenshot 2026-12-17 at 12.04.57 PM.png` |
| **Reported** | December 17, 2026 |
| **Resolved** | December 17, 2026 |
| **Status** | Fixed |

### What the user saw
The black bar was drawn across the lower part of the screen (about three-quarters of the way down), cutting through open windows. The top of the screen had no bar, so the notch was not hidden. The switch in the app still said **Notch is hidden**.

### What happened
- I reproduced it once while testing. The bar landed at the same height as in the screenshot (Y = 832 pt on a 1117 pt-tall screen), with only the built-in display connected.
- At that moment the app's own record of the bar said it was at the top. The Window Server (the part of macOS that draws windows) was drawing it lower down. So macOS moved the bar's window without telling the app.
- The app placed the bar only once, when it opened, and never checked again. Once the bar was moved, it stayed in the wrong place until the app was quit.
- The exact trigger in macOS is still unknown. The bug didn't come back in 6 more launches.
- A related cause: the bar's position also went stale whenever the screen setup changed (monitor plugged in or out, lid, resolution, waking from sleep), because it was never recalculated.

### What was fixed (`src/app.js`)
1. **Moves the bar back when the screen setup changes:** monitor plugged in or out, lid opened or closed, resolution change, waking from sleep, switching desktops.
2. **Checks every 2 seconds** where the Window Server is really drawing the bar. If the bar has moved, the app hides it and puts it back at the top.
3. **More than one display:** the bar now goes behind the menu bar of the display with the notch, not whichever menu bar it found first.
4. **Lid closed:** no bar is drawn, instead of covering the top of the external monitor.

### How it was checked
- I made a temporary test copy of the app that moves the bar to the same spot as in the screenshot after 3 seconds. The app moved it back to the top within about a second.
- The rebuilt `Notch Hider.app` opens with the bar correctly at the top of the screen.

### Known remaining behavior
If macOS moves the bar again, it can stay in the wrong place for up to 2 seconds before the app moves it back.
