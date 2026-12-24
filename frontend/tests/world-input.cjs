// Run from frontend with Playwright, Chromium and esbuild available.
/* eslint-disable @typescript-eslint/no-require-imports */
const assert = require("node:assert/strict");
const test = require("node:test");
const { chromium } = require("playwright");
const esbuild = require("esbuild");

test("UP NEPA touch ownership, gesture cancellation and breaker taps", async () => {
  const bundle = await esbuild.build({
    stdin: { resolveDir: process.cwd(), loader: "jsx", contents: `
      import { createRoot } from "react-dom/client";
      import Joystick from "./app/world/Joystick";
      import LookPad from "./app/world/LookPad";
      import { worldControls, listenForBreakerTaps } from "./app/world/controls";
      import { useAppStore } from "./app/world/appStore";
      import { useRestoreStore } from "./app/world/restore";
      window.wc = worldControls;
      useAppStore.setState({ mode: "charge" });
      window.startRestore = () => {
        useAppStore.setState({ mode: "restore" });
        useRestoreStore.setState({ nearIdx: 0 });
        window.removeTaps = listenForBreakerTaps();
      };
      createRoot(document.querySelector("main")).render(<><Joystick/><LookPad/></>);
    ` },
    bundle: true, write: false, jsx: "automatic",
  });
  const browser = await chromium.launch({ executablePath: process.env.CHROME });
  try {
    const page = await browser.newPage({ hasTouch: true, viewport: { width: 390, height: 780 } });
    const errors = [];
    page.on("pageerror", e => errors.push(e.message));
    await page.setContent('<canvas width="390" height="780"></canvas><main></main>');
    await page.addScriptTag({ content: bundle.outputFiles[0].text });
    await page.waitForSelector('[aria-label="Look around"]');
    const client = await page.context().newCDPSession(page);
    const touch = (type, ...points) => client.send("Input.dispatchTouchEvent", {
      type, touchPoints: points.map(([id, x, y]) => ({ id, x, y })),
    });
    const state = () => page.evaluate(() => ({
      ...wc.input, looking: wc.orbiting, yaw: wc.camTargetYaw,
      tap: wc.actionTap, recenter: wc.camRecenter,
    }));

    // Touching the edge must start still even though the stick is drawn inset.
    await touch("touchStart", [1, 8, 680]);
    assert.equal((await state()).x, 0);
    await touch("touchStart", [1, 8, 680], [2, 312, 500]);
    await touch("touchMove", [1, 8, 600], [2, 250, 500]);
    assert.equal((await state()).z, -1);
    assert.ok((await state()).yaw > 0);
    await page.evaluate(() => {
      for (const pad of document.querySelectorAll("main > div")) {
        pad.dispatchEvent(new PointerEvent("lostpointercapture", { pointerId: 777, bubbles: true }));
      }
    });
    assert.equal((await state()).z, -1);
    assert.equal((await state()).looking, true);
    await touch("touchCancel");
    assert.equal((await state()).z, 0);
    assert.equal((await state()).looking, false);

    await page.touchscreen.tap(100, 550);
    await page.touchscreen.tap(300, 550);
    assert.equal((await state()).tap, false, "no accidental Charge drop");
    assert.equal((await state()).recenter, false);
    await page.touchscreen.tap(300, 550);
    assert.equal((await state()).recenter, true);
    assert.equal((await state()).tap, false);

    await page.evaluate(() => { wc.camRecenter = false; startRestore(); });
    for (const x of [90, 300, 300]) {
      await page.touchscreen.tap(x, 560);
      assert.equal((await state()).tap, true);
      assert.equal((await state()).recenter, false, "rapid breaker taps must stay actions");
      await page.evaluate(() => { wc.actionTap = false; });
    }
    for (const x of [90, 300]) {
      await touch("touchStart", [1, x, 520]);
      await touch("touchMove", [1, x + 9, 520]);
      await touch("touchEnd");
      assert.equal((await state()).tap, false, "small drags must not flip a breaker");
    }
    await touch("touchStart", [1, 100, 600], [2, 320, 520]);
    await touch("touchMove", [1, 100, 510], [2, 250, 520]);
    await page.evaluate(() => window.dispatchEvent(new Event("blur")));
    assert.equal((await state()).z, 0);
    assert.equal((await state()).looking, false);
    await touch("touchEnd");

    await page.evaluate(() => {
      window.fire = (type, pointerId, clientX = 40) => document.querySelector("canvas").dispatchEvent(
        new PointerEvent(type, { pointerId, clientX, bubbles: true }));
      fire("pointerdown", 1);
      fire("pointerup", 2);
      fire("pointermove", 1, 80);
      fire("pointerup", 1);
      fire("pointerdown", 3);
      fire("pointercancel", 3);
      fire("pointerup", 3);
    });
    assert.equal((await state()).tap, false, "unrelated release, cancelled tap or return drag");
    await page.evaluate(() => { fire("pointerdown", 1); fire("pointerup", 1); });
    assert.equal((await state()).tap, true);
    await page.evaluate(() => {
      wc.actionTap = false;
      removeTaps();
      fire("pointerdown", 1); fire("pointerup", 1);
    });
    assert.equal((await state()).tap, false, "Restore handler removed when leaving play");
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
  }
});
