// Notch Hider: a small window with a switch that shows/hides a black bar over the notch.
ObjC.import("AppKit");
ObjC.import("CoreGraphics");

var CONTACT_EMAIL = "kaiwebguru@gmail.com";
var DEFAULT_HEIGHT = 33; // measured: notch = 32pt, menu bar = 33pt on this MacBook
var CORNER_RADIUS = 12;  // rounded screen corners, in points
var bar = null, ctlWin = null, toggle = null, statusLabel = null, controller = null;
var hideOn = false;

// Extras (v1.0 beta): rounded corners, a timer right of the notch, a mood emoji left of it
var MOODS = [
  ["\uD83D\uDE0A", "Set mood"],   // default: smiley + "Set mood"
  ["\uD83D\uDE04", "Happy"], ["\uD83D\uDE0E", "Cool"], ["\uD83E\uDD73", "Party"],
  ["\uD83E\uDD14", "Thinking"], ["\uD83D\uDE34", "Sleepy"], ["\uD83D\uDE22", "Sad"],
  ["\uD83D\uDE21", "Angry"], ["\uD83E\uDD12", "Sick"], ["\u2615\uFE0F", "Coffee"],
  ["\uD83D\uDD25", "On fire"], ["\u2764\uFE0F", "Love"]
];
var BUILT_IN_MOOD_COUNT = MOODS.length;
var CUSTOM_MOOD_KEY = "customMoods.v1";
var customMoodAlert = null, customMoodEmojiField = null;
var prefs = $.NSUserDefaults.standardUserDefaults;
var cornersOn = true, timerOn = true, moodOn = true;
var cornersSwitch = null, notchExt = null, extBox = null;
var corners = [], timerWin = null, timerBtn = null, moodWin = null, moodBtn = null, moodMenu = null;
var timerRunning = false, timerStart = 0, timerElapsed = 0;   // ms
var moodIndex = 0;
var timerSessionStart = null, timerSessionEnd = null;
var timerLogs = [], timerLogMenu = null, timerHistoryBtn = null;
var pendingTimerClick = null, pendingTimerClickAt = 0;
var TIMER_LOG_KEY = "timerSessionLogs.v1";
var cursorGuardTask = null, cursorGuardOn = true;
var cursorStatusPath = null, cursorCommandPath = null;
var cursorStatusLabel = null, cursorAccessButton = null;

function cursorGuardCommand(command) {
  if (cursorCommandPath) $(command).writeToFileAtomicallyEncodingError(cursorCommandPath, true, $.NSUTF8StringEncoding, null);
}

function loadCursorGuard() {
  try {
    if (cursorGuardTask && cursorGuardTask.running) return;
    var root = $.NSBundle.mainBundle.bundlePath.js;
    var executable = root + "/Contents/Helpers/Notch Hider Cursor Guard.app/Contents/MacOS/CursorGuard";
    var pid = $.NSProcessInfo.processInfo.processIdentifier;
    var temp = $.NSTemporaryDirectory().js + "notch-cursor-" + pid;
    cursorStatusPath = temp + ".status";
    cursorCommandPath = temp + ".command";
    $.NSFileManager.defaultManager.removeItemAtPathError(cursorStatusPath, null);
    cursorGuardCommand(cursorGuardOn ? "on" : "off");
    cursorGuardTask = $.NSTask.alloc.init;
    cursorGuardTask.launchPath = executable;
    cursorGuardTask.arguments = [cursorStatusPath, cursorCommandPath, String(pid)];
    cursorGuardTask.standardOutput = $.NSFileHandle.fileHandleForWritingAtPath("/dev/null");
    cursorGuardTask.standardError = $.NSFileHandle.fileHandleForWritingAtPath("/dev/null");
    cursorGuardTask.launch;
  } catch (e) { cursorGuardTask = null; }
  refreshCursorGuard();
}

function refreshCursorGuard() {
  if (!cursorStatusLabel) return;
  var state = "starting";
  if (!cursorGuardTask || !cursorGuardTask.running) state = "failed";
  else {
    var saved = $.NSString.stringWithContentsOfFileEncodingError(cursorStatusPath, $.NSUTF8StringEncoding, null);
    var value = saved ? ObjC.unwrap(saved) : null;
    if (typeof value == "string" && value.length) state = value;
  }
  var messages = {
    starting: "Starting cursor protection…",
    active: "Cursor stops at the physical notch.",
    off: "Cursor protection is off.",
    "no-notch": "Waiting for the built-in notch display.",
    "permission-needed": "Not active: macOS denied the mouse filter. Check access.",
    failed: "Not active: cursor protection could not start."
  };
  cursorStatusLabel.stringValue = messages[state] || messages.failed;
  cursorAccessButton.hidden = !cursorGuardOn || (state != "permission-needed" && state != "failed");
  cursorAccessButton.title = state == "permission-needed" ? "Allow access…" : "Retry";
}

