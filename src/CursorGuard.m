#import <AppKit/AppKit.h>
#import <ApplicationServices/ApplicationServices.h>
#import "CursorBoundary.h"
#include <signal.h>
#include <unistd.h>

// Child of the main app; no launch agent or keyboard monitoring. The native
// event callback stays off the JXA hot path and the child exits with its parent.
@interface NHCursorGuard : NSObject {
    CFMachPortRef _tap;
    CFRunLoopSourceRef _source;
    CGRect _notch;
    CGPoint _previous;
    CGFloat _gap;
    BOOL _hasPrevious;
    NSString *_status;
}
- (void)start;
- (void)stop;
- (void)requestAccess;
- (NSString *)status;
- (NSString *)diagnostics;
- (void)refreshGeometry;
- (CGEventRef)handleEvent:(CGEventRef)event type:(CGEventType)type;
@end

static CGEventRef NHMouseEvent(CGEventTapProxy proxy, CGEventType type, CGEventRef event, void *info) {
    return [(__bridge NHCursorGuard *)info handleEvent:event type:type];
}

static void NHWarpPointer(CGPoint point) {
    // Some macOS versions still suppress hardware motion after a warp even
    // when re-association succeeds. A source-scoped interval does not reliably
    // cover CGWarpMouseCursorPosition (which takes no event source). Scope the
    // legacy process-local interval to this one call, as Wine's Mac driver does.
#pragma clang diagnostic push
#pragma clang diagnostic ignored "-Wdeprecated-declarations"
    CGSetLocalEventsSuppressionInterval(0.0);
    CGWarpMouseCursorPosition(point);
    CGSetLocalEventsSuppressionInterval(0.25); // restore the documented default
#pragma clang diagnostic pop
    // A warp can suppress physical mouse/trackpad input for a short interval.
    // Restore tracking immediately, including after repeated edge collisions.
    CGAssociateMouseAndMouseCursorPosition(true);
}

@implementation NHCursorGuard
- (instancetype)init {
    self = [super init];
    if (self) {
        _status = @"off";
        [[NSNotificationCenter defaultCenter] addObserver:self selector:@selector(screenChanged:)
            name:NSApplicationDidChangeScreenParametersNotification object:nil];
        NSNotificationCenter *workspace = NSWorkspace.sharedWorkspace.notificationCenter;
        [workspace addObserver:self selector:@selector(screenChanged:) name:NSWorkspaceDidWakeNotification object:nil];
        [workspace addObserver:self selector:@selector(screenChanged:) name:NSWorkspaceActiveSpaceDidChangeNotification object:nil];
        [self refreshGeometry];
    }
    return self;
}
- (void)screenChanged:(NSNotification *)note { [self refreshGeometry]; }
- (void)refreshGeometry {
    _notch = CGRectZero;
    _hasPrevious = NO;
    NSArray<NSScreen *> *screens = NSScreen.screens;
    CGFloat primaryTop = screens.firstObject.frame.origin.y + screens.firstObject.frame.size.height;
    for (NSScreen *screen in screens) {
        CGFloat height = screen.safeAreaInsets.top;
        NSRect left = screen.auxiliaryTopLeftArea, right = screen.auxiliaryTopRightArea;
        if (height <= 0 || left.size.width <= 0 || right.size.width <= 0) continue;
        CGFloat x0 = NSMaxX(left), x1 = NSMinX(right);
        if (x1 <= x0) continue;
        _notch = CGRectMake(x0, primaryTop - NSMaxY(screen.frame), x1 - x0, height);
        _gap = 1.0 / screen.backingScaleFactor; // one physical pixel outside the cutout
        break;
    }
}
- (void)removeTap {
    if (_tap) CGEventTapEnable(_tap, false);
    if (_source) {
        CFRunLoopRemoveSource(CFRunLoopGetMain(), _source, kCFRunLoopCommonModes);
        CFRelease(_source); _source = NULL;
    }
    if (_tap) { CFMachPortInvalidate(_tap); CFRelease(_tap); _tap = NULL; }
    _hasPrevious = NO;
}
- (void)start {
    if (CGRectIsEmpty(_notch)) { [self removeTap]; _status = @"no-notch"; return; }
    // Check the capability we actually use: a mouse-only event tap. Keyboard
    // Accessibility trust is not a prerequisite when macOS permits this tap.
    if (_tap && !CFMachPortIsValid(_tap)) [self removeTap];
    // The watchdog polls access/state every 250 ms. A healthy tap must keep its
    // event history rather than repeatedly re-enabling and rebasing tracking.
    if (_tap && CGEventTapIsEnabled(_tap) && _hasPrevious) { _status = @"active"; return; }
    if (!_tap) {
        CGEventMask mask = CGEventMaskBit(kCGEventMouseMoved) |
            CGEventMaskBit(kCGEventLeftMouseDragged) | CGEventMaskBit(kCGEventRightMouseDragged) |
            CGEventMaskBit(kCGEventOtherMouseDragged) | CGEventMaskBit(kCGEventLeftMouseDown) |
            CGEventMaskBit(kCGEventLeftMouseUp) | CGEventMaskBit(kCGEventRightMouseDown) |
            CGEventMaskBit(kCGEventRightMouseUp) | CGEventMaskBit(kCGEventOtherMouseDown) |
            CGEventMaskBit(kCGEventOtherMouseUp);
        _tap = CGEventTapCreate(kCGSessionEventTap, kCGHeadInsertEventTap, kCGEventTapOptionDefault,
            mask, NHMouseEvent, (__bridge void *)self);
        if (!_tap) { _status = AXIsProcessTrusted() ? @"failed" : @"permission-needed"; return; }
        _source = CFMachPortCreateRunLoopSource(kCFAllocatorDefault, _tap, 0);
        if (!_source) { [self removeTap]; _status = @"failed"; return; }
        CFRunLoopAddSource(CFRunLoopGetMain(), _source, kCFRunLoopCommonModes);
    }
    CGEventTapEnable(_tap, true);
    if (!CGEventTapIsEnabled(_tap)) {
        [self removeTap];
        _status = AXIsProcessTrusted() ? @"failed" : @"permission-needed";
        return;
    }
    _status = @"active";
    // Recover immediately if the pointer was already inside at launch/wake.
    CGEventRef position = CGEventCreate(NULL);
    if (position) {
        CGPoint point = CGEventGetLocation(position);
        if (NHInsideNotch(point, _notch)) {
            point = NHOutsideNotch(point, _notch, _gap);
            NHWarpPointer(point);
        }
        _previous = point; _hasPrevious = YES;
        CFRelease(position);
    }
}
- (void)stop { [self removeTap]; _status = @"off"; }
- (void)requestAccess {
    AXIsProcessTrustedWithOptions((__bridge CFDictionaryRef)@{(__bridge NSString *)kAXTrustedCheckOptionPrompt: @YES});
    [self start];
}
- (NSString *)status { return _status; }
- (NSString *)diagnostics {
    return [NSString stringWithFormat:@"%@ notch=(%.2f,%.2f %.2fx%.2f) trusted=%d", _status,
        _notch.origin.x, _notch.origin.y, _notch.size.width, _notch.size.height, AXIsProcessTrusted()];
}
- (CGEventRef)handleEvent:(CGEventRef)event type:(CGEventType)type {
    if (type == kCGEventTapDisabledByTimeout || type == kCGEventTapDisabledByUserInput) {
        if (_tap) CGEventTapEnable(_tap, true);
        _hasPrevious = NO;
        return event;
    }
    if (CGRectIsEmpty(_notch)) return event;
    CGPoint desired = CGEventGetLocation(event);
    CGPoint previous = _hasPrevious ? _previous : desired;
    CGPoint clipped = NHConstrainPointer(previous, desired, _notch, _gap);
    if (!CGPointEqualToPoint(desired, clipped)) {
        // Warp does not generate another mouse event. Also fix this event's
        // location/deltas so a drag sees the same stopped point as the cursor.
        NHWarpPointer(clipped);
        CGEventSetLocation(event, clipped);
        CGEventSetIntegerValueField(event, kCGMouseEventDeltaX, (int64_t)llround(clipped.x - previous.x));
        CGEventSetIntegerValueField(event, kCGMouseEventDeltaY, (int64_t)llround(clipped.y - previous.y));
    }
    _previous = clipped; _hasPrevious = YES;
    return event;
}
- (void)dealloc {
    [self removeTap];
    [[NSNotificationCenter defaultCenter] removeObserver:self];
    [NSWorkspace.sharedWorkspace.notificationCenter removeObserver:self];
}
@end


