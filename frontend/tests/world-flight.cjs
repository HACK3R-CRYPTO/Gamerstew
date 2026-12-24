/* eslint-disable @typescript-eslint/no-require-imports */
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { buildSync } = require("esbuild");
const factories = buildSync({
  entryPoints: ["app/world/Flight.tsx"], platform: "node", format: "cjs",
  external: ["react", "react/jsx-runtime", "@react-three/fiber"],
  bundle: true, write: false, jsx: "automatic",
});
const { aircraft, flock } = new Function("module", "require",
  factories.outputFiles[0].text + ";return module.exports;")({}, require);

test("sky traffic fits the mobile geometry budget without material groups", () => {
  const plane = aircraft(), birds = flock().mesh;
  assert.ok((plane.index.count + birds.index.count) / 3 < 1500);
  for (const mesh of [plane, birds]) {
    assert.equal(mesh.groups.length, 0);
    assert.equal(mesh.attributes.color.count, mesh.attributes.position.count);
    assert.ok(mesh.attributes.position.array.every(Number.isFinite));
    assert.ok(mesh.index.array.every(i => i < mesh.attributes.position.count));
    mesh.dispose();
  }
});

test("flock deforms inside its culling sphere, reuses buffers and freezes on pause", () => {
  const { mesh, animate } = flock();
  const { center, radius } = mesh.boundingSphere;
  const points = mesh.attributes.position.array;
  animate(0);
  const first = points.slice();
  for (let frame = 1; frame <= 600; frame++) {
    animate(frame / 30);
    for (let i = 0; i < points.length; i += 3) {
      const distance = Math.hypot(points[i]-center.x, points[i+1]-center.y, points[i+2]-center.z);
      assert.ok(distance <= radius);
    }
  }
  assert.equal(mesh.attributes.position.array, points);
  assert.notDeepEqual(first, points);
  const last = points.slice();
  animate(20);
  assert.deepEqual(points, last);
  mesh.dispose();
});
