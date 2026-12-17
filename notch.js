// NotchHider: draws a black, click-through bar across the top of the built-in display.
ObjC.import("AppKit");

var DEFAULT_HEIGHT = 33; // measured: notch = 32pt, menu bar = 33pt on this MacBook

var app = $.NSApplication.sharedApplication;
app.setActivationPolicy($.NSApplicationActivationPolicyAccessory); // no Dock icon

// Find the screen with the notch (fall back to the main screen)
var screens = $.NSScreen.screens, target = $.NSScreen.mainScreen;
for (var i = 0; i < screens.count; i++) {
  var s = screens.objectAtIndex(i);
  if (s.safeAreaInsets.top > 0) { target = s; break; }
}
var f = target.frame;
var notch = target.safeAreaInsets.top;
var height = Math.max(DEFAULT_HEIGHT, notch); // never shorter than the notch

var rect = $.NSMakeRect(f.origin.x, f.origin.y + f.size.height - height, f.size.width, height);
var win = $.NSWindow.alloc.initWithContentRectStyleMaskBackingDefer(
  rect, $.NSWindowStyleMaskBorderless, $.NSBackingStoreBuffered, false);
win.backgroundColor = $.NSColor.blackColor;
win.opaque = true;
win.hasShadow = false;
win.ignoresMouseEvents = true;          // clicks pass through to the menu bar
win.level = 26;  // menu bar = 24, menu bar icons = 25; drop-down menus (101) stay on top
win.collectionBehavior =
  $.NSWindowCollectionBehaviorCanJoinAllSpaces |
  $.NSWindowCollectionBehaviorStationary |
  $.NSWindowCollectionBehaviorIgnoresCycle |
  $.NSWindowCollectionBehaviorFullScreenAuxiliary;
win.orderFrontRegardless;

app.run;
