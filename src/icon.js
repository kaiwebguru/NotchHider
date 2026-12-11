// Draws the app icon (a screen with a black top bar + notch) to a 1024px PNG.
ObjC.import("AppKit");
function run(argv) {
  var S = 1024, img = $.NSImage.alloc.initWithSize($.NSMakeSize(S, S));
  img.lockFocus;
  $.NSColor.colorWithSRGBRedGreenBlueAlpha(0.93, 0.94, 0.96, 1).setFill;
  $.NSBezierPath.bezierPathWithRoundedRectXRadiusYRadius($.NSMakeRect(100, 100, 824, 824), 185, 185).fill;
  $.NSColor.colorWithSRGBRedGreenBlueAlpha(0.35, 0.55, 0.95, 1).setFill;
  $.NSBezierPath.bezierPathWithRoundedRectXRadiusYRadius($.NSMakeRect(180, 220, 664, 560), 40, 40).fill;
  $.NSColor.blackColor.setFill;
  $.NSBezierPath.bezierPathWithRoundedRectXRadiusYRadius($.NSMakeRect(180, 690, 664, 90), 40, 40).fill;
  $.NSBezierPath.fillRect($.NSMakeRect(180, 690, 664, 50));
  img.unlockFocus;
  var rep = $.NSBitmapImageRep.imageRepWithData(img.TIFFRepresentation);
  rep.representationUsingTypeProperties($.NSBitmapImageFileTypePNG, $()).writeToFileAtomically(argv[0], true);
}