function loadTimerLogs() {
  try {
    var saved = prefs.stringForKey(TIMER_LOG_KEY);
    var logs = saved ? JSON.parse(ObjC.unwrap(saved)) : [];
    if (Array.isArray(logs)) timerLogs = logs.filter(function (log) {
      return log && typeof log.startedAt == "number" && isFinite(log.startedAt) &&
        typeof log.endedAt == "number" && isFinite(log.endedAt) && log.endedAt >= log.startedAt &&
        typeof log.durationMs == "number" && isFinite(log.durationMs) && log.durationMs > 0;
    });
  } catch (e) { timerLogs = []; }
}

function fmtTimestamp(ms) {
  var d = new Date(ms);
  var two = function (n) { return (n < 10 ? "0" : "") + n; };
  var h = d.getHours();
  return d.getFullYear() + "-" + two(d.getMonth() + 1) + "-" + two(d.getDate()) + " " +
    two(h % 12 || 12) + ":" + two(d.getMinutes()) + ":" + two(d.getSeconds()) + (h < 12 ? "am" : "pm");
}

function cancelTimerClick() {
  if (pendingTimerClick) pendingTimerClick.invalidate;
  pendingTimerClick = null;
}

function toggleTimerAt(now) {
  if (timerRunning) {
    timerElapsed += Math.max(0, now - timerStart);
    timerSessionEnd = now;
    timerRunning = false;
  } else {
    if (timerSessionStart === null) timerSessionStart = now;
    timerStart = now;
    timerRunning = true;
  }
  refreshTimer();
  layoutExtras();
}

function resetTimer() {
  cancelTimerClick();
  timerRunning = false;
  timerElapsed = 0;
  timerSessionStart = null;
  timerSessionEnd = null;
  refreshTimer();
  layoutExtras();
}

function saveTimerSession(now) {
  var elapsed = timerElapsed + (timerRunning ? Math.max(0, now - timerStart) : 0);
  if (timerSessionStart !== null && elapsed > 0) {
    var log = { startedAt: timerSessionStart, endedAt: timerRunning ? now : timerSessionEnd, durationMs: elapsed };
    // Persist before resetting so a write failure does not discard the session.
    var nextLogs = [log].concat(timerLogs);
    prefs.setObjectForKey(JSON.stringify(nextLogs), TIMER_LOG_KEY);
    timerLogs = nextLogs;
    resetTimer();
  }
  showTimerLogs();
}

function showTimerLogs() {
  timerLogMenu = $.NSMenu.alloc.initWithTitle("Time logs");
  var header = timerLogMenu.addItemWithTitleActionKeyEquivalent("Time logs · " + timerLogs.length + " saved", "", "");
  header.enabled = false;
  timerLogMenu.addItem($.NSMenuItem.separatorItem);
  if (!timerLogs.length) {
    var empty = timerLogMenu.addItemWithTitleActionKeyEquivalent("No logs yet. Double-click the timer to save.", "", "");
    empty.enabled = false;
  }
  timerLogs.forEach(function (log) {
    var item = timerLogMenu.addItemWithTitleActionKeyEquivalent(
      fmtTimestamp(log.endedAt) + "  ·  " + fmtTime(log.durationMs) + " active\n" +
      "From " + fmtTimestamp(log.startedAt) + " → " + fmtTimestamp(log.endedAt), "", "");
    item.enabled = false;
    item.toolTip = "Active duration excludes pauses. Dates use your Mac's local time zone.";
  });
  // NSView coordinates start at the bottom: open immediately below the timer.
  timerLogMenu.popUpMenuPositioningItemAtLocationInView($(), $.NSMakePoint(0, -4), timerBtn);
}

// The built-in display with the notch, or null if none is connected (e.g. lid closed).
function notchScreen() {
  var screens = $.NSScreen.screens;
  for (var i = 0; i < screens.count; i++) {
    var s = screens.objectAtIndex(i);
    if (s.safeAreaInsets.top > 0) return s;
  }
  return null;
}

// Where the bar belongs right now: across the top edge of the notch screen.
// Screen coordinates change when displays are added/removed/rearranged, so this
// must be recomputed every time instead of only at launch.
function barHeight(s) { return Math.max(DEFAULT_HEIGHT, s.safeAreaInsets.top); }

function barFrame(s) {
  var f = s.frame;
  var h = barHeight(s);
  return $.NSMakeRect(f.origin.x, f.origin.y + f.size.height - h, f.size.width, h);
}

function makeBar() {
  var w = $.NSWindow.alloc.initWithContentRectStyleMaskBackingDefer(
    $.NSMakeRect(0, 0, 100, DEFAULT_HEIGHT),
    $.NSWindowStyleMaskBorderless, $.NSBackingStoreBuffered, false);
  w.backgroundColor = $.NSColor.blackColor;
  w.opaque = true;
  w.hasShadow = false;
  w.ignoresMouseEvents = true;   // clicks pass through to the menu bar
  w.releasedWhenClosed = false;
  w.level = 24;                  // same level as the menu bar; ordered behind it in showBar()
  w.collectionBehavior =
    $.NSWindowCollectionBehaviorCanJoinAllSpaces | $.NSWindowCollectionBehaviorStationary |
    $.NSWindowCollectionBehaviorIgnoresCycle | $.NSWindowCollectionBehaviorFullScreenAuxiliary;
  return w;
}

