/* eslint-disable @typescript-eslint/no-require-imports */
// From frontend, run with esbuild, Playwright and Chromium available.
const assert = require("node:assert/strict");
const { test } = require("node:test");
const { chromium } = require("playwright");
const esbuild = require("esbuild");

test("daily rewards focus, streak updates and capped payouts", async t => {
  const { outputFiles } = await esbuild.build({
    stdin: { resolveDir: process.cwd(), loader: "jsx", contents: `
      import { createRoot } from "react-dom/client";
      import Modal from "./components/DailyRewardsModal";
      const root = createRoot(document.querySelector("main"));
      window.show = (open = true) => root.render(
        <Modal open={open} connected hasPass onClose={() => show(false)} />
      );
      document.querySelector("#trigger").onclick = () => show();
    ` },
    bundle: true, write: false, jsx: "automatic",
    define: { "process.env.NEXT_PUBLIC_BACKEND_URL": '"https://test.local"' },
    plugins: [{ name: "fixtures", setup(build) {
      build.onResolve({ filter: /^(@\/|wagmi|next\/)/ }, args => ({ path: args.path, namespace: "fixture" }));
      build.onLoad({ filter: /.*/, namespace: "fixture" }, ({path}) => ({
        resolveDir: process.cwd(), loader: "jsx", contents: path === "next/link" ? 'export default "a"' : `
          export default ({refreshKey, onDaily, hasPass}) => <button disabled={!hasPass} id="daily" onClick={onDaily}>Daily {refreshKey}</button>;
          export const useAccount = () => ({address: "wallet"}), useRouter = () => ({}),
            useIsMiniPay = () => window.mini, useAuth = () => ({getAccessToken: async () => "token"}),
            useSignMessage = () => ({signMessageAsync: async () => "sig"}),
            useSelfVerification = () => ({isVerified: true, isVerificationResolved: true,
              entitlement: 10n ** 18n, claimG$: async () => ({ok: true})}),
            playClick = () => {}, claimMission = () => {}, claimMissionMiniPay = () => {},
            recordDailyClaim = async auth => {
              window.proof = auth;
              return window.payout === "failed" ? {ok: false} :
                {ok: true, unlockedMilestone: {day: 3, rewardG: 50, status: window.payout}};
            },
            recordDailyClaimMiniPay = recordDailyClaim;
        `
      }));
    }}],
  });

  const browser = await chromium.launch({ executablePath: process.env.CHROME });
  t.after(() => browser.close());
  for (const payout of ["capped", "pending", "failed"]) {
    const page = await browser.newPage({ viewport: { width: 375, height: 540 } });
    page.setDefaultTimeout(3000);
    await page.route("**/*", route => route.fulfill(route.request().resourceType() === "document"
      ? { contentType: "text/html", body: '<button id="trigger">Open</button><main></main><button>Outside</button>' }
      : { json: { claimMilestones: [{day: 3, rewardG: 50, unlocked: true, status: payout}] } }));
    await page.goto("https://test.local");
    await page.evaluate(p => { window.payout = p; window.mini = p === "pending"; }, payout);
    await page.addScriptTag({ content: outputFiles[0].text });
    const focused = selector => page.locator(selector + ":focus").waitFor();
    await page.click("#trigger");
    await focused(".drm-close");
    await page.keyboard.press("Shift+Tab");
    await focused("#daily");
    await page.evaluate(() => show());
    await page.keyboard.press("Tab");
    await focused(".drm-close");
    await page.click("#daily");
    await focused(".drm-action-btn.claim");
    assert.equal(await page.locator(".drm-body").evaluate(el => el.scrollTop), 0);
    await page.keyboard.press("Enter");
    const status = await page.getByRole("status").innerText();
    assert.equal(await page.evaluate(() => window.proof), payout === "pending" ? "sig" : "token");
    assert.equal(await page.innerText("#daily"), payout === "failed" ? "Daily 0" : "Daily 1");
    assert.equal(await page.locator(".drm-action-btn.claim").count(), 0);
    if (payout === "capped") {
      assert.match(status, /couldn’t fund/);
      assert.doesNotMatch(status, /queued/);
      await page.getByText("Unfunded").waitFor();
    } else assert.match(status, payout === "pending" ? /queued/ : /couldn’t confirm/);
    await page.keyboard.press("Escape");
    await focused("#trigger");
    await page.close();
  }
});
