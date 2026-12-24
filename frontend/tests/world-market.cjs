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
    import DirtVolley from './app/world/DirtVolley';
    import {Suspense,useEffect,useState} from 'react';
    import Player from './app/world/Player';
    import {useAppStore} from './app/world/appStore';
    import {mudAim} from './app/world/mud';
    import MarketCrossings from './app/world/MarketCrossings';
    import {mapCarts,worldControls as wc} from './app/world/controls';
    import {crossingClock,useRestoreStore as game} from './app/world/restore';
    // Keep the original cart probe independent from Player, which consumes
    // react on the same frame. Mount the real controller for the dodge.
    function Walker(){
      const [on,show]=useState(false);
      useEffect(()=>{window.spawn=()=>{
        window.__cineActive=true;
        useAppStore.setState({mode:'restore'});
        show(true);
      }},[]);
      return on?<Player/>:null;
    }
    function Probe(){
      useFrame(({scene,camera,setFrameloop,advance,clock})=>{
        camera.position.set(-5.8,4.5,.2);
        camera.lookAt(-15,.85,0);
        if (!scene.getObjectByName("Market crossing 0")) return;
        window.start=(seconds=0)=>{
          setFrameloop("never");
          game.getState().start();
          window.__warp=[-14,0,0];
          crossingClock.seconds=seconds;
          wc.playerPos.set(-14,0,0);wc.invuln=0;
        };
        window.enterCart=()=>wc.playerPos.set(-17.8,0,0);
        window.ready=()=>!!scene.getObjectByName("mixamorig4Hips");
        window.stepAside=()=>{window.__warp=null;wc.input.x=1};
        window.enterKerb=()=>{
          window.__warp=[-9.72,4,0];
          wc.playerPos.set(-9.72,0,4);
        };
        window.enterMud=()=>{
          wc.playerPos.set(-9.72,0,-1.44);
          window.__warp=[-9.72,-1.44,0];
        };
        window.tick=(n,hold=false)=>{
          game.setState({hold});
          for(let i=0;i<n;i++){if(!hold)crossingClock.seconds+=.05;advance(clock.elapsedTime+.05,true);}
          const ring=scene.getObjectByName("Dirt target");
          return {held:scene.getObjectsByProperty("name","Held mud").filter(m=>m.visible&&m.parent.parent.visible).length,
            ringY:ring.position.y,ringVisible:ring.visible,x:wc.playerPos.x,z:wc.playerPos.z,speed:wc.playerSpeed,aim:{...mudAim},flying:scene.getObjectByName("Flying dirt").visible,spray:scene.getObjectByName("Mud spray").visible,cart:mapCarts[0],hearts:game.getState().lives,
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
      <MarketStalls/><MarketCrossings/><DirtVolley/><Suspense fallback={null}><Walker/></Suspense><Probe/>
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
    window.tick(50);window.enterCart();
    const contact=window.tick(12);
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
  await page.evaluate(()=>window.spawn());
  await page.waitForFunction(()=>window.ready());
  const shot=await page.evaluate(()=>{
    window.start();
    window.enterKerb();
    const kerb=window.tick(6);
    window.start();
    window.enterMud();
    const warning=window.tick(10);
    const transition=Array.from({length:10},()=>window.tick(1));
    const flight=transition.at(-1);
    const pause=window.tick(20,true);
    window.stepAside();
    const stride=window.tick(6);
    const miss=window.tick(9);
    window.start();
    window.enterMud();
    const hit=window.tick(35);
    window.start();
    return {kerb,warning,transition,flight,pause,stride,miss,hit,reset:window.tick(1)};
  });
  assert.ok(shot.kerb.ringVisible && shot.kerb.ringY>.16,"warning clears raised pavement");
  assert.ok(shot.transition[0].held);
  for(const frame of shot.transition){
    assert.equal(frame.held+Number(frame.flying),1,"only one clod through the release frame");
  }
  assert.ok(shot.stride.speed>2.4 && shot.stride.speed<2.7,"actual controller slows on mud");
  // The stick is camera-relative. Test distance to the actual aim point
  // instead of assuming a world axis for the sidestep.
  const distance=frame=>Math.hypot(frame.x-shot.flight.aim.x,frame.z-shot.flight.aim.z);
  assert.ok(distance(shot.stride)>.35 && distance(shot.stride)<.92,JSON.stringify(shot.stride));
  assert.ok(distance(shot.miss)>.92,JSON.stringify(shot.miss));
  assert.equal(shot.warning.aim.active,true);
  assert.equal(shot.warning.stun,0);
  assert.ok(shot.flight.flying);
  assert.ok(!shot.pause.flying);
  assert.equal(shot.miss.stun,0);
  assert.ok(shot.miss.spray && shot.hit.spray);
  assert.ok(shot.hit.stun>0);
  assert.equal(shot.hit.hearts,shot.warning.hearts);
  assert.ok(!shot.reset.spray && !shot.reset.aim.active);
  assert.deepEqual(errors,[]);
});