// The system menu bar window on the notch screen (owned by Window Server, level 24).
// We sit directly behind it, so menu titles and icons draw on top of our black bar.
// With several displays there is one menu bar per display: pick the one at the
// top of the notch screen (CG coordinates: origin at top-left of the main display).
function menubarWindowNumber(s) {
  var mainH = $.NSScreen.screens.objectAtIndex(0).frame.size.height;
  var f = s.frame, cgTop = mainH - (f.origin.y + f.size.height);
  var list = ObjC.deepUnwrap(ObjC.castRefToObject(
    $.CGWindowListCopyWindowInfo($.kCGWindowListOptionOnScreenOnly, 0)));
  for (var i = 0; i < list.length; i++) {
    var w = list[i], b = w.kCGWindowBounds;
    if (w.kCGWindowLayer == 24 && w.kCGWindowOwnerName == "Window Server" &&
        Math.abs(b.X - f.origin.x) < 1 && Math.abs(b.Y - cgTop) < 1) return w.kCGWindowNumber;
  }
  return 0;
}

// The bar's actual on-screen bounds according to the Window Server (CG coordinates).
function serverBounds() {
  var info = ObjC.deepUnwrap(ObjC.castRefToObject(
    $.CGWindowListCopyWindowInfo($.kCGWindowListOptionIncludingWindow, bar.windowNumber)));
  return (info && info.length && info[0].kCGWindowIsOnscreen) ? info[0].kCGWindowBounds : null;
}

function barIsWhereItBelongs(s) {
  var want = barFrame(s), b = serverBounds();
  if (!b) return false;
  var mainH = $.NSScreen.screens.objectAtIndex(0).frame.size.height;
  var cgY = mainH - (want.origin.y + want.size.height);
  return Math.abs(b.X - want.origin.x) < 1 && Math.abs(b.Y - cgY) < 1 &&
         Math.abs(b.Width - want.size.width) < 1 && Math.abs(b.Height - want.size.height) < 1;
}

// Put the bar where it belongs (or take it away). Safe to call at any time.
// force: the Window Server moved the bar behind Cocoa's back, so Cocoa still
// believes the frame is right and would skip a same-frame setFrame. Hide it and
// nudge the frame first so the real position is pushed again.
function updateBar(force) {
  layoutExtras();
  var s = hideOn ? notchScreen() : null;
  if (!s) { bar.orderOut(null); return; }
  var want = barFrame(s);
  if (force) {
    bar.orderOut(null);
    bar.setFrameDisplay($.NSMakeRect(want.origin.x, want.origin.y - 1, want.size.width, want.size.height), false);
  }
  bar.setFrameDisplay(want, true);
  var n = menubarWindowNumber(s);
  if (n) bar.orderWindowRelativeTo($.NSWindowBelow, n);
  else bar.orderFrontRegardless;
}


// ---------- Rounded corners ----------
// Four small click-through windows, one per corner of the usable screen. Each shows a
// black square with a quarter circle cut out, so the screen looks rounded. The top two
// sit just under the black bar (or the menu bar when the notch is shown).

// which: 0 top-left, 1 top-right, 2 bottom-left, 3 bottom-right
function cornerImage(which) {
  var R = CORNER_RADIUS, P = R * 2;              // draw at 2x for Retina
  var img = $.NSImage.alloc.initWithSize($.NSMakeSize(P, P));
  img.lockFocus;
  $.NSColor.blackColor.setFill;
  var cx = (which == 0 || which == 2) ? P : 0;   // circle center = corner facing the screen
  var cy = (which == 0 || which == 1) ? 0 : P;
  var path = $.NSBezierPath.bezierPathWithRect($.NSMakeRect(0, 0, P, P));
  path.appendBezierPathWithOvalInRect($.NSMakeRect(cx - P, cy - P, 2 * P, 2 * P));
  path.windingRule = 1;                          // even-odd: square minus circle
  path.fill;
  img.unlockFocus;
  img.size = $.NSMakeSize(R, R);
  return img;
}

function makeOverlay(level, clickThrough) {
  var w = $.NSPanel.alloc.initWithContentRectStyleMaskBackingDefer(
    $.NSMakeRect(0, 0, 10, 10),
    $.NSWindowStyleMaskBorderless | $.NSWindowStyleMaskNonactivatingPanel,
    $.NSBackingStoreBuffered, false);
  w.backgroundColor = $.NSColor.clearColor;
  w.opaque = false;
  w.hasShadow = false;
  w.ignoresMouseEvents = clickThrough;
  w.releasedWhenClosed = false;
  w.hidesOnDeactivate = false;
  w.level = level;
  w.collectionBehavior =
    $.NSWindowCollectionBehaviorCanJoinAllSpaces | $.NSWindowCollectionBehaviorStationary |
    $.NSWindowCollectionBehaviorIgnoresCycle | $.NSWindowCollectionBehaviorFullScreenAuxiliary;
  return w;
}

