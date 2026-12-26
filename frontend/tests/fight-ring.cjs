/* eslint-disable @typescript-eslint/no-require-imports */
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { chromium } = require("playwright");
const esbuild = require("esbuild");

test("four ring draws include tracking contact shadows and a clear foreground", async t => {
  const {outputFiles} = await esbuild.build({
    stdin:{resolveDir:process.cwd(),loader:"jsx",contents:`
      import {createRoot} from 'react-dom/client';
      import {Canvas,useFrame} from '@react-three/fiber';
      import FightRing from './components/FightRing';
      function Probe(){
        useFrame(({scene,camera,gl})=>{
          camera.lookAt(0,.82,0);
          const ring=scene.getObjectByName('Boxing ring');
          if(!ring || !gl.info.render.calls) return;
          const shadows=ring.children.filter(c=>c.material.transparent);
          const frame=ring.children[0].geometry.attributes.position;
          let clear=true;
          for(let i=0;i<frame.count;i++){
            if(frame.getZ(i)>0 && Math.abs(frame.getX(i))<1.65 && frame.getY(i)>.1)clear=false;
          }
          window.metrics={draws:gl.info.render.calls,triangles:gl.info.render.triangles,
            shadows:shadows.map(c=>c.position.x),clear};
        });
        return null;
      }
      createRoot(document.querySelector("main")).render(<Canvas dpr={1} camera={{position:[0,1.75,5.3],fov:34}}>
        <ambientLight intensity={1.5}/><directionalLight position={[-3,5,4]} intensity={1.5}/>
        <group name="player-fighter" position={[-.55,0,0]}/>
        <group name="ai-fighter" position={[1.27,0,0]}/>
        <FightRing side={.82} playerColor="#44c5ff" danger={false}/><Probe/>
      </Canvas>);
    `},bundle:true,jsx:"automatic",write:false,define:{"process.env.NODE_ENV":'"production"'}
  });
  const browser=await chromium.launch({executablePath:process.env.CHROME,args:["--enable-unsafe-swiftshader"]});
  t.after(()=>browser.close());
  const page=await browser.newPage({viewport:{width:420,height:320}});
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.setContent("<style>body{margin:0;background:#0a0620}main{height:100vh}</style><main></main>");
  await page.addScriptTag({content:outputFiles[0].text});
  await page.waitForFunction(()=>window.metrics?.draws);
  const metrics=await page.evaluate(()=>window.metrics);
  assert.deepEqual(errors,[]);
  assert.deepEqual(metrics.shadows,[-.55,1.27]);
  assert.equal(metrics.clear,true);
  assert.equal(metrics.draws,4);
  assert(metrics.triangles<2000);
  if(process.env.PREVIEW) await page.screenshot({path:process.env.PREVIEW+"ring.png"});
});
