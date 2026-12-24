/* eslint-disable @typescript-eslint/no-require-imports */
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { transformSync } = require("esbuild");
const source = readFileSync("app/bowling/Game.tsx", "utf8");
// Run the actual gesture handlers in isolation from Rapier and the renderer.
const block = source.slice(source.indexOf("  const trail =", source.indexOf("swipe to roll")), source.indexOf("// keyboard: left / right"));
const code = transformSync(block, {loader:"ts"}).code;
function setup() {
  const shots = [];
  const window = Object.assign(new EventTarget(), {innerWidth:400});
  const document = new EventTarget();
  let dispose;
  const handlers = new Function("ctx", `const {window,document,useEffect,apiRef,THREE}=ctx;
    const canPlay=true, quitAsk=false, pickOpen=false, LANE_W=4,SPEED_MIN=2,SPEED_MAX=10;
    const useRef=current=>({current}), useCallback=f=>f, armSfx=()=>{}, setIdle=()=>{}, setStarted=()=>{}, setHint=()=>{};
    ${code}
    return {onDown,onMove,onUp,cancelSwipe};`)({
      window, document, useEffect: f => { dispose = f(); },
      apiRef: {current: {aimX(){}, throwIt: shot=>shots.push(shot)}},
      THREE: {MathUtils:{clamp:(x,a,b)=>Math.max(a,Math.min(b,x))}},
    });
  function send(name, y, x=200, pointerId=1, fail=false) {
    handlers[name]({clientX:x,clientY:y,pointerId,button:0,currentTarget:{setPointerCapture(){if(fail)throw Error();}}});
  }
  return {send,window,document,shots,dispose};
}
test("small upward movements accumulate after lateral positioning",()=>{
  const {send,shots}=setup();
  send("onDown",300);
  send("onMove",300,250);
  for(let y=290;y>=180;y-=10)send("onMove",y,250);
  send("onUp",180,250);
  assert.equal(shots.length,1);
  assert.ok(shots[0].x>0);
  assert.equal(shots[0].angle,0);
});
test("short drag, capture failure and second finger do not fire or interrupt the owner",()=>{
  const {send,shots}=setup();
  send("onDown",300,200,1,true);
  send("onUp",100);
  send("onDown",300);
  send("onUp",270);
  send("onDown",300);
  send("onDown",300,100,2);
  send("onUp",30,100,2);
  send("cancelSwipe",30,100,2);
  assert.equal(shots.length,0);
  send("onUp",150,210);
  assert.equal(shots.length,1);
  assert.equal(shots[0].spin,0);
});
test("cancellation, lost capture, blur and visibility reset the swipe",()=>{
  assert.match(source,/onPointerCancel=\{cancelSwipe\} onLostPointerCapture=\{cancelSwipe\}/);
  const {window,document,send,shots,dispose}=setup();
  for(const cancel of [()=>send("cancelSwipe",200),()=>window.dispatchEvent(new Event("blur")),()=>document.dispatchEvent(new Event("visibilitychange"))]){
    send("onDown",300);
    send("onMove",200);
    cancel();
    send("onUp",100);
    assert.equal(shots.length,0);
  }
  send("onDown",300);
  send("onUp",150);
  assert.equal(shots.length,1);
  dispose();
});
test("sparse diagonal throw stays straight while a deliberate curve hooks",()=>{
  const {send,shots}=setup();
  send("onDown",300,200);
  send("onMove",100,250);
  send("onUp",100,250);
  assert.ok(shots[0].angle>0);
  assert.equal(shots[0].spin,0);
  send("onDown",300,200);
  send("onMove",200,200);
  send("onUp",100,250);
  assert.ok(shots[1].spin>0);
});
