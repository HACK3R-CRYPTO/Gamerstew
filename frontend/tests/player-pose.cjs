/* eslint-disable @typescript-eslint/no-require-imports */
const {test} = require("node:test");
const assert = require("node:assert/strict");
const {chromium} = require("playwright");
const {build} = require("esbuild");
test("player field pack, breaker pull, carry pose and clean release", async t => {
  const result = await build({
    stdin:{resolveDir:process.cwd(),loader:"jsx",contents:`
      import {createRoot} from "react-dom/client";
      import {Canvas,useFrame} from "@react-three/fiber";
      import {useGLTF,useAnimations} from "@react-three/drei";
      import {useMemo} from "react";
      import {fieldPose} from "./app/world/fieldPose";
      import {useAppStore} from "./app/world/appStore";
      window.setGame=useAppStore.getState().setMode;
      import Linepack from "./app/world/Linepack";
      function Demo(){
        const {scene}=useGLTF("/world/models/player.glb");
        const {animations}=useGLTF("/world/models/anim/idle.glb");
        const {actions}=useAnimations(animations,scene);
        const pose=useMemo(()=>fieldPose(scene),[scene]);
        useFrame(()=>pose.restore(),-1);
        useFrame(({camera})=>{
          actions[animations[0].name].play();
          const mode=window.mode;
          if(mode==="reach"||mode==="pull")pose.flip(scene,-.55,.44,mode==="reach"?.13:.34,1);
          if(mode==="phone"||mode==="fridge")pose.carry(scene,mode,1,1,0,0);
          camera.position.set(...(mode==="back"?[1.05,1.48,-2.25]:[-2.6,1.28,1.38]));
          camera.lookAt(0,.98,0);
          const hand=scene.getObjectsByProperty("isBone",true).find(o=>o.name.endsWith("RightHand"));
          window.height=hand.getWorldPosition(hand.position.clone()).y;
          const hat=scene.getObjectByName("SafetyHelmet");
          const correctGear=useAppStore.getState().mode==="restore" ? hat?.parent?.name.endsWith("Head") : !hat;
          if(scene.getObjectByName("Linepack") && correctGear)window.ready=mode;
        });
        return <><primitive object={scene}/><Linepack rig={scene}/></>;
      }
      createRoot(document.querySelector("main")).render(<Canvas dpr={1} camera={{fov:43}}>
        <color attach="background" args={["#82939e"]}/><hemisphereLight intensity={2.1}/>
        <directionalLight position={[-3,4,-1]} intensity={2.6}/><Demo/>
      </Canvas>);
    `},bundle:true,jsx:"automatic",write:false,define:{"process.env.NODE_ENV":'"production"'}
  });
  const browser=await chromium.launch({executablePath:process.env.CHROME,args:["--enable-unsafe-swiftshader"]});
  t.after(()=>browser.close());
  const page=await browser.newPage({viewport:{width:460,height:580}});
  const errors=[];
  page.on("pageerror",e=>{errors.push(e.message);console.error(e.message)});
  page.on("console",m=>{if(m.type()==="error")errors.push(m.text())});
  await page.route("**/*",route=>{
    const path=new URL(route.request().url()).pathname;
    return route.fulfill(path.endsWith(".glb") ? {path:"public"+path} :
      {contentType:"text/html",body:"<style>body{margin:0}main{height:100vh}</style><main></main>"});
  });
  await page.goto("http://player.local");
  await page.addScriptTag({content:result.outputFiles[0].text});
  const heights={};
  for(const mode of ["back","reach","pull","phone","fridge","idle"]){
    await page.evaluate(m=>{
      window.setGame(m==="phone"||m==="fridge"?"charge":"restore");
      window.mode=m;
    },mode);
    await page.waitForFunction(m=>window.ready===m,mode,{timeout:9000});
    await page.waitForTimeout(140);
    heights[mode]=await page.evaluate(()=>window.height);
    if(process.env.PREVIEW)await page.screenshot({path:process.env.PREVIEW+mode+".png"});
  }
  assert.deepEqual(errors,[]);
  assert.ok(heights.reach>heights.pull+.16);
  assert.ok(heights.fridge>heights.phone+.38);
  assert.ok(heights.idle<heights.phone-.1);
});