function makeCorners() {
  for (var i = 0; i < 4; i++) {
    var w = makeOverlay(24, true);
    var iv = $.NSImageView.imageViewWithImage(cornerImage(i));
    iv.imageScaling = 1;                         // scale to fit (the 2x image fills R x R)
    w.contentView = iv;
    corners.push(w);
  }
}

function placeCorners(s) {
  var f = s.frame, R = CORNER_RADIUS;
  var top = f.origin.y + f.size.height - barHeight(s);
  var left = f.origin.x, right = f.origin.x + f.size.width - R, bottom = f.origin.y;
  var spots = [[left, top - R], [right, top - R], [left, bottom], [right, bottom]];
  for (var i = 0; i < 4; i++) {
    corners[i].setFrameDisplay($.NSMakeRect(spots[i][0], spots[i][1], R, R), true);
    corners[i].orderFrontRegardless;
  }
}

// ---------- Widgets next to the notch ----------
// These windows sit above the menu bar (level 26) so they can be clicked.

function fmtTime(ms) {
  var t = Math.floor(ms / 1000), h = Math.floor(t / 3600), m = Math.floor(t / 60) % 60, sec = t % 60;
  var two = function (n) { return (n < 10 ? "0" : "") + n; };
  return (h ? h + ":" : "") + two(m) + ":" + two(sec);
}

function timerMs() { return timerElapsed + (timerRunning ? Math.max(0, Date.now() - timerStart) : 0); }

function refreshTimer() {
  if (!timerBtn) return;
  timerBtn.title = fmtTime(timerMs());
  timerBtn.contentTintColor = timerRunning ? $.NSColor.systemGreenColor : $.NSColor.whiteColor;
  // Blink a paused session twice per second; keep the hit area and layout stable.
  // A fresh/reset timer stays steady, and resuming restores full opacity at once.
  var paused = !timerRunning && timerSessionStart !== null;
  timerBtn.alphaValue = paused && Math.floor((Date.now() - timerSessionEnd) / 500) % 2 ? 0.15 : 1;
  timerBtn.toolTip = (timerRunning ? "Click to pause" : "Click to start or resume") +
    " · Double-click to save and reset · ▾ for time logs";
}

function refreshMood() {
  if (!moodBtn) return;
  moodBtn.title = MOODS[moodIndex][0] + " " + MOODS[moodIndex][1];
  moodBtn.toolTip = moodBtn.title + " · Click to choose or add a mood";
  if (moodMenu) {
    for (var i = 0; i < MOODS.length; i++) moodMenu.itemWithTag(i).state = i == moodIndex ? 1 : 0;
  }
}

function prepareCustomMood(emoji, name) {
  emoji = emoji.replace(/[\r\n\t]+/g, " ").trim();
  name = name.replace(/[\r\n\t]+/g, " ").trim();
  if (!emoji || !name) return { error: "Enter both an emoji and a mood name." };
  if (emoji.length > 32) return { error: "Please use a shorter emoji or emoji combination." };
  if (name.length > 32) return { error: "Keep the mood name to 32 characters or fewer." };
  return { mood: [emoji, name] };
}

function loadMoods() {
  MOODS = MOODS.slice(0, BUILT_IN_MOOD_COUNT);
  try {
    var saved = prefs.stringForKey(CUSTOM_MOOD_KEY);
    var custom = saved ? JSON.parse(ObjC.unwrap(saved)) : [];
    if (Array.isArray(custom)) custom.forEach(function (mood) {
      if (!Array.isArray(mood) || typeof mood[0] != "string" || typeof mood[1] != "string") return;
      var result = prepareCustomMood(mood[0], mood[1]);
      if (result.mood) MOODS.push(result.mood);
    });
  } catch (e) { /* Keep the built-in choices if saved custom moods cannot be read. */ }
  var index = prefs.integerForKey("moodIndex");
  moodIndex = index >= 0 && index < MOODS.length ? index : 0;
}

function rebuildMoodMenu() {
  moodMenu = $.NSMenu.alloc.initWithTitle("Mood");
  for (var i = 0; i < MOODS.length; i++) {
    if (i == BUILT_IN_MOOD_COUNT) moodMenu.addItem($.NSMenuItem.separatorItem);
    var item = moodMenu.addItemWithTitleActionKeyEquivalent(
      MOODS[i][0] + "  " + (i == 0 ? "Smiley" : MOODS[i][1]), "moodPicked:", "");
    item.target = controller;
    item.tag = i;
    item.state = i == moodIndex ? 1 : 0;
  }
  moodMenu.addItem($.NSMenuItem.separatorItem);
  var add = moodMenu.addItemWithTitleActionKeyEquivalent("Add custom mood…", "customMoodAdd:", "");
  add.target = controller;
  add.tag = -1;
}

