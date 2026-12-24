/* eslint-disable @typescript-eslint/no-require-imports */
// Render production street components in isolation, without sign-in or a game server.
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { chromium } = require("playwright");
const esbuild = require("esbuild");
test("street surfaces, dusk, blackout and power recovery", async t => {
  const result = await esbuild.build({
    stdin: {resolveDir:process.cwd(),loader:"jsx",contents:`
      import {createRoot} from 'react-dom/client';
      import {Canvas,useFrame} from '@react-three/fiber';
      import Neighbourhood from './app/world/Neighbourhood';
      import Generators from './app/world/Generators';
      import {shopfrontMaterial} from './app/world/facade';
      window.shopfrontMaterial=shopfrontMaterial;
      import Lights from './app/world/Lights';
      import Street from './app/world/Street';
      import Buildings from './app/world/LagosBuildings';
      import Signs from './app/world/Signboards';
      import Poles from './app/world/PolesAndWires';
      import Batch from './app/world/Batch';
      import {worldControls} from './app/world/controls';
      import {asphaltMap} from './app/world/surfaces';
      window.controls=worldControls;
      function Probe(){
        useFrame(({gl,scene,camera})=>{
          window.camera=camera;
          window.rendered=worldControls.lit;
          window.calls=gl.info.render.calls;
          window.surfaceCount=0;
          window.generators=0;
          scene.traverse(o=>{
            if(o.isInstancedMesh && o.geometry.attributes.color && o.count===5) window.generators=o.count;
          });
          scene.traverseVisible(o=>{if(o.material?.map===asphaltMap()) window.surfaceCount++});
        });
        return null;
      }
      createRoot(document.querySelector("main")).render(<Canvas dpr={1} camera={{position:[1,2.2,9],fov:64,far:140}}>
        <Neighbourhood roaming={false}/><Generators/><Lights lowPerf/><Street isMobile/><Batch><Buildings/><Poles/><Signs/></Batch><Probe/>
      </Canvas>);
    `},bundle:true,jsx:"automatic",write:false,define:{"process.env.NODE_ENV":'"production"'}
  });
  const browser=await chromium.launch({executablePath:process.env.CHROME,args:["--enable-unsafe-swiftshader"]});
  t.after(()=>browser.close());
  const page=await browser.newPage({viewport:{width:800,height:450}});
  const errors=[];
  page.on("pageerror",e=>errors.push(e.message));
  page.on("console",m=>{if(m.type()==="error")errors.push(m.text())});
  await page.route("**/*",route=>route.fulfill(route.request().url().endsWith(".glb")
    ? {path:"public/world/models/roadside-generator.glb"}
    : {contentType:"text/html",body:"<style>body{margin:0}main{height:100vh}</style><main></main>"}));
  await page.goto("https://test.local");
  await page.addScriptTag({content:result.outputFiles[0].text});
  for(const lit of [1,0,1]){
    await page.evaluate(v=>window.controls.lit=v,lit);
    await page.waitForFunction(v=>window.rendered===v && window.calls>0 && window.generators===5,lit,{timeout:12000});
    await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r()))));
    assert.equal(await page.evaluate(()=>window.surfaceCount),4);
    assert.equal(await page.evaluate(()=>window.generators),5);
    const shops=await page.evaluate(()=>{
      const materials=[0,1,2].map(window.shopfrontMaterial);
      return {
        count:new Set(materials.map(m=>m.map.uuid)).size,
        cached:materials[0]===window.shopfrontMaterial(3),
        powered:materials.every(m=>m.emissiveIntensity>1),
        dark:materials.every(m=>m.emissiveIntensity<.1),
      };
    });
    assert.deepEqual(shops,{count:3,cached:true,powered:lit===1,dark:lit===0});
    if(process.env.PREVIEW) await page.screenshot({path:process.env.PREVIEW+"street"+lit+".png"});
  }
  if(process.env.PREVIEW) {
    await page.evaluate(()=>{camera.position.set(-1,2.4,-14);camera.lookAt(7,3,-22)});
    await page.waitForTimeout(350);
    await page.screenshot({path:process.env.PREVIEW+"shop.png"});
    await page.evaluate(()=>{camera.position.set(-5.15,.95,7.05);camera.lookAt(-6.1,.48,6)});
    await page.waitForTimeout(250);
    await page.screenshot({path:process.env.PREVIEW+"genset.png"});
  }
  assert.deepEqual(errors,[]);
});
