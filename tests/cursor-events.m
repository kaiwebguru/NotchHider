// Exercise the real event callback with unposted events. Replace only the OS
// cursor calls so this test never moves the user's pointer or needs access.
#import <AppKit/AppKit.h>
#import <ApplicationServices/ApplicationServices.h>
#include <assert.h>

static int warpCalls = 0, trackingCalls = 0;
static BOOL waitingForTracking = NO;
static int suppressionStage = 0, suppressionCalls = 0;
static CGError TestSuppression(CFTimeInterval interval) {
    if (interval == 0) { assert(suppressionStage == 0); suppressionStage = 1; }
    else { assert(interval == 0.25 && suppressionStage == 2); suppressionStage = 3; }
    suppressionCalls++;
    return kCGErrorSuccess;
}
static BOOL tapEnabled = NO, denyTap = NO;
static int tapCreations = 0;
static void TestPortMessage(CFMachPortRef port, void *message, CFIndex size, void *info) {}
static CFMachPortRef TestTapCreate(CGEventTapLocation tap, CGEventTapPlacement place,
    CGEventTapOptions options, CGEventMask mask, CGEventTapCallBack callback, void *info) {
    assert(!(mask & (CGEventMaskBit(kCGEventKeyDown) | CGEventMaskBit(kCGEventKeyUp))));
    tapCreations++;
    if (denyTap) return NULL;
    tapEnabled = YES;
    return CFMachPortCreate(kCFAllocatorDefault, TestPortMessage, NULL, NULL);
}
static void TestTapEnable(CFMachPortRef tap, bool enabled) { tapEnabled = enabled; }
static bool TestTapIsEnabled(CFMachPortRef tap) { return tapEnabled; }
static Boolean TestAccessibilityTrust(void) { return false; }
static CGError TestWarp(CGPoint point) {
    assert(!waitingForTracking); // each warp must immediately restore tracking
    assert(suppressionStage == 1); // hardware input must not be paused by the warp
    suppressionStage = 2;
    waitingForTracking = YES;
    warpCalls++;
    return kCGErrorSuccess;
}
static CGError TestTracking(bool connected) {
    assert(connected && waitingForTracking);
    assert(suppressionStage == 3); // the original default has been restored
    suppressionStage = 0;
    waitingForTracking = NO;
    trackingCalls++;
    return kCGErrorSuccess;
}
#define CGWarpMouseCursorPosition TestWarp
#define CGAssociateMouseAndMouseCursorPosition TestTracking
#define CGSetLocalEventsSuppressionInterval TestSuppression
#define CGEventTapCreate TestTapCreate
#define CGEventTapEnable TestTapEnable
#define CGEventTapIsEnabled TestTapIsEnabled
#define AXIsProcessTrusted TestAccessibilityTrust
#define NH_CURSOR_GUARD_TESTS
#import "../src/CursorGuard.m"
#undef CGWarpMouseCursorPosition
#undef CGAssociateMouseAndMouseCursorPosition

@interface TestCursorGuard : NHCursorGuard
- (void)beginAt:(CGPoint)point;
@end
@implementation TestCursorGuard
- (void)beginAt:(CGPoint)point {
    _notch = CGRectMake(764, 0, 200, 32);
    _gap = 0.5;
    _previous = point;
    _hasPrevious = YES;
}
@end

static CGPoint move(TestCursorGuard *guard, CGEventType type, CGPoint point) {
    CGEventRef event = CGEventCreateMouseEvent(NULL, type, point, kCGMouseButtonLeft);
    CGEventRef result = [guard handleEvent:event type:type];
    assert(result == event && !waitingForTracking);
    CGPoint clipped = CGEventGetLocation(result);
    CFRelease(event);
    return clipped;
}
int main(void) {
    @autoreleasepool {
        TestCursorGuard *guard = [[TestCursorGuard alloc] init];
        CGEventType types[] = {kCGEventMouseMoved,kCGEventLeftMouseDragged,kCGEventRightMouseDragged,kCGEventOtherMouseDragged};
        for (int i=0;i<4;i++) {
            [guard beginAt:CGPointMake(850,80)];
            for(int collision=0;collision<100;collision++) {
                CGPoint point=move(guard,types[i],CGPointMake(850,10));
                assert(point.x==850 && point.y==32.5);
            }
            int before=warpCalls;
            // Reverse immediately, with no elapsed-time condition or cooldown.
            CGPoint point=move(guard,types[i],CGPointMake(850,40));
            assert(point.x==850 && point.y==40 && warpCalls==before);
            // Tangential movement along the bottom edge remains free.
            point=move(guard,types[i],CGPointMake(880,40));
            assert(point.x==880 && point.y==40 && warpCalls==before);
            [guard beginAt:CGPointMake(700,10)];
            move(guard,types[i],CGPointMake(800,10));
            before=warpCalls;
            point=move(guard,types[i],CGPointMake(750,10));
            assert(point.x==750 && point.y==10 && warpCalls==before);
            [guard beginAt:CGPointMake(1000,10)];
            move(guard,types[i],CGPointMake(900,10));
            before=warpCalls;
            point=move(guard,types[i],CGPointMake(980,10));
            assert(point.x==980 && point.y==10 && warpCalls==before);
        }
        assert(warpCalls==trackingCalls && warpCalls>400);
        assert(suppressionCalls == warpCalls * 2 && suppressionStage == 0);
        // Regression: lack of broad Accessibility trust must not reject a
        // mouse-only tap that the OS successfully creates and enables.
        [guard beginAt:CGPointMake(850,80)];
        [guard start];
        assert([guard.status isEqualToString:@"active"] && tapEnabled);
        int creations= tapCreations;
        [guard start];
        assert(tapCreations==creations); // health checks preserve the live tap
        [guard stop];
        assert(!tapEnabled && [guard.status isEqualToString:@"off"]);
        denyTap=YES;
        [guard start];
        assert([guard.status isEqualToString:@"permission-needed"]);
        puts("PASS: repeated boundary contact restores tracking after every warp; moving away from all three edges and sliding releases on the next event, for mouse motion and all drag types");
        puts("PASS: mouse-only tap is active without broad Accessibility trust; actual tap denial stays inactive; health checks preserve the tap");
    }
}