function addCustomMood(emoji, name) {
  var result = prepareCustomMood(emoji, name);
  if (result.error) return result.error;
  var mood = result.mood, index = -1;
  for (var i = 0; i < MOODS.length; i++) {
    if (MOODS[i][0] == mood[0] && MOODS[i][1] == mood[1]) { index = i; break; }
  }
  if (index < 0) {
    var custom = MOODS.slice(BUILT_IN_MOOD_COUNT).concat([mood]);
    prefs.setObjectForKey(JSON.stringify(custom), CUSTOM_MOOD_KEY);
    MOODS.push(mood);
    index = MOODS.length - 1;
  }
  prefs.setIntegerForKey(index, "moodIndex");
  moodIndex = index;
  rebuildMoodMenu();
  refreshMood();
  layoutExtras();
  return null;
}

function makeCustomMoodDialog() {
  var alert = $.NSAlert.alloc.init;
  alert.messageText = "Add custom mood";
  alert.informativeText = "Choose an emoji and enter a mood name (up to 32 characters).";
  alert.addButtonWithTitle("Save mood");
  alert.addButtonWithTitle("Cancel");
  var view = $.NSView.alloc.initWithFrame($.NSMakeRect(0, 0, 330, 130));
  var emojiLabel = $.NSTextField.labelWithString("Emoji");
  emojiLabel.frame = $.NSMakeRect(0, 108, 330, 18);
  view.addSubview(emojiLabel);
  var emoji = $.NSTextField.alloc.initWithFrame($.NSMakeRect(0, 76, 84, 28));
  emoji.placeholderString = "e.g. 🌱";
  emoji.font = $.NSFont.systemFontOfSize(18);
  emoji.accessibilityLabel = "Custom mood emoji";
  view.addSubview(emoji);
  var picker = $.NSButton.alloc.initWithFrame($.NSMakeRect(92, 76, 150, 28));
  picker.title = "Choose emoji…";
  picker.bezelStyle = 1;
  picker.target = controller;
  picker.action = "customMoodEmoji:";
  view.addSubview(picker);
  var nameLabel = $.NSTextField.labelWithString("Mood name");
  nameLabel.frame = $.NSMakeRect(0, 46, 330, 18);
  view.addSubview(nameLabel);
  var name = $.NSTextField.alloc.initWithFrame($.NSMakeRect(0, 12, 330, 28));
  name.placeholderString = "e.g. Growing";
  name.accessibilityLabel = "Custom mood name";
  view.addSubview(name);
  emoji.nextKeyView = name;
  name.nextKeyView = emoji;
  alert.accessoryView = view;
  alert.window.initialFirstResponder = emoji;
  return { alert: alert, emoji: emoji, name: name };
}

function showCustomMoodDialog() {
  if (customMoodAlert) return;
  var dialog = makeCustomMoodDialog();
  customMoodAlert = dialog.alert;
  customMoodEmojiField = dialog.emoji;
  $.NSApplication.sharedApplication.activateIgnoringOtherApps(true);
  try {
    while (dialog.alert.runModal == $.NSAlertFirstButtonReturn) {
      var error;
      try { error = addCustomMood(dialog.emoji.stringValue.js, dialog.name.stringValue.js); }
      catch (e) { error = "Could not save your mood. Please try again."; }
      if (!error) break;
      dialog.alert.informativeText = error;
    }
  } finally {
    customMoodAlert = null;
    customMoodEmojiField = null;
  }
}

function widgetButton(action) {
  var b = $.NSButton.alloc.initWithFrame($.NSMakeRect(0, 0, 10, 10));
  b.bordered = false;
  b.font = $.NSFont.monospacedDigitSystemFontOfSizeWeight(13, 0.23);  // medium, like the menu bar
  b.contentTintColor = $.NSColor.whiteColor;
  b.target = controller;
  b.action = action;
  b.autoresizingMask = $.NSViewWidthSizable | $.NSViewHeightSizable;
  return b;
}

function widgetWindow(button) {
  var w = makeOverlay(26, false);
  w.backgroundColor = $.NSColor.blackColor;   // blends into the black bar
  w.opaque = true;
  w.contentView.addSubview(button);
  return w;
}

function makeWidgets() {
  timerBtn = widgetButton("timerClicked:");
  var tm = $.NSMenu.alloc.initWithTitle("Timer");
  var history = tm.addItemWithTitleActionKeyEquivalent("Show time logs…", "timerHistory:", "");
  history.target = controller;
  var reset = tm.addItemWithTitleActionKeyEquivalent("Reset timer", "timerReset:", "");
  reset.target = controller;
  timerBtn.menu = tm;                          // right-click
  timerWin = widgetWindow(timerBtn);
  timerHistoryBtn = widgetButton("timerHistory:");
  timerHistoryBtn.title = "▾";
  timerHistoryBtn.toolTip = "Show saved time logs";
  timerHistoryBtn.autoresizingMask = 0;
  timerBtn.autoresizingMask = 0;
  timerWin.contentView.addSubview(timerHistoryBtn);
  loadTimerLogs();

  moodBtn = widgetButton("moodClicked:");
  loadMoods();
  rebuildMoodMenu();
  moodWin = widgetWindow(moodBtn);
  refreshTimer();
  refreshMood();
}

