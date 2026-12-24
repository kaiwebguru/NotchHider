#include "../src/CursorBoundary.h"
#include <assert.h>
#include <stdio.h>

static void expectPoint(CGPoint from, CGPoint to, CGRect r, CGPoint want) {
    CGPoint result = NHConstrainPointer(from, to, r, 0.5);
    assert(fabs(result.x-want.x)<0.00001 && fabs(result.y-want.y)<0.00001);
    assert(!NHInsideNotch(result, r));
}
int main(void) {
    CGRect r = CGRectMake(764, 0, 200, 32);
    expectPoint(CGPointMake(850,80), CGPointMake(850,10), r, CGPointMake(850,32.5));
    expectPoint(CGPointMake(700,10), CGPointMake(800,10), r, CGPointMake(763.5,10));
    expectPoint(CGPointMake(1000,10), CGPointMake(900,10), r, CGPointMake(964.5,10));
    // A single fast event cannot jump from one side through to the other.
    expectPoint(CGPointMake(700,10), CGPointMake(1100,10), r, CGPointMake(763.5,10));
    expectPoint(CGPointMake(1100,10), CGPointMake(700,10), r, CGPointMake(964.5,10));
    // Slide around the bottom, then move normally on the other side.
    expectPoint(CGPointMake(763.5,10), CGPointMake(800,50), r, CGPointMake(763.5,50));
    expectPoint(CGPointMake(763.5,50), CGPointMake(1000,50), r, CGPointMake(1000,50));
    expectPoint(CGPointMake(850,32.5), CGPointMake(880,5), r, CGPointMake(880,32.5));
    // Nothing is blocked on the visible menu bar or adjacent widgets.
    expectPoint(CGPointMake(600,10), CGPointMake(750,10), r, CGPointMake(750,10));
    expectPoint(CGPointMake(980,10), CGPointMake(1050,10), r, CGPointMake(1050,10));
    expectPoint(CGPointMake(850,80), CGPointMake(850,40), r, CGPointMake(850,40));
    // Recover an already hidden cursor to a visible side/bottom at startup.
    expectPoint(CGPointMake(850,20), CGPointMake(850,20), r, CGPointMake(850,32.5));
    // Screen left of primary, below primary, above primary; no hard-coded origin.
    CGRect shifted = CGRectOffset(r,-1728,400);
    expectPoint(CGPointMake(-878,480),CGPointMake(-878,410),shifted,CGPointMake(-878,432.5));
    shifted = CGRectOffset(r,0,-1117);
    expectPoint(CGPointMake(850,-1037),CGPointMake(850,-1107),shifted,CGPointMake(850,-1084.5));
    expectPoint(CGPointMake(850,-10),CGPointMake(850,10),r,CGPointMake(850,-0.5));
    CGPoint free = NHConstrainPointer(CGPointMake(0,0),CGPointMake(850,10),CGRectZero,0.5);
    assert(free.x==850 && free.y==10);
    // Sample many approach angles and speeds: no output ends inside the cutout.
    for (int x=650;x<=1050;x+=13) for(int y=-50;y<=100;y+=11)
      for(int tx=650;tx<=1050;tx+=17) for(int ty=-50;ty<=100;ty+=19) {
        CGPoint p=NHConstrainPointer(CGPointMake(x,y),CGPointMake(tx,ty),r,0.5);
        assert(!NHInsideNotch(p,r));
      }
    puts("PASS: notch edges, fast crossing, sliding, drags' shared geometry, visible widgets, recovery, multi-display offsets, no-notch, and approach-angle sweep");
}
