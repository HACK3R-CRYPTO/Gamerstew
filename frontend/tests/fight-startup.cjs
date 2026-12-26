/* eslint-disable @typescript-eslint/no-require-imports */
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { chromium } = require("playwright");

// Opt in with guest sessions on a running local frontend.
const origin = process.env.FIGHT_TEST_ORIGIN;
for (const timeout of [false, true]) {
  test(timeout ? "late model cannot replace the fallback mid-round" : "slow fighter keeps round one locked until 3D is ready",
    { skip: !origin }, async t => {
      const browser = await chromium.launch({
        executablePath: process.env.CHROME,
        args: ["--enable-unsafe-swiftshader"],
      });
      t.after(() => browser.close());
      const page = await browser.newPage({ viewport: { width: 375, height: 730 }, hasTouch: true });
      page.setDefaultTimeout(20000);
      let release;
      const gate = new Promise(resolve => { release = resolve; });
      await page.route("**/models/markov.glb", async route => {
        await gate;
        await route.continue();
      });
      await page.goto(new URL("/games/challenge-ai", origin).href, { waitUntil: "domcontentloaded" });
      await page.getByText("Fight", { exact: true }).first().tap();
      await page.getByText("Getting the ring ready…").waitFor();
      const rock = page.getByRole("button", { name: "ROCK", exact: true });
      assert.equal(await rock.isVisible(), false);
      await page.keyboard.press("1");
      const response = page.waitForResponse("**/models/markov.glb");
      if (timeout) await page.getByText(/PICK YOUR THROW/).waitFor();
      release();
      assert.ok((await response).ok());
      if (timeout) {
        assert.equal(await page.locator("canvas").count(), 0);
      } else {
        await page.getByText("PICK YOUR MOVE", { exact: true }).waitFor();
        assert.ok(await page.locator("canvas").first().isVisible());
      }
      await page.getByText("ROUND 1", { exact: true }).first().waitFor();
      await rock.tap();
      await page.getByText("ROUND 2", { exact: true }).first().waitFor();
      if (timeout) assert.equal(await page.locator("canvas").count(), 0);
    });
}