// Left and right edges of the notch, from macOS's unobscured areas beside it.
function notchEdges(s) {
  var L = s.auxiliaryTopLeftArea, R = s.auxiliaryTopRightArea;
  if (R.size.width > 0 && L.size.width > 0) return [L.origin.x + L.size.width, R.origin.x];
  var mid = s.frame.origin.x + s.frame.size.width / 2;   // fallback: assume a 200 pt notch
  return [mid - 100, mid + 100];
}

// Returns the widget's frame [x, width] so the notch extension can wrap around it.
function placeWidget(w, btn, s, side) {
  var f = s.frame, h = barHeight(s), edges = notchEdges(s), GAP = 8;
  var historyWidth = side == "right" ? 22 : 0;
  var width = Math.ceil(btn.fittingSize.width) + 12 + historyWidth;
  var x = side == "left" ? edges[0] - GAP - width : edges[1] + GAP;
  w.setFrameDisplay($.NSMakeRect(x, f.origin.y + f.size.height - h, width, h), true);
  btn.frame = $.NSMakeRect(0, 0, width - historyWidth, h);
  if (historyWidth) timerHistoryBtn.frame = $.NSMakeRect(width - historyWidth, 0, historyWidth, h);
  w.orderFrontRegardless;
  return [x, width];
}

// ---------- Notch extension ----------
// With the notch visible, the timer and mood sit inside a black shape that makes the
// notch look wider: it spans the notch plus the widgets, with rounded bottom corners
// like the real notch, and its top is flush with the top of the screen.
var EXT_RADIUS = 10, EXT_PAD = 12;   // PAD >= RADIUS so the rounded ends aren't covered

function makeNotchExtension() {
  notchExt = makeOverlay(26, true);
  var box = $.NSBox.alloc.initWithFrame($.NSMakeRect(0, 0, 10, 10));
  box.boxType = 4;                 // custom
  box.borderWidth = 0;
  box.fillColor = $.NSColor.blackColor;
  box.cornerRadius = EXT_RADIUS;
  box.titlePosition = 0;           // no title
  notchExt.contentView.addSubview(box);
  extBox = box;
}

function placeNotchExtension(s, left, right) {
  var f = s.frame, h = barHeight(s), edges = notchEdges(s);
  var x0 = (left ? left[0] : edges[0]) - EXT_PAD;
  var x1 = (right ? right[0] + right[1] : edges[1]) + EXT_PAD;
  notchExt.setFrameDisplay($.NSMakeRect(x0, f.origin.y + f.size.height - h, x1 - x0, h), true);
  // Box is taller than the window, so its top corners are cut off: square at the
  // top of the screen, rounded at the bottom.
  extBox.frame = $.NSMakeRect(0, 0, x1 - x0, h + EXT_RADIUS);
  notchExt.orderFrontRegardless;
}

function layoutExtras() {
  var s = notchScreen();
  // Round corners only make sense with the black bar: with the notch visible the top
  // corners would hang below the menu bar.
  if (s && hideOn && cornersOn) placeCorners(s); else corners.forEach(function (w) { w.orderOut(null); });
  var left = null, right = null;
  if (s && moodOn) left = placeWidget(moodWin, moodBtn, s, "left"); else moodWin.orderOut(null);
  if (s && timerOn) right = placeWidget(timerWin, timerBtn, s, "right"); else timerWin.orderOut(null);
  if (s && !hideOn && (left || right)) {
    placeNotchExtension(s, left, right);
    // keep the widgets in front of the extension
    if (left) moodWin.orderFrontRegardless;
    if (right) timerWin.orderFrontRegardless;
  } else notchExt.orderOut(null);
}

function setHidden(on) {
  hideOn = on;
  updateBar();
  toggle.state = on ? 1 : 0;
  statusLabel.stringValue = on ? "Notch is hidden" : "Notch is visible";
  // Round corners need the black bar: greyed out (and shown off) while the notch is visible
  cornersSwitch.enabled = on;
  cornersSwitch.state = on && cornersOn ? 1 : 0;
  cornersSwitch.toolTip = on ? "" : "Turn on Hide Notch to use round corners";
}

