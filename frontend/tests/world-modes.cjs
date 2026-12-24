/* eslint-disable @typescript-eslint/no-require-imports */
const {test}=require("node:test");
const assert=require("node:assert/strict");
const {chromium}=require("playwright");
const esbuild=require("esbuild");

test("Restore and Charge Rush render the rig, handle and separate powered sockets",async t=>{
 const bundle=await esbuild.build({stdin:{resolveDir:process.cwd(),loader:"jsx",contents:`
 import {createRoot} from 'react-dom/client';
 import {Canvas,useFrame} from '@react-three/fiber';
 import Neighbourhood from './app/world/Neighbourhood';
 import StreetLamps from './app/world/StreetLamps';
 import Lights from './app/world/Lights';
 import Street from './app/world/Street';
 import Buildings from './app/world/LagosBuildings';
 import Batch from './app/world/Batch';
 import RestoreDirector from './app/world/RestoreDirector';
 import GameDirector from './app/world/GameDirector';
 import {useGameStore} from './app/world/game';
 import {useRestoreStore} from './app/world/restore';
 import Player from './app/world/Player';
 import Devices from './app/world/Devices';
 import PowerPoints from './app/world/PowerPoints';
 import {live,hands} from './app/world/game';
 import {timing,pointState} from './app/world/restore';
 import {worldControls as wc} from './app/world/controls';
 import {useAppStore} from './app/world/appStore';
 window.__cineActive=true;
 window.stage=(mode)=>{
  const restore=mode==="restore";
  useAppStore.setState({mode:restore?"restore":"charge"});
  window.__warp=restore?[3.26,20,Math.PI/2]:mode==="carry"?[1.25,4.6,Math.PI/2]:[3.48,4.6,Math.PI/2];
  timing.activeIdx=restore?7:null;
  hands.idx=mode==="carry"?0:-1;
  live[0].where=mode==="carry"?"carried":"home";
  window.stageName=mode;
  wc.lit=mode==="outage"?0:1;
  if(mode==="dock"||mode==="outage"){
    for(let i=0;i<3;i++)Object.assign(live[i],{where:"socket",socket:i,progress:(i+1)/3,ready:i===2});
  }
 };
 window.stage("restore");
 window.api={wc,timing,hands,live,pointState,restore:useRestoreStore,game:useGameStore};
 window.flip=()=>{wc.gesture=true;wc.gestureFace.x=4.3;wc.gestureFace.z=20;pointState[7].on=true;pointState[7].flash=1;timing.activeIdx=null};
 function Check(){
   const mode=useAppStore(s=>s.mode);
   const testing=useRestoreStore(s=>s.mode==="playing");
   const chargeTest=useGameStore(s=>s.mode==="playing");
   if(testing||chargeTest)window.testing=true;
   useFrame(({camera,scene},dt)=>{
    const r=mode==="restore";
    if(r){camera.position.set(2.8,1.6,22.9);camera.lookAt(3.75,1,20)}
    else if(window.stageName==="carry"){camera.position.set(2.85,1.6,6.9);camera.lookAt(1.25,1,4.6)}
    else {camera.position.set(-.55,2.4,6.7);camera.lookAt(4.4,1.68,4.6)}
    if(!window.testing&&pointState[7].on) pointState[7].flash=Math.max(0,pointState[7].flash-1.8*Math.min(.1,dt));
    const grip=scene.getObjectByName("Breaker yoke");
    const meter=scene.getObjectByName("dock-meter-0");
    if(scene.getObjectByName("Linepack")&&(r?grip:meter)){
      const read=name=>scene.getObjectByName(name)?.instanceColor?.array;
      window.power=["Street bulbs","Lamp pools"].map(name=>Array.from(read(name)||[]).filter((_,i)=>i%3===0).map(v=>v>0));
      window.power.push(scene.children.filter(o=>o.isPointLight).map(o=>o.intensity>0));
      window.frame={mode:window.stageName,meters:[0,1,2].map(i=>scene.getObjectByName("dock-meter-"+i)?.scale.z),
        lit:meter?.material.emissiveIntensity,hand:scene.getObjectByName("mixamorig4RightHand")?.matrixWorld.elements[13]};
    }
   });
   return <><Neighbourhood roaming={false}/><Street isMobile/><Batch><Buildings/></Batch>{testing&&<RestoreDirector/>}{chargeTest&&<GameDirector/>}<Player/>{mode==="restore"?<PowerPoints/>:<Devices/>}</>;
 }
 createRoot(document.querySelector("main")).render(<Canvas dpr={1} camera={{fov:44}}>
  <Lights lowPerf/><StreetLamps real/>
  <Check/>
 </Canvas>);
 `},bundle:true,write:false,jsx:"automatic",define:{"process.env.NODE_ENV":'"development"'}});
 const browser=await chromium.launch({executablePath:process.env.CHROME,args:["--enable-unsafe-swiftshader"]});
 t.after(()=>browser.close());
 const page=await browser.newPage({viewport:{width:720,height:540}});
 const errors=[];
 page.on("pageerror",e=>{errors.push(e.message);console.error(e.message)});
 await page.route("**/*",route=>{
   const path=new URL(route.request().url()).pathname;
   return route.fulfill(path.endsWith(".glb")?{path:"public"+path}:{contentType:"text/html",body:"<style>body{margin:0}main{height:100vh}</style><main></main>"});
 });
 await page.goto("http://modes.local");
 await page.addScriptTag({content:bundle.outputFiles[0].text});
 for(const m of ["restore","carry","dock","outage"]){
   await page.evaluate(mode=>window.stage(mode),m);
   await page.waitForFunction(mode=>window.frame?.mode===mode,m,{timeout:15000});
   await page.waitForTimeout(800);
   const f=await page.evaluate(()=>window.frame);
   if(m==="dock"){assert.deepEqual(f.meters,[1/3,2/3,1]);assert.ok(f.lit>.4)}
   if(m==="outage"){
     assert.ok(f.lit<.2);
     assert.ok(await page.evaluate(()=>!window.power.flat().some(Boolean)));
   }
   if(m==="dock")assert.ok(await page.evaluate(()=>window.power.flat().every(Boolean)));
   if(process.env.PREVIEW)await page.screenshot({path:process.env.PREVIEW+m+".png"});
   if(m==="restore"){
     await page.evaluate(()=>window.flip());
     await page.waitForTimeout(340);
     if(process.env.PREVIEW)await page.screenshot({path:process.env.PREVIEW+"flip.png"});
   }
 }
 // Use real round state and directors, with deterministic timed inputs.
 await page.evaluate(()=>{
   window.stage("restore");
   window.__warp=null;
   window.api.restore.getState().start();
 });
 await page.waitForFunction(()=>window.testing&&api.timing.activeIdx===4&&window.power[0].length===10&&!window.power.flat().some(Boolean));
 const entry=await page.evaluate(()=>[api.wc.playerPos.x,api.wc.playerPos.z,api.restore.getState().lives]);
 assert.ok(entry[0]<-3.2&&entry[1]===-8&&entry[2]===3);
 await page.evaluate(()=>{
   api.timing.speed=0;api.timing.needle=api.timing.sweetC>.5?0:1;
   api.wc.actionTap=true;
 });
 await page.waitForFunction(()=>api.timing.miss>0);
 assert.equal(await page.evaluate(()=>api.pointState[4].on),false);
 await page.waitForFunction(()=>api.timing.lock<=0&&api.wc.stun<=0);
 await page.evaluate(()=>{api.timing.needle=api.timing.sweetC;api.wc.actionTap=true});
 await page.waitForFunction(()=>api.pointState[4].on&&window.power[0][4]&&window.power[1][4]);
 const power=await page.evaluate(()=>window.power);
 assert.deepEqual(power.map(a=>a.filter(Boolean).length),[1,1,1]);
 assert.ok(power[2][2]);
 await page.evaluate(()=>{api.restore.getState().start()});
 await page.waitForFunction(()=>!window.power.flat().some(Boolean)&&api.timing.activeIdx===4);
 await page.evaluate(()=>{
   api.restore.setState({mode:"idle"});
   window.stage("carry");
   window.__warp=[3.3,10.5,0];api.wc.phase="on";
   api.game.getState().startGame();
 });
 await page.waitForFunction(()=>api.hands.idx===0&&api.live[0].where==="carried");
 await page.evaluate(()=>window.__warp=[3.25,4.6,Math.PI/2]);
 await page.waitForFunction(()=>api.live[0].where==="socket"&&api.live[0].progress>0);
 await page.evaluate(()=>api.wc.phase="cut");
 await page.waitForFunction(()=>api.live[0].where==="home"&&api.live[0].progress===0);
 await page.evaluate(()=>{api.wc.phase="on";window.__warp=[3.3,10.5,0]});
 await page.waitForFunction(()=>api.hands.idx===0);
 await page.evaluate(()=>window.__warp=[3.25,4.6,Math.PI/2]);
 await page.waitForFunction(()=>api.live[0].respawn>0);
 await page.waitForFunction(()=>api.game.getState().score>0&&api.game.getState().banked===1);
 assert.deepEqual(errors,[]);
});
