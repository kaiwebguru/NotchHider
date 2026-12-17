// Notch Hider: a small window with a switch that shows/hides a black bar over the notch.
ObjC.import("AppKit");
ObjC.import("CoreGraphics");

var CONTACT_EMAIL = "kaiwebguru@gmail.com";
var DEFAULT_HEIGHT = 33; // measured: notch = 32pt, menu bar = 33pt on this MacBook
var bar = null, ctlWin = null, toggle = null, statusLabel = null, controller = null;
var hideOn = false;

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
function barFrame(s) {
  var f = s.frame;
  var h = Math.max(DEFAULT_HEIGHT, s.safeAreaInsets.top);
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

function setHidden(on) {
  hideOn = on;
  updateBar();
  toggle.state = on ? 1 : 0;
  statusLabel.stringValue = on ? "Notch is hidden" : "Notch is visible";
}

ObjC.registerSubclass({
  name: "NotchController",
  methods: {
    "contact:": { types: ["void", ["id"]], implementation: function (sender) {
      $.NSWorkspace.sharedWorkspace.openURL($.NSURL.URLWithString("mailto:" + CONTACT_EMAIL + "?subject=Notch%20Hider"));
    } },
    "toggled:": { types: ["void", ["id"]], implementation: function (sender) { setHidden(sender.state == 1); } },
    // Displays added/removed/rearranged, resolution changed, lid opened/closed, wake from sleep
    "screensChanged:": { types: ["void", ["id"]], implementation: function (n) { updateBar(false); } },
    // Safety net: every 2 s, check where the Window Server is really drawing the bar.
    // macOS can move the bar's window on its own (seen as a black strip in the middle
    // of the screen) without telling the app, so the window's own frame isn't enough.
    "tick:": { types: ["void", ["id"]], implementation: function (t) {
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
}

function buildUI() {
  var W = 300, H = 214;
  ctlWin = $.NSWindow.alloc.initWithContentRectStyleMaskBackingDefer(
    $.NSMakeRect(0, 0, W, H),
    $.NSWindowStyleMaskTitled | $.NSWindowStyleMaskClosable | $.NSWindowStyleMaskMiniaturizable,
    $.NSBackingStoreBuffered, false);
  ctlWin.title = "Notch Hider";
  ctlWin.releasedWhenClosed = false;
  var v = ctlWin.contentView;

  var title = $.NSTextField.labelWithString("Hide Notch");
  title.font = $.NSFont.boldSystemFontOfSize(17);
  title.frame = $.NSMakeRect(24, 156, 180, 24);
  v.addSubview(title);

  statusLabel = $.NSTextField.labelWithString("");
  statusLabel.textColor = $.NSColor.secondaryLabelColor;
  statusLabel.frame = $.NSMakeRect(24, 134, 200, 18);
  v.addSubview(statusLabel);

  controller = $.NotchController.alloc.init;
  toggle = $.NSSwitch.alloc.initWithFrame($.NSMakeRect(W - 24 - 42, 154, 42, 26));
  toggle.target = controller;
  toggle.action = "toggled:";
  v.addSubview(toggle);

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
  buildUI();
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