ObjC.registerSubclass({
  name: "NotchController",
  methods: {
    "contact:": { types: ["void", ["id"]], implementation: function (sender) {
      $.NSWorkspace.sharedWorkspace.openURL($.NSURL.URLWithString("mailto:" + CONTACT_EMAIL + "?subject=Notch%20Hider"));
    } },
    "toggled:": { types: ["void", ["id"]], implementation: function (sender) { setHidden(sender.state == 1); } },
    "cornersToggled:": { types: ["void", ["id"]], implementation: function (b) { cornersOn = b.state == 1; layoutExtras(); } },
    "timerToggled:": { types: ["void", ["id"]], implementation: function (b) { timerOn = b.state == 1; layoutExtras(); } },
    "moodToggled:": { types: ["void", ["id"]], implementation: function (b) { moodOn = b.state == 1; layoutExtras(); } },
    "cursorToggled:": { types: ["void", ["id"]], implementation: function (b) {
      cursorGuardOn = b.state == 1;
      cursorGuardCommand(cursorGuardOn ? "on" : "off");
      refreshCursorGuard();
    } },
    "cursorAccess:": { types: ["void", ["id"]], implementation: function (b) {
      if (!cursorGuardTask || !cursorGuardTask.running) { loadCursorGuard(); return; }
      cursorGuardCommand("access");
      refreshCursorGuard();
    } },
    // Defer single clicks so a double-click never also pauses/resumes. Use the
    // original click timestamp so gesture recognition adds no recorded time.
    "timerClicked:": { types: ["void", ["id"]], implementation: function (b) {
      var event = $.NSApplication.sharedApplication.currentEvent;
      if (event && event.clickCount == 2) {
        var end = pendingTimerClick ? pendingTimerClickAt : Date.now();
        cancelTimerClick();
        saveTimerSession(end);
      } else if (!event || event.clickCount <= 1) {
        if (pendingTimerClick) {
          var previous = pendingTimerClickAt;
          cancelTimerClick();
          toggleTimerAt(previous);
        }
        pendingTimerClickAt = Date.now();
        pendingTimerClick = $.NSTimer.scheduledTimerWithTimeIntervalTargetSelectorUserInfoRepeats(
          $.NSEvent.doubleClickInterval + 0.02, controller, "timerSingleClick:", $(), false);
      }
    } },
    "timerSingleClick:": { types: ["void", ["id"]], implementation: function (t) {
      pendingTimerClick = null;
      toggleTimerAt(pendingTimerClickAt);
    } },
    "timerHistory:": { types: ["void", ["id"]], implementation: function (b) {
      if (pendingTimerClick) {
        var clickedAt = pendingTimerClickAt;
        cancelTimerClick();
        toggleTimerAt(clickedAt);
      }
      showTimerLogs();
    } },
    "timerReset:": { types: ["void", ["id"]], implementation: function (b) {
      resetTimer();
    } },
    "timerTick:": { types: ["void", ["id"]], implementation: function (t) {
      if (!timerRunning && timerSessionStart === null) return;
      var before = timerBtn.title.js.length;
      refreshTimer();
      if (timerBtn.title.js.length != before) layoutExtras();   // e.g. 59:59 -> 1:00:00
    } },
    "moodClicked:": { types: ["void", ["id"]], implementation: function (b) {
      moodMenu.popUpMenuPositioningItemAtLocationInView($(), $.NSMakePoint(0, b.frame.size.height + 4), b);
    } },
    "moodPicked:": { types: ["void", ["id"]], implementation: function (item) {
      if (item.tag < 0 || item.tag >= MOODS.length) return;
      moodIndex = item.tag;
      prefs.setIntegerForKey(moodIndex, "moodIndex");
      refreshMood();
      layoutExtras();   // width changes with the label
    } },
    "customMoodAdd:": { types: ["void", ["id"]], implementation: function (sender) {
      showCustomMoodDialog();
    } },
    "customMoodEmoji:": { types: ["void", ["id"]], implementation: function (sender) {
      if (!customMoodAlert) return;
      customMoodAlert.window.makeFirstResponder(customMoodEmojiField);
      $.NSApplication.sharedApplication.orderFrontCharacterPalette(null);
    } },
    // Displays added/removed/rearranged, resolution changed, lid opened/closed, wake from sleep
    "screensChanged:": { types: ["void", ["id"]], implementation: function (n) { updateBar(false); } },
    // Safety net: every 2 s, check where the Window Server is really drawing the bar.
    // macOS can move the bar's window on its own (seen as a black strip in the middle
    // of the screen) without telling the app, so the window's own frame isn't enough.
    "tick:": { types: ["void", ["id"]], implementation: function (t) {
      refreshCursorGuard();
      layoutExtras();
      if (!hideOn) return;
      var s = notchScreen();
      if (!s) { if (bar.isVisible) bar.orderOut(null); return; }
      if (!barIsWhereItBelongs(s)) updateBar(true);
    } }
  }
});

function watchScreens() {
  var nc = $.NSNotificationCenter.defaultCenter;
  nc.addObserverSelectorNameObject(controller, "screensChanged:",
    $.NSApplicationDidChangeScreenParametersNotification, $());
  var wnc = $.NSWorkspace.sharedWorkspace.notificationCenter;
  wnc.addObserverSelectorNameObject(controller, "screensChanged:", $.NSWorkspaceDidWakeNotification, $());
  wnc.addObserverSelectorNameObject(controller, "screensChanged:", $.NSWorkspaceActiveSpaceDidChangeNotification, $());
  $.NSTimer.scheduledTimerWithTimeIntervalTargetSelectorUserInfoRepeats(2, controller, "tick:", $(), true);
  $.NSTimer.scheduledTimerWithTimeIntervalTargetSelectorUserInfoRepeats(0.25, controller, "timerTick:", $(), true);
}

