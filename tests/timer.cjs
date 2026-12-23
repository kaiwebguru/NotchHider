process.env.TZ = 'Asia/Hong_Kong';
const fs = require('fs'), vm = require('vm'), assert = require('assert');
let methods, stored, now = new Date('2026-12-23T10:00:00+08:00').getTime();
const $ = Object.assign(()=>null, {
  NSUserDefaults:{standardUserDefaults:{setObjectForKey(v,k){stored=v;},stringForKey(){return stored;}}},
  NSApplication:{sharedApplication:{currentEvent:{clickCount:1}}},
  NSEvent:{doubleClickInterval:0.5}, NSTimer:{scheduledTimerWithTimeIntervalTargetSelectorUserInfoRepeats(){return {get invalidate(){}};}}
});
const context = {ObjC:{import(){},registerSubclass(s){methods=s.methods;},unwrap:v=>v}, $, Date:class extends Date {static now(){return now;}}};
vm.createContext(context); vm.runInContext(fs.readFileSync(require('path').join(__dirname, '../src/app.js'),'utf8'),context);
vm.runInContext('refreshTimer=function(){};layoutExtras=function(){};showTimerLogs=function(){};',context);
const call=n=>methods[n+':'].implementation(null);
const click=(count,t)=>{now=t; $.NSApplication.sharedApplication.currentEvent.clickCount=count;call('timerClicked');};
const base=now;
click(1,base); assert.equal(context.timerRunning,false);call('timerSingleClick');assert.equal(context.timerRunning,true);
click(1,base+37000);click(2,base+37100);
assert.equal(context.timerLogs.length,1);assert.equal(context.timerLogs[0].durationMs,37000);assert.equal(context.timerLogs[0].endedAt,base+37000);assert.equal(context.timerRunning,false);assert.equal(context.timerElapsed,0);
assert.equal(context.fmtTimestamp(base+37000),'2026-12-23 10:00:37am');
click(1,base+60000);call('timerSingleClick');click(1,base+70000);call('timerSingleClick');
assert.equal(context.timerElapsed,10000);click(1,base+120000);call('timerSingleClick');
click(1,base+147000);click(2,base+147100);
assert.equal(context.timerLogs[0].durationMs,37000);assert.equal(context.timerLogs[0].startedAt,base+60000);assert.equal(context.timerLogs[0].endedAt,base+147000);
click(1,base+200000);call('timerSingleClick');click(1,base+205000);call('timerSingleClick');
click(1,base+300000);click(2,base+300100);assert.equal(context.timerLogs[0].endedAt,base+205000);assert.equal(context.timerLogs[0].durationMs,5000);
const count=context.timerLogs.length;click(1,base+400000);click(2,base+400100);assert.equal(context.timerLogs.length,count);
context.timerLogs=[];context.loadTimerLogs();assert.equal(context.timerLogs.length,count);
click(1,base+500000);call('timerReset');assert.equal(context.pendingTimerClick,null);assert.equal(context.timerElapsed,0);assert.equal(context.timerLogs.length,count);
stored='invalid json';context.loadTimerLogs();assert.equal(context.timerLogs.length,0);
console.log('PASS: 37-second example, double-click isolation, pause/resume, paused save, empty save, persistence, reset, malformed data.');
context.toggleTimerAt(base+600000);
const originalSetter=context.prefs.setObjectForKey;
context.prefs.setObjectForKey=()=>{throw Error('simulated write failure');};
assert.throws(()=>context.saveTimerSession(base+637000),/simulated write failure/);
assert.equal(context.timerRunning,true);assert.equal(context.timerSessionStart,base+600000);
context.prefs.setObjectForKey=originalSetter;
assert.equal(context.fmtTime(3661000),'1:01:01');
assert.equal(context.fmtTimestamp(new Date('2026-12-24T00:00:00+08:00').getTime()),'2026-12-24 12:00:00am');
console.log('PASS: write failure preserves session, hour rollover, midnight formatting.');
