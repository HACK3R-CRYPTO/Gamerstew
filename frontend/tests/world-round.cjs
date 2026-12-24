/* eslint-disable @typescript-eslint/no-require-imports */
const {test}=require("node:test");
const assert=require("node:assert/strict");
const {buildSync}=require("esbuild");
const fs=require("node:fs");

// Exercise the real director and store without a WebGL clock or audio device.
const source=fs.readFileSync("app/world/RestoreDirector.tsx","utf8")
  .replace('import {route}', 'import {route, separateCabinets, restrictToStreet}')
  .replace(/import .* from "react";/,'const useRef=current=>({current});')
  .replace(/import .* from "@react-three\/fiber";/,'let tick; const useFrame=fn=>{tick=fn};')
  .replace(/import (.*) from ".\/audio";/,'const $1=new Proxy({}, {get:()=>()=>{}});');
const bundle=buildSync({stdin:{contents:source+
  '\nexport {cartAt,touchesCart} from "./cartCrossing"; RestoreDirector(); export {crossingClock,POWER_POINTS, separateCabinets, restrictToStreet, tick, worldControls, useRestoreStore, timing, pointState};',
  resolveDir:process.cwd()+"/app/world",loader:"tsx"},platform:"node",bundle:true,
  format:"cjs",write:false}).outputFiles[0].text;

for(const fps of [30,60])test("walk the guided district and survive the finale at "+fps+" Hz",()=>{
 let waits=0;
 for(let initial=1;initial<=50;initial++){
 let seed=initial;
 const math=Object.create(Math);
 math.random=()=> (seed=seed*16807%2147483647)/2147483647;
 const {cartAt,touchesCart,crossingClock,POWER_POINTS, separateCabinets, restrictToStreet, tick,worldControls:w,useRestoreStore:store,timing,pointState}=new Function("module","Math",bundle+";return module.exports;")({},math);
 store.getState().start();
 const p=w.playerPos;
 p.x=-3.29;p.z=-8;
 let visited=false;
 for(let f=0;f<180*fps && store.getState().mode==="playing";f++){
   tick({},1/fps);
   if(Math.abs(p.x)>8){
     const index=(p.x>0?1:0)+(Math.abs(p.x)<14?2:0);
     assert.ok(!touchesCart(cartAt(crossingClock.seconds,index),p.x,p.z),JSON.stringify({initial,x:p.x,z:p.z,t:crossingClock.seconds,index}));
   }
   assert.ok(pointState.filter(s=>s.warnT>0).length<=1);
   w.playerSpeed=0;
   if(timing.activeIdx!=null){
     if(Math.abs(timing.needle-timing.sweetC)<.045) w.actionTap=true;
   }else if(w.guide.active){
     const dx=w.guide.x-p.x,dz=w.guide.z-p.z;
     const step=Math.min(1,3.5/fps/Math.hypot(dx,dz));
     const previousX=p.x;
     // Wait outside the cart lane if the next half-second of this path
     // intersects a porter. Main road traffic is covered separately.
     if(Math.abs(p.x)>7 && Math.abs(dx)>.001){
       const index=(p.x>0?1:0)+(Math.abs(p.x)<14?2:0);
       const now=cartAt(crossingClock.seconds,index);
       if(Math.abs(p.x-now.x)>.625 && Math.abs(p.x-now.x)<1.05 && dx*(now.x-p.x)>0){
         let blocked=false;
         for(let j=0;j<=fps*.85;j++){
           const future=cartAt(crossingClock.seconds+j/fps,index);
           if(touchesCart(future,p.x+j*step*dx,p.z+j*step*dz)){blocked=true;break;}
         }
         if(blocked){waits++;continue;}
       }
     }
     w.playerSpeed=3.5;
     p.x+=step*dx;p.z+=step*dz;
     restrictToStreet(p,previousX);
     separateCabinets(p,previousX,POWER_POINTS);
     visited ||= Math.abs(p.x)>10;
     assert.ok(Math.min(Math.abs(p.x),Math.abs(p.z))<=5.6);
   }
 }
 assert.ok(visited);
 assert.equal(store.getState().mode,"won","seed "+initial);
 assert.equal(store.getState().summary.restored,10);
 }
 assert.ok(waits>0);
});

test("crossing a long diagonal is safe, standing in the lane costs a life",()=>{
 const {tick,worldControls:w,useRestoreStore:store}=new Function("module","Math",bundle+";return module.exports;")({},Math);
 store.getState().start();
 const lives=store.getState().lives;
 w.playerSpeed=3.5;
 for(let i=0;i<150;i++){
   w.playerPos.x=-2+i/40;
   w.playerPos.z=-22+i*.11;
   tick({},1/30);
 }
 assert.equal(store.getState().lives,lives);
 w.playerSpeed=0;
 for(let i=0;i<125;i++)tick({},1/30);
 assert.equal(store.getState().lives,lives-1);
});
