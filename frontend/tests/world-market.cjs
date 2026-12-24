/* eslint-disable @typescript-eslint/no-require-imports */
const {test} = require("node:test");
const assert = require("node:assert/strict");
const {chromium} = require("playwright");
const {build} = require("esbuild");

test("market crossing warns, pauses and knocks the player aside without taking a heart",async t=>{
  const bundle=await build({stdin:{resolveDir:process.cwd(),loader:"jsx",contents:`
    import {createRoot} from 'react-dom/client';
    import {Canvas,useFrame} from '@react-three/fiber';
    import Neighbourhood from './app/world/Neighbourhood';
    import MarketStalls from "./app/world/MarketStalls";
    import MarketCrossings from './app/world/MarketCrossings';
    import {mapCarts,worldControls as wc} from './app/world/controls';
    import {crossingClock,useRestoreStore as game} from './app/world/restore';
    function Probe(){
      useFrame(({scene,camera,setFrameloop,advance,clock})=>{
        camera.position.set(-5.8,4.5,.2);
        camera.lookAt(-15,.85,0);
        if (!scene.getObjectByName("Market crossing 0")) return;
        window.start=(seconds=0)=>{
          setFrameloop("never");
          game.getState().start();
          crossingClock.seconds=seconds;
          wc.playerPos.set(-17.8,0,0);
        };
        window.enterMud=()=>{
          wc.playerPos.set(-9.72,0,-1.44);
          wc.playerSpeed=2;
        };
        window.tick=(n,hold=false)=>{
          game.setState({hold});
          for(let i=0;i<n;i++){if(!hold)crossingClock.seconds+=.05;advance(clock.elapsedTime+.05,true);}
          return {spray:scene.getObjectByName("Mud spray").visible,cart:mapCarts[0],hearts:game.getState().lives,
            stun:wc.stun,react:wc.react,end:wc.respawn,
            visible:scene.getObjectByName("Market crossing 0").visible};
        };
      });
      return null;
    }
    createRoot(document.querySelector("main")).render(<Canvas dpr={1} gl={{preserveDrawingBuffer:true}} camera={{fov:58}}>
      <hemisphereLight intensity={1.6}/><directionalLight position={[-1,4,3]} intensity={2.1}/>
      <color attach="background" args={["#b0d4df"]}/>
      <Neighbourhood roaming={false}/>
      <mesh rotation={[-Math.PI/2,0,0]} position={[0,-.02,0]}><planeGeometry args={[80,80]}/><meshStandardMaterial color="#494746"/></mesh>
      <MarketStalls/><MarketCrossings/><Probe/>
    </Canvas>);
  `},bundle:true,write:false,jsx:"automatic",define:{"process.env.NODE_ENV":'"development"'}});
  const browser=await chromium.launch({executablePath:process.env.CHROME,args:["--enable-unsafe-swiftshader"]});
  t.after(()=>browser.close());
  const page=await browser.newPage({viewport:{width:800,height:480}});
  const errors=[];
  page.on("pageerror",e=>{errors.push(e.message);console.error(e.message)});
  await page.route("**/*",route=>{
    const path=new URL(route.request().url()).pathname;
    return route.fulfill(path.endsWith(".glb")?{path:"public"+path}:{contentType:"text/html",body:"<style>body{margin:0}main{height:100vh}</style><main></main>"});
  });
  await page.goto("http://impact.local");
  await page.addScriptTag({content:bundle.outputFiles[0].text});
  await page.waitForFunction(()=>window.tick!==undefined);
  const run=await page.evaluate(()=>{
    window.start();
    const warning=window.tick(20);
    const paused=window.tick(60,true);
    const resumed=window.tick(1);
    const contact=window.tick(62);
    const later=window.tick(12);
    return {warning,paused,resumed,contact,later};
  });
  assert.equal(run.warning.cart.warning,true);
  assert.equal(run.warning.stun,0);
  assert.equal(run.paused.visible,false);
  assert.equal(run.resumed.cart.warning,true);
  assert.equal(run.contact.react,"hit");
  assert.ok(run.contact.stun>2);
  assert.equal(run.contact.hearts,run.warning.hearts);
  assert.ok(Math.abs(run.contact.end.x+17.8)>1.5);
  assert.deepEqual(run.later.end,run.contact.end);
  if(process.env.PREVIEW) await page.screenshot({path:process.env.PREVIEW+"-market.png"});
  const late=await page.evaluate(()=>{
    window.start(4);
    const hidden=window.tick(1);
    const warning=window.tick(160);
    return {hidden,warning};
  });
  assert.equal(late.hidden.visible,false);
  assert.equal(late.hidden.stun,0);
  assert.equal(late.hidden.cart,undefined);
  assert.equal(late.warning.cart.warning,true);
  assert.equal(late.warning.visible,true);
  const splash=await page.evaluate(()=>{
    window.start();
    window.enterMud();
    const wet=window.tick(1);
    const paused=window.tick(1,true);
    window.start();
    return [wet.spray,paused.spray,window.tick(1).spray];
  });
  assert.deepEqual(splash,[true,false,false]);
  assert.deepEqual(errors,[]);
});
