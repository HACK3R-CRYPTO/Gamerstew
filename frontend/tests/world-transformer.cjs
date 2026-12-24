/* eslint-disable @typescript-eslint/no-require-imports */
const {test}=require("node:test");
const {chromium}=require("playwright");
const esbuild=require("esbuild");
const assert=require("node:assert/strict");

test("kerbside switches face the road, latch after reaching, release and re-seat",async t=>{
  const {outputFiles}=await esbuild.build({
    stdin:{resolveDir:process.cwd(),loader:"jsx",contents:`
      import {createRoot} from 'react-dom/client';
      import {Canvas,useFrame} from '@react-three/fiber';
      import PowerPoints from './app/world/PowerPoints';
      import {pointState,timing,breakerFrame} from './app/world/restore';
      const first=breakerFrame(0);
      window.breaker=pointState[0];
      window.framesForTest=pointState.map((_,i)=>breakerFrame(i));
      function Probe(){
        useFrame(({scene,camera})=>{
          camera.lookAt(first.x,1,first.z);
          const handles=scene.getObjectsByProperty("name","Breaker yoke");
          window.angles=handles.filter(h=>h.children[0].geometry.attributes.color)
            .map(h=>[h.rotation.x,h.parent.rotation.y,h.parent.parent.position.x,h.parent.parent.position.z]);
        });
        return null;
      }
      createRoot(document.querySelector("main")).render(
        <Canvas dpr={1} camera={{position:[first.x+2.9,1.84,first.z+1.7],fov:43}}>
          <color attach="background" args={['#29233c']}/>
          <ambientLight intensity={1.4}/>
          <directionalLight position={[5,4,1]} intensity={2}/>
          <PowerPoints/><Probe/>
        </Canvas>
      );`},bundle:true,jsx:"automatic",write:false,define:{"process.env.NODE_ENV":'"production"'}
  });
  const browser=await chromium.launch({executablePath:process.env.CHROME,args:["--enable-unsafe-swiftshader"]});
  t.after(()=>browser.close());
  const page=await browser.newPage({viewport:{width:620,height:540}});
  const errors=[];
  page.on("pageerror",e=>errors.push(e.message));
  await page.route("**/*",route=>route.fulfill(route.request().url().endsWith(".glb")
    ? {path:"public/world/models/transformer.glb"}
    : {contentType:"text/html",body:"<style>body{margin:0}main{height:100vh}</style><main></main>"}));
  await page.goto("https://test.local");
  await page.addScriptTag({content:outputFiles[0].text});
  await page.waitForFunction(()=>window.angles?.length===10);
  assert.ok(await page.evaluate(()=>window.angles.every(([angle,yaw,x,z],i)=>{
    const frame=window.framesForTest[i];
    return angle<.3 && x===frame.x && z===frame.z &&
      Math.abs(Math.sin(yaw)-frame.nx)<1e-6 && Math.abs(Math.cos(yaw)-frame.nz)<1e-6;
  })));
  if(process.env.PREVIEW) await page.screenshot({path:process.env.PREVIEW+"open.png"});
  const update=async (state,from,to)=>{
    await page.evaluate(s=>Object.assign(window.breaker,s),state);
    await page.waitForFunction(([a,b])=>window.angles[0][0]>=a && window.angles[0][0]<=b,[from,to]);
  };
  await update({on:true,flash:.64},.8,1.25);
  await update({flash:0},2.8,2.9);
  if(process.env.PREVIEW) await page.screenshot({path:process.env.PREVIEW+"closed.png"});
  await update({warnT:2},.29,.35);
  await update({warnT:0,flash:.4},2.8,2.9);
  await update({on:false,flash:1},.29,.35);
  assert.deepEqual(errors,[]);
});
