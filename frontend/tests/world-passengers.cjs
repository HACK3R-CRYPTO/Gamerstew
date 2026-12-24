/* eslint-disable @typescript-eslint/no-require-imports */
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { buildSync } = require("esbuild");
const source = buildSync({
  entryPoints: ["app/world/Occupant.tsx"],
  bundle: true,
  platform: "node",
  format: "cjs",
  packages: "external",
  write: false,
}).outputFiles[0].text;

const { GLTFLoader } = require("three/examples/jsm/loaders/GLTFLoader.js");
async function models() {
  const three = await import("three");
  const occupants = new Function("require", "module", source + ";return module.exports;")(
    (name) => (name === "three" ? three : require(name)),
    {},
  );
  return { ...occupants, ...three };
}

test("passengers fit actual Blender seat slots and reach the handlebars", async () => {
  const { replaceOccupants, Box3, Vector3 } = await models();
  for (const [kind, asset, count, grip] of [
    ["okada", "okada-bike", 2, [0.3, 1.06, 0.5]],
    ["keke", "keke", 3, [0.3, 1.1, 0.62]],
    ["danfo", "danfo", 16, [0.66, 1.22, 1.82]],
  ]) {
    const { scene } = await new GLTFLoader().parseAsync(
      Uint8Array.from(readFileSync("public/world/models/" + asset + ".glb")).buffer,
      "",
    );
    const original = scene.children.map((c) => c.name).sort();
    replaceOccupants(scene, kind, 3);
    assert.deepEqual(scene.children.map((c) => c.name).sort(), original);
    const people = scene.children.filter((c) => c.material?.name === "passenger");
    assert.equal(people.length, count);
    for (const person of people) {
      const geometry = person.geometry;
      const pos = geometry.getAttribute("position");
      assert.equal(geometry.getAttribute("color").count, pos.count);
      assert.ok(geometry.index.count / 3 < 1400);
      assert.ok(new Box3().setFromObject(person).max.y < 2.12);
    }
    const driver = scene.getObjectByName("driver");
    const pos = driver.geometry.getAttribute("position");
    const target = new Vector3(...grip);
    assert.ok(
      Array.from({ length: pos.count }, (_, i) =>
        new Vector3().fromBufferAttribute(pos, i).add(driver.position),
      ).some((v) => v.distanceTo(target) < 0.051),
    );
  }
});

test("taxi heads clear the roof and identical seats reuse geometry", async () => {
  const { taxiOccupants, Box3 } = await models();
  for (let seed = 0; seed < 8; seed++) {
    const taxi = taxiOccupants(seed);
    const bounds = new Box3().setFromObject(taxi);
    assert.ok(bounds.max.y < 1.41 && bounds.min.y > 0);
    assert.equal(taxi.children[0].geometry, taxiOccupants(seed).children[0].geometry);
  }
});

test("taxi driver wraps both hands around the rim with both occupants on their cushions", async () => {
  const { taxiOccupants, Vector3 } = await models();
  for (let seed = 0; seed < 8; seed++) {
    const taxi = taxiOccupants(seed);
    taxi.updateMatrixWorld(true);
    for (const person of taxi.children) {
      const hip = person.getWorldPosition(new Vector3());
      assert.ok(Math.abs(hip.y - 0.58) < 0.001 && Math.abs(Math.abs(hip.x) - 0.36) < 0.001);
      assert.ok(person.geometry.index.count / 3 < 1750);
    }
    const driver = taxi.getObjectByName("driver");
    const pos = driver.geometry.getAttribute("position");
    for (const side of [-1, 1]) {
      const rim = new Vector3(0.36 + side * 0.161, 0.975, 0.42);
      const palm = [];
      for (let i = 0; i < pos.count; i++) {
        const p = new Vector3().fromBufferAttribute(pos, i).applyMatrix4(driver.matrixWorld);
        if (p.distanceTo(rim) < 0.06) palm.push(p);
      }
      assert.ok(palm.some((p) => p.z > rim.z + 0.035) && palm.some((p) => p.z < rim.z - 0.025));
      assert.ok(palm.some((p) => p.y > rim.y + 0.025) && palm.some((p) => p.y < rim.y - 0.025));
    }
  }
});
