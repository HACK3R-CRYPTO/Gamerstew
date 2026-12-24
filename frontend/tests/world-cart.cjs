/* eslint-disable @typescript-eslint/no-require-imports */
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { buildSync } = require("esbuild");
const { cartAt, cartYaw, touchesCart, POWER_POINTS } = new Function("module", buildSync({
  stdin: { resolveDir: process.cwd(), contents: `
    export * from "./app/world/cartCrossing";
    export { POWER_POINTS } from "./app/world/restore";
  ` },
  bundle: true, format: "cjs", write: false,
}).outputFiles[0].text + ";return module.exports;")({});

test("each crossing warns for 1.8 s, traverses at 2.6 m/s, rests and reverses", () => {
  for (const i of [0, 1]) {
    const start = i * 6;
    const dir = i ? -1 : 1;
    const at = t => cartAt(start + t, i);
    assert.deepEqual(at(0), { x: dir * -17.8, z: dir * -6.1, dir, warning: true, moving: false });
    assert.deepEqual(at(1.799), at(0));
    assert.ok(at(1.8).moving);
    assert.ok(Math.abs(at(3).z - at(2).z - dir * 2.6) < 1e-9);
    assert.ok(at(6.49).moving);
    assert.deepEqual(at(6.50), { ...at(0), z: dir * 6.1, warning: false });
    assert.deepEqual(at(11.99), at(6.50));
    assert.deepEqual(at(12), { ...at(0), z: dir * 6.1, dir: -dir });
    assert.deepEqual(at(24), at(0));
  }
});

test("a paused clock holds both cart and porter, with directional collision bounds", () => {
  for (const i of [0, 1]) {
    const t = 4 + i * 6;
    const cart = cartAt(t, i);
    const { x, z, dir } = cart;
    for (let frame = 0; frame < 120; frame++) assert.deepEqual(cartAt(t, i), cart);
    assert.ok(touchesCart(cart, x + .62, z + dir * .74));
    assert.ok(!touchesCart(cart, x + .63, z));
    assert.ok(!touchesCart(cart, x, z + dir * .76));
    assert.ok(touchesCart(cart, x, z - dir * 1.35));
    assert.ok(!touchesCart(cart, x, z - dir * 1.8));
  }
});

test("branches alternate with safe crossing windows and clear every breaker approach", () => {
  assert.ok(!cartAt(0, 1).moving && !cartAt(0, 1).warning);
  for (let f = 0; f < 48 * 60; f++) {
    const carts = [cartAt(f / 60, 0), cartAt(f / 60, 1)];
    assert.ok(!carts.every(c => c.moving));
    for (const c of carts) {
      assert.ok(Math.abs(c.z - 1.35 * c.dir) + .35 < 8.1);
      assert.equal(touchesCart(c, c.x, c.z), c.moving);
      for (const [x, z] of POWER_POINTS) {
        assert.ok(!touchesCart(c, x, z));
        assert.ok(Math.abs(c.x - x) > 3);
      }
    }
  }
});

test("the porter turns around smoothly only after stopping",()=>{
  for (const i of [0,1]) {
    const yaw=t=>cartYaw(t+i*6,i,cartAt(t+i*6,i).dir);
    assert.equal(yaw(6.4),yaw(0));
    assert.ok(yaw(7.2)>yaw(6.4) && yaw(7.2)<yaw(8));
    assert.ok(Math.abs(Math.cos(yaw(8))-Math.cos(yaw(12)))<1e-6);
  }
});
