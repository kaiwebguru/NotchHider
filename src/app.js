// Notch Hider: a small window with a switch that shows/hides a black bar over the notch.
ObjC.import("AppKit");
ObjC.import("CoreGraphics");

var DEFAULT_HEIGHT = 33; // measured: notch = 32pt, menu bar = 33pt on this MacBook
var bar = null, ctlWin = null, toggle = null, statusLabel = null, controller = null;

function notchScreen() {
  var screens = $.NSScreen.screens;
  for (var i = 0; i < screens.count; i++) {
    var s = screens.objectAtIndex(i);
    if (s.safeAreaInsets.top > 0) return s;
  }
  return $.NSScreen.mainScreen;
}

function makeBar() {
  var s = notchScreen(), f = s.frame;
  var h = Math.max(DEFAULT_HEIGHT, s.safeAreaInsets.top);
  var w = $.NSWindow.alloc.initWithContentRectStyleMaskBackingDefer(
    $.NSMakeRect(f.origin.x, f.origin.y + f.size.height - h, f.size.width, h),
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

// The system menu bar window (owned by Window Server, level 24). We sit directly
// behind it, so menu titles and icons draw on top of our black bar.
function menubarWindowNumber() {
  var list = ObjC.deepUnwrap(ObjC.castRefToObject(
    $.CGWindowListCopyWindowInfo($.kCGWindowListOptionOnScreenOnly, 0)));
  for (var i = 0; i < list.length; i++) {
    var w = list[i];
    if (w.kCGWindowLayer == 24 && w.kCGWindowOwnerName == "Window Server") return w.kCGWindowNumber;
  }
  return 0;
}

function showBar() {
  var n = menubarWindowNumber();
  if (n) bar.orderWindowRelativeTo($.NSWindowBelow, n);
  else bar.orderFrontRegardless;
}

function setHidden(on) {
  if (on) showBar(); else bar.orderOut(null);
  toggle.state = on ? 1 : 0;
  statusLabel.stringValue = on ? "Notch is hidden" : "Notch is visible";
}

ObjC.registerSubclass({
  name: "NotchController",
  methods: {
    "toggled:": { types: ["void", ["id"]], implementation: function (sender) { setHidden(sender.state == 1); } }
  }
});

function buildUI() {
  var W = 300, H = 130;
  ctlWin = $.NSWindow.alloc.initWithContentRectStyleMaskBackingDefer(
    $.NSMakeRect(0, 0, W, H),
    $.NSWindowStyleMaskTitled | $.NSWindowStyleMaskClosable | $.NSWindowStyleMaskMiniaturizable,
    $.NSBackingStoreBuffered, false);
  ctlWin.title = "Notch Hider";
  ctlWin.releasedWhenClosed = false;
  var v = ctlWin.contentView;

  var title = $.NSTextField.labelWithString("Hide Notch");
  title.font = $.NSFont.boldSystemFontOfSize(17);
  title.frame = $.NSMakeRect(24, 72, 180, 24);
  v.addSubview(title);

  statusLabel = $.NSTextField.labelWithString("");
  statusLabel.textColor = $.NSColor.secondaryLabelColor;
  statusLabel.frame = $.NSMakeRect(24, 50, 200, 18);
  v.addSubview(statusLabel);

  controller = $.NotchController.alloc.init;
  toggle = $.NSSwitch.alloc.initWithFrame($.NSMakeRect(W - 24 - 42, 70, 42, 26));
  toggle.target = controller;
  toggle.action = "toggled:";
  v.addSubview(toggle);

  var note = $.NSTextField.labelWithString("Quit the app (⌘Q) to remove the bar.");
  note.font = $.NSFont.systemFontOfSize(11);
  note.textColor = $.NSColor.tertiaryLabelColor;
  note.frame = $.NSMakeRect(24, 16, 260, 16);
  v.addSubview(note);

  ctlWin.center;
}

function run() {
  bar = makeBar();
  buildUI();
  setHidden(true);               // hide the notch as soon as the app opens
  ctlWin.makeKeyAndOrderFront(null);
  $.NSApplication.sharedApplication.activateIgnoringOtherApps(true);
}

// Clicking the Dock icon brings the window back after it was closed
function reopen() {
  ctlWin.makeKeyAndOrderFront(null);
  $.NSApplication.sharedApplication.activateIgnoringOtherApps(true);
}
