/* eslint-disable @typescript-eslint/no-require-imports */
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { transformSync } = require("esbuild");
const { code } = transformSync(readFileSync("lib/stackDraw.ts","utf8"), {loader:"ts",format:"cjs"});
const { rail, place, advance, REACH, stackSpeed } = new Function("module", code + ";return module.exports")({});
test("successive cuts narrow independent edges and perfect drops keep both", () => {
  const base = {x:75,z:75,w:240,d:240,hue:190};
  const first = place(base, 1, 110, 205);
  assert.deepEqual(rail(first, 2), {x:75,w:240});
  const second = place(first, 2, 75, 200);
  assert.deepEqual(rail(second, 3), {x:110,w:205});
  const perfect = place(second, 3, 110, 205);
  assert.deepEqual(rail(perfect, 4), {x:75,w:200});
  assert.equal(base.w,240);
});
test("a shifted target remains reachable with the same bounce timing at 30, 60 and 120 Hz", () => {
  const target = 219;
  function run(hz) {
    const m = {x:target-REACH,dir:1,speed:9.23};
    let closest = Infinity;
    for (let i=0;i<hz*10;i++) {
      advance(m,target,60/hz);
      closest = Math.min(closest,Math.abs(m.x-target));
      assert.ok(Math.abs(m.x-target)<=REACH+.0001);
    }
    assert.ok(closest < 7);
    return m;
  }
  const at60 = run(60);
  for(const hz of [30,120]) {
    const m=run(hz);
    assert.equal(m.dir,at60.dir);
    assert.ok(Math.abs(m.x-at60.x)<1e-8);
  }
});

test("five forgiving floors, progressive acceleration and fast Turbo", () => {
  for (let level = 1; level <= 100; level++) {
    const speed = stackSpeed(level, false);
    if (level <= 5) assert.equal(speed, 2.5);
    else assert.equal(speed > stackSpeed(level - 1, false), level <= 61);
    assert.ok(speed <= 11);
    assert.ok(stackSpeed(level, true) > speed);
  }
  assert.equal(stackSpeed(1, true), 5.4 * 1.6);
  for (const hz of [30, 60, 120]) {
    const m = {x:-REACH, dir:1, speed:stackSpeed(1, false)};
    let frames = 0;
    while (m.x < 0 && frames < hz) {
      advance(m, 0, 60 / hz);
      frames++;
    }
    assert.ok(frames / hz >= .82 && frames / hz <= .87);
  }
});
