// Run from frontend with esbuild, playwright and Chromium available.
/* eslint-disable @typescript-eslint/no-require-imports */
const assert = require("node:assert/strict");

const { chromium } = require("playwright");
const esbuild = require("esbuild");

async function run() {
  const build = await esbuild.build({
    stdin: { resolveDir: process.cwd(), loader: "jsx", contents: `
      import {createRoot} from "react-dom/client";
      import Road from "./components/LevelRewardsRoad";
      const root = createRoot(document.querySelector("main"));
      window.show = (props={}) => root.render(<Road {...props} />);
      window.wallet="A";
      window.claims=0;
      show();
    ` },
    bundle: true, write: false, outdir: "out", jsx: "automatic", external: ["/rewards/*"],
    define: { "process.env.NEXT_PUBLIC_BACKEND_URL": '"https://test.local"' },
    plugins: [{name:"fixtures",setup(build) {
      build.onResolve({filter:/^(@\/|wagmi|next\/navigation)/}, () => ({path:"hooks",namespace:"fixture"}));
      build.onLoad({filter:/.*/,namespace:"fixture"}, () => ({contents:`
        export const useAccount=()=>({address:window.wallet}), useRouter=()=>({push:p=>window.nav=p}),
          useSignMessage=()=>({signMessageAsync:async()=>"sig"}),useAuth=()=>({getAccessToken:async()=>"token"}),
          useIsMiniPay=()=>window.mini, useSelfVerification=()=>({isVerified:!window.unverified,isVerificationResolved:!window.checking}),
          playClick=()=>{}, claimLevelReward=async()=>{window.claims++;return {ok:true}},
          claimLevelRewardMiniPay=async()=>{window.signed=true;return claimLevelReward()};
      `}));
    }}],
  });
  const browser = await chromium.launch({executablePath:process.env.CHROME});
  try {
    const page = await browser.newPage({reducedMotion:"reduce"});
    const errors=[];
    page.on("pageerror", e=>errors.push(e.message));
    const tiers=[5,10,20,35,50].map((level,i)=>({
      level, rewardG:[250,500,1000,1250,2000][i], status:"claimable", gamesAway:0,levelsAway:0,streakDaysAway:0,
    }));
    let fail=false, pool=5000;
    await page.route("**/*", route=>{
      const path=decodeURIComponent(new URL(route.request().url()).pathname);
      if(path==="/") return route.fulfill({contentType:"text/html",body:`<style>
        @font-face{font-family:"Melon Pop";src:url('/fonts/Melon Pop/Melon Pop.ttf')}
        *{box-sizing:border-box}body{background:#f6f3ff;margin:20px}
      </style><main></main>`});
      if(path.startsWith("/api/")) return route.fulfill(fail?{status:503}:{json:{
        treasuryAvailableG:pool,road:{playerLevel:12,bestClaimStreak:2,tiers}
      }});
      return route.fulfill({path:"public"+path});
    });
    await page.goto("https://test.local");
    for(const f of build.outputFiles) {
      if(f.path.endsWith(".css")) await page.addStyleTag({content:f.text});
      else await page.addScriptTag({content:f.text});
    }
    page.setDefaultTimeout(3000);
    const button = name=>page.getByRole("button",{name,exact:typeof name==="string"});
    const steps = page.getByRole("group").locator("button");
    await steps.first().waitFor();
    for(const width of [284,320,375,464,739,740,1116]) {
      await page.evaluate(w=>{document.querySelector("main").style.width=w+"px";show({compact:w<=464,hasPass:true})},width);
      await steps.last().click();
      await page.evaluate(()=>document.fonts.ready);
      assert.equal(await steps.last().getAttribute("aria-pressed"),"true");
      assert(await steps.evaluateAll(nodes=>nodes.length===5 && nodes.every(n=>n.offsetWidth>=44 && n.offsetHeight>=44)));
      assert(await page.locator("section").evaluate(el=>el.scrollWidth===el.clientWidth));
      if(process.env.PREVIEW) await page.locator("main").screenshot({path:process.env.PREVIEW+width+".png"});
    }
    await steps.first().focus();
    await page.keyboard.press("Enter");
    fail=true;
    await button("Claim reward").click();
    await page.getByText("Payment pending · No transfer confirmed").waitFor();
    await page.getByRole("alert").waitFor();
    assert.equal(await button("Claim reward").count(),0);
    assert.equal(await steps.first().getAttribute("data-state"),"pending");
    assert(!(await steps.first().innerText()).includes("✓"));
    assert.equal(await page.evaluate(()=>claims),1);
    const change = wallet=>page.evaluate(w=>{window.wallet=w;show()},wallet);
    await change("B");
    await page.getByText("Rewards unavailable.",{exact:false}).waitFor();
    fail=false;pool=10;
    await button("Refresh").click();
    await page.getByText(/Pool refilling/).waitFor();
    pool=5000;
    await page.evaluate(()=>window.unverified=true);
    await change("C");
    await button("Verify to claim").click();
    assert.equal(await page.evaluate(()=>nav),"/verify?next=%2Fprofile");
    await page.evaluate(()=>{window.unverified=false;window.mini=true});
    await change("D");
    await button("Claim reward").click();
    await page.getByText("Payment pending · No transfer confirmed").waitFor();
    assert(await page.evaluate(()=>window.signed));
    tiers.forEach(t=>Object.assign(t,{status:"needs_activity",requiredStreak:7,streakDaysAway:5}));
    await change("E");
    await button("Daily G$").click();
    assert.equal(await page.evaluate(()=>nav),"/dashboard?claim=1");
    await page.evaluate(()=>show({compact:true,onDaily:()=>window.localDaily=true}));
    await button("Daily G$").click();
    assert(await page.evaluate(()=>window.localDaily));
    tiers.forEach((t,i)=>Object.assign(t,{status:i===0?"claimed":i===1?"claimable":i===2?"needs_activity":"locked",
      txHash:i===0?"0x"+"a".repeat(64):null,payoutStatus:i===0?"paid":null, levelsAway:i>=3?t.level-12:0, gamesAway:i>=2?3:0}));
    await page.evaluate(()=>{window.wallet="F";show({compact:true,hasPass:false})});
    await button("Finish setup").click();
    assert.equal(await page.evaluate(()=>nav),"/home?ob=1");
    await page.evaluate(()=>{window.checking=true;show({compact:true,hasPass:true})});
    await button("Checking…").waitFor();
    assert(await button("Checking…").isDisabled());
    await page.evaluate(()=>{window.checking=false;show({compact:true,hasPass:true})});
    await page.getByText("Ready to claim").waitFor();
    for(const w of [284,375,464,742,1116]) {
      await page.evaluate(w=>{document.querySelector("main").style.width=w+"px";show({compact:w<=464,hasPass:true})},w);
      await steps.nth(1).click();
      if(process.env.PREVIEW) await page.locator("main").screenshot({path:process.env.PREVIEW+"mixed"+w+".png"});
      await steps.last().click();
      await button("Play games").waitFor();
      if(process.env.PREVIEW) await page.locator("main").screenshot({path:process.env.PREVIEW+"locked"+w+".png"});
    }
    await button("Play games").click();
    assert.equal(await page.evaluate(()=>nav),"/dashboard");
    await steps.first().click();
    await page.getByText("Paid",{exact:true}).waitFor();
    assert.equal(await page.getByText("View transfer").getAttribute("href"),"https://celoscan.io/tx/0x"+"a".repeat(64));
    tiers.forEach((t,i)=>Object.assign(t,{status:i<2?"needs_activity":"locked",levelsAway:Math.max(0,t.level-12),
      gamesAway:3,streakDaysAway:0,payoutStatus:null}));
    await change("G");
    await page.getByText("3 more wins",{exact:true}).waitFor();
    const progress=()=>page.locator("section svg clipPath rect").getAttribute("width");
    const before=await progress();
    assert.equal(Number(before)-10,34);
    for(const width of [284,375,1116]){
      await page.evaluate(w=>document.querySelector("main").style.width=w+"px",width);
      await steps.first().click();
      const positions=await steps.evaluateAll(nodes=>nodes.map(n=>n.getBoundingClientRect().y));
      assert(positions[0]>positions[1] && positions[1]<positions[2]);
      await page.evaluate(()=>Promise.all([...document.images].map(i=>i.decode())));
      if(process.env.PREVIEW) await page.locator("main").screenshot({path:process.env.PREVIEW+"level12-"+width+".png"});
      await steps.last().click();
      assert.equal(await progress(),before);
    }
    // Touch-panning the map should not switch rewards or drag the page.
    await page.evaluate(()=>document.querySelector("main").style.width="375px");
    await steps.first().click();
    await button("Next reward").click();
    assert.equal(await steps.nth(1).getAttribute("aria-pressed"),"true");
    await button("Previous reward").click();
    const map=page.getByRole("group");
    const box=await map.boundingBox();
    const touch=await page.context().newCDPSession(page);
    await touch.send("Emulation.setTouchEmulationEnabled",{enabled:true});
    for(let i=0;i<=10;i++){
      await touch.send("Input.dispatchTouchEvent",{type:i?"touchMove":"touchStart",
        touchPoints:[{x:box.x+300-i*24,y:box.y+75}]});
      await page.waitForTimeout(20);
    }
    await touch.send("Input.dispatchTouchEvent",{type:"touchEnd",touchPoints:[]});
    await page.waitForFunction(()=>document.querySelector('[role=group]').parentElement.scrollLeft>100);
    assert.equal(await steps.first().getAttribute("aria-pressed"),"true");
    assert.equal(await page.evaluate(()=>window.scrollY),0);
    assert.equal(await steps.last().locator("img").evaluate(img=>img.offsetWidth),56);
    assert.deepEqual(errors,[]);
    console.log("Reward Road browser checks passed");
  } finally { await browser.close(); }
}
run().catch(e=>{console.error(e);process.exitCode=1});