#ifndef NH_CURSOR_GUARD_TESTS
int main(int argc, const char *argv[]) {
    @autoreleasepool {
        [NSApplication sharedApplication];
        [NSApp setActivationPolicy:NSApplicationActivationPolicyProhibited];
        NHCursorGuard *guard = [[NHCursorGuard alloc] init];
        if (argc == 2 && strcmp(argv[1], "--diagnose") == 0) {
            printf("%s\n", guard.diagnostics.UTF8String);
            return 0;
        }
        if (argc != 4) return 2;
        NSString *statusPath = [NSString stringWithUTF8String:argv[1]];
        NSString *commandPath = [NSString stringWithUTF8String:argv[2]];
        pid_t parent = (pid_t)strtol(argv[3], NULL, 10);
        if (parent <= 1 || getppid() != parent) return 2;
        __block NSString *lastStatus = nil;
        NSTimer *watchdog = [NSTimer timerWithTimeInterval:0.25 repeats:YES block:^(NSTimer *timer) {
            if (getppid() != parent || kill(parent, 0) != 0) {
                [guard stop];
                [[NSFileManager defaultManager] removeItemAtPath:statusPath error:NULL];
                [[NSFileManager defaultManager] removeItemAtPath:commandPath error:NULL];
                exit(0);
            }
            NSString *command = [NSString stringWithContentsOfFile:commandPath encoding:NSUTF8StringEncoding error:NULL];
            if ([command isEqualToString:@"access"]) {
                // Only produced by the main app's explicit Allow access button.
                [@"on" writeToFile:commandPath atomically:YES encoding:NSUTF8StringEncoding error:NULL];
                [guard requestAccess];
            } else if ([command isEqualToString:@"off"]) [guard stop];
            else [guard start];
            if (![lastStatus isEqualToString:guard.status]) {
                [guard.status writeToFile:statusPath atomically:YES encoding:NSUTF8StringEncoding error:NULL];
                lastStatus = guard.status;
            }
        }];
        [[NSRunLoop mainRunLoop] addTimer:watchdog forMode:NSRunLoopCommonModes];
        [NSApp run];
    }
    return 0;
}
#endif
