// Pointer obstacle geometry, in Quartz global display coordinates (points).
// Keep this independent of AppKit/event taps so fast motion and multi-display
// edge cases can be tested without moving the real pointer or needing access.
#ifndef NH_CURSOR_BOUNDARY_H
#define NH_CURSOR_BOUNDARY_H
#include <CoreGraphics/CoreGraphics.h>
#include <math.h>
#include <stdbool.h>

static bool NHInsideNotch(CGPoint p, CGRect r) {
    return p.x >= CGRectGetMinX(r) && p.x <= CGRectGetMaxX(r) &&
           p.y >= CGRectGetMinY(r) && p.y <= CGRectGetMaxY(r);
}

static CGPoint NHOutsideNotch(CGPoint p, CGRect r, CGFloat gap) {
    CGFloat left = p.x - CGRectGetMinX(r), right = CGRectGetMaxX(r) - p.x;
    CGFloat bottom = CGRectGetMaxY(r) - p.y;
    // On launch/wake, recover to a visible side or below, never above the display.
    if (bottom <= left && bottom <= right) p.y = CGRectGetMaxY(r) + gap;
    else if (left <= right) p.x = CGRectGetMinX(r) - gap;
    else p.x = CGRectGetMaxX(r) + gap;
    return p;
}

static CGPoint NHConstrainPointer(CGPoint previous, CGPoint desired, CGRect notch, CGFloat gap) {
    if (CGRectIsEmpty(notch)) return desired;
    if (NHInsideNotch(previous, notch)) {
        return NHInsideNotch(desired, notch) ? NHOutsideNotch(desired, notch, gap) : desired;
    }
    CGFloat dx = desired.x - previous.x, dy = desired.y - previous.y;
    CGFloat xEntry = -INFINITY, xExit = INFINITY, yEntry = -INFINITY, yExit = INFINITY;
    if (dx == 0) {
        if (previous.x < CGRectGetMinX(notch) || previous.x > CGRectGetMaxX(notch)) return desired;
    } else {
        CGFloat a = (CGRectGetMinX(notch) - previous.x) / dx;
        CGFloat b = (CGRectGetMaxX(notch) - previous.x) / dx;
        xEntry = fmin(a, b); xExit = fmax(a, b);
    }
    if (dy == 0) {
        if (previous.y < CGRectGetMinY(notch) || previous.y > CGRectGetMaxY(notch)) return desired;
    } else {
        CGFloat a = (CGRectGetMinY(notch) - previous.y) / dy;
        CGFloat b = (CGRectGetMaxY(notch) - previous.y) / dy;
        yEntry = fmin(a, b); yExit = fmax(a, b);
    }
    CGFloat entry = fmax(xEntry, yEntry), exit = fmin(xExit, yExit);
    if (entry < 0 || entry > 1 || entry > exit) return desired;
    // Stop on the edge first crossed, but preserve motion along that edge.
    // Swept collision also prevents a fast event jumping all the way across.
    CGPoint result = desired;
    if (xEntry > yEntry) result.x = dx > 0 ? CGRectGetMinX(notch) - gap : CGRectGetMaxX(notch) + gap;
    else result.y = dy > 0 ? CGRectGetMinY(notch) - gap : CGRectGetMaxY(notch) + gap;
    if (NHInsideNotch(result, notch)) return NHOutsideNotch(result, notch, gap);
    return result;
}
#endif
