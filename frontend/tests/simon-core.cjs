/* eslint-disable @typescript-eslint/no-require-imports */
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { chromium } = require("playwright");

// SIMON_TEST_ORIGIN points to a dev server with the existing guest pattern harness.
const origin = process.env.SIMON_TEST_ORIGIN;
test("Simon gates input, unlocks the core and reports the correct missed pad", {skip:!origin}, async t => {
  const browser = await chromium.launch({executablePath:process.env.CHROME});
  t.after(()=>browser.close());
  await Promise.all(["Ranked","Reverse","Practice","Lightning"].map(async mode=>{
    const record = mode==="Ranked" && process.env.SIMON_VIDEO;
    const viewport = mode==="Practice" ? {width:320,height:568} : mode==="Reverse" ? {width:1100,height:760} : {width:390,height:790};
    const page = await browser.newPage({viewport,hasTouch:true,recordVideo:record ? {dir:record,size:viewport} : undefined});
    const errors=[];
    page.on("console",m=>{if(/Maximum update depth|Shader Error/.test(m.text()))errors.push(m.text())});
    if(mode==="Practice") await page.addInitScript(()=>Object.defineProperty(navigator,"hardwareConcurrency",{value:2}));
    page.setDefaultTimeout(16000);
    if (record) await page.addInitScript(() => Object.defineProperty(navigator, "share", {value:undefined}));
    await page.goto(origin+"/games/simon",{waitUntil:"domcontentloaded"});
    await page.waitForFunction(()=>window.__simon);
    await page.addStyleTag({content:"nextjs-portal{display:none!important}"});
    if(mode!=="Ranked") await page.getByRole("radio",{name:new RegExp(mode)}).first().tap();
    await page.getByText("Play",{exact:true}).first().tap();
    await page.waitForFunction(()=>window.__simon.phase==="playing");
    assert.equal(await page.evaluate(()=>window.__simon.runMode()),mode.toLowerCase());
    await page.evaluate(()=>window.__simon.tap("cyan"));
    assert.equal(await page.evaluate(()=>window.__simon.tapped()),0);
    const pad = id => page.locator('.sm-dial button[aria-label="'+id+'"]');
    assert.equal(await pad("red").innerText(),"");
    const hits = await page.locator(".sm-dial").evaluate(el=>{
      const {x,y,width:w,height:h}=el.getBoundingClientRect();
      // Check both sides of each seam and the core using actual DOM hit testing.
      return [[.47,.2],[.53,.2],[.47,.72],[.53,.72],[.22,.42],[.22,.49],[.78,.42],[.78,.49],[.5,.45]].map(
        ([u,v])=>document.elementFromPoint(x+w*u,y+h*v)?.closest("button")?.getAttribute("aria-label"));
    });
    assert.deepEqual(hits,["red","cyan","yellow","green","red","yellow","cyan","green","purple"]);
    if(mode==="Practice"){
      assert.equal(await page.locator("canvas.sm-layer").isVisible(),false);
      await page.getByRole("button",{name:"Pad symbols"}).tap();
      assert.equal(await pad("red").innerText(),"▲");
    }
    const rounds = mode==="Ranked"?6:3;
    for(let i=1;i<=rounds;i++){
      await page.waitForFunction(n=>!window.__simon.showing && window.__simon.pattern().length===n,i);
      const targets=await page.evaluate(()=>window.__simon.pattern());
      if(mode==="Reverse")targets.reverse();
      assert.equal(await pad("purple").isEnabled(),i>5);
      if(i===rounds){
        const wrong = targets[1]==="red"?"cyan":"red";
        await pad(targets[0]).tap();
        await pad(wrong).tap();
        await page.getByText(new RegExp("You remembered 1 of "+rounds)).waitFor();
        assert.deepEqual(await page.locator(".sm-recap b").allTextContents(),[wrong, targets[1]]);
        if(record){
          await page.screenshot({path:record+"/result.png"});
          const file=page.waitForEvent("download");
          await page.getByText("Share score card").tap();
          await (await file).saveAs(record+"/card.png");
          await page.waitForTimeout(1100);
        }
      }else{
        for(const id of targets){
          if(record) await page.waitForTimeout(230);
          await pad(id).tap();
        }
        await page.evaluate(()=>window.__simon.tap("red"));
        assert.equal(await page.evaluate(()=>window.__simon.phase),"playing");
      }
    }
    assert.deepEqual(errors,[]);
    await page.context().close();
  }));
});