function buildUI() {
  var W = 300, H = 420;
  ctlWin = $.NSWindow.alloc.initWithContentRectStyleMaskBackingDefer(
    $.NSMakeRect(0, 0, W, H),
    $.NSWindowStyleMaskTitled | $.NSWindowStyleMaskClosable | $.NSWindowStyleMaskMiniaturizable,
    $.NSBackingStoreBuffered, false);
  ctlWin.title = "Notch Hider";
  ctlWin.releasedWhenClosed = false;
  var v = ctlWin.contentView;

  var title = $.NSTextField.labelWithString("Hide Notch");
  title.font = $.NSFont.boldSystemFontOfSize(17);
  title.frame = $.NSMakeRect(24, 362, 180, 24);
  v.addSubview(title);

  statusLabel = $.NSTextField.labelWithString("");
  statusLabel.textColor = $.NSColor.secondaryLabelColor;
  statusLabel.frame = $.NSMakeRect(24, 340, 200, 18);
  v.addSubview(statusLabel);

  controller = $.NotchController.alloc.init;
  toggle = $.NSSwitch.alloc.initWithFrame($.NSMakeRect(W - 24 - 42, 360, 42, 26));
  toggle.target = controller;
  toggle.action = "toggled:";
  v.addSubview(toggle);

  // Extras, each with its own switch
  var extras = [["Round corners", "cornersToggled:"],
                ["Timer (right of notch)", "timerToggled:"],
                ["Mood (left of notch)", "moodToggled:"],
                ["Block cursor at notch", "cursorToggled:"]];
  for (var i = 0; i < extras.length; i++) {
    var y = 300 - i * 30;
    var lbl = $.NSTextField.labelWithString(extras[i][0]);
    lbl.frame = $.NSMakeRect(24, y + 3, 200, 18);
    v.addSubview(lbl);
    var sw = $.NSSwitch.alloc.initWithFrame($.NSMakeRect(W - 24 - 38, y, 38, 22));
    sw.controlSize = 1;   // small
    sw.state = 1;
    sw.target = controller;
    sw.action = extras[i][1];
    v.addSubview(sw);
    if (i == 0) cornersSwitch = sw;
  }

  cursorStatusLabel = $.NSTextField.wrappingLabelWithString("Starting cursor protection…");
  cursorStatusLabel.font = $.NSFont.systemFontOfSize(11);
  cursorStatusLabel.textColor = $.NSColor.secondaryLabelColor;
  cursorStatusLabel.frame = $.NSMakeRect(24, 162, W - 48, 34);
  v.addSubview(cursorStatusLabel);
  cursorAccessButton = $.NSButton.alloc.initWithFrame($.NSMakeRect(24, 126, 130, 28));
  cursorAccessButton.title = "Allow access…";
  cursorAccessButton.bezelStyle = 1;
  cursorAccessButton.target = controller;
  cursorAccessButton.action = "cursorAccess:";
  cursorAccessButton.hidden = true;
  v.addSubview(cursorAccessButton);

  var note = $.NSTextField.labelWithString("Quit the app (⌘Q) to remove the bar.");
  note.font = $.NSFont.systemFontOfSize(11);
  note.textColor = $.NSColor.tertiaryLabelColor;
  note.frame = $.NSMakeRect(24, 104, 260, 16);
  v.addSubview(note);

  // A note from the author, with a clickable email below it
  var hello = $.NSTextField.wrappingLabelWithString(
    "Hi, my name is Kai and I created this app for a class project at Harvard University. " +
    "Please contact me if you find any bugs. Thanks for your support.");
  hello.font = $.NSFont.systemFontOfSize(11);
  hello.textColor = $.NSColor.secondaryLabelColor;
  hello.frame = $.NSMakeRect(24, 34, W - 48, 60);
  v.addSubview(hello);

  var contact = $.NSButton.alloc.initWithFrame($.NSMakeRect(26, 12, 260, 18));
  contact.bordered = false;
  contact.title = CONTACT_EMAIL;
  contact.font = $.NSFont.systemFontOfSize(11);
  contact.contentTintColor = $.NSColor.linkColor;
  contact.alignment = $.NSTextAlignmentLeft;
  contact.toolTip = "Send an email about Notch Hider";
  contact.target = controller;
  contact.action = "contact:";
  v.addSubview(contact);

  ctlWin.center;
}

function run() {
  bar = makeBar();
  makeCorners();
  makeNotchExtension();
  buildUI();
  makeWidgets();
  loadCursorGuard();              // independent of the black bar and other extras
  watchScreens();                // keep the bar at the top when displays change
  setHidden(true);               // hide the notch as soon as the app opens
  ctlWin.makeKeyAndOrderFront(null);
  $.NSApplication.sharedApplication.activateIgnoringOtherApps(true);
}

// Clicking the Dock icon brings the window back after it was closed
function reopen() {
  ctlWin.makeKeyAndOrderFront(null);
  $.NSApplication.sharedApplication.activateIgnoringOtherApps(true);
}
