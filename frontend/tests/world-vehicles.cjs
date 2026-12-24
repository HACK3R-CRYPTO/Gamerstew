/* eslint-disable @typescript-eslint/no-require-imports */
const {test}=require("node:test");
const {chromium}=require("playwright");
const esbuild=require("esbuild");
const assert=require("node:assert/strict");

test("Lagos traffic renders four moving models",async t=>{
  const {outputFiles}=await esbuild.build({
    stdin:{resolveDir:process.cwd(),loader:"jsx",contents:`
      import * as THREE from "three";
      import {createRoot} from 'react-dom/client';
      import {Canvas,useFrame} from '@react-three/fiber';
      import {DanfoBus,TaxiCar,KekeModel,OkadaBike} from './app/world/LowPolyCar';
      function Probe(){
        useFrame(({scene,camera,gl})=>{
          const i=window.kind??0;
          const x=i*15;
          const shells=scene.getObjectsByProperty("name","Vehicle body");
          if(!shells[i]) return;
          const shell=shells[i];
          const wheels=shell.parent.children.filter(o=>o.name.startsWith("wheel_"));
          const bounds=new THREE.Box3().setFromObject(shell);
          window.vehicle={
            bottom:bounds.min.y,top:bounds.max.y,
            wheels:wheels.length,
            angle:wheels[0]?.quaternion.toArray(),
            draws:shell.parent.children.length,
            glass:shell.parent.children.some(o=>o.material.name==="glass"),
          };
          const d=[6,4.8,3.7,2.8,4.8][i];
          camera.position.set(x+d, d*.57,(window.rear?-1:1)*d*1.13);
          camera.lookAt(x,[1.4,.95,.93,.95,.9][i],0);
          window.count=(window.count||0)+1;
          window.draws=gl.info.render.calls;
        });
        return null;
      }
      createRoot(document.querySelector("main")).render(
        <Canvas dpr={1} camera={{fov:35}}>
          <color attach="background" args={['#a4a5b1']}/>
          <ambientLight intensity={1.7}/>
          <directionalLight position={[5,4,1]} intensity={2}/>
          <DanfoBus variant={20} speed={4}/>
          <group position={[15,0,0]}><TaxiCar seed={4} speed={4}/></group>
          <group position={[30,0,0]}><KekeModel seed={60} speed={4}/></group>
          <group position={[45,0,0]}><OkadaBike seed={3} speed={4}/></group>
          <group position={[60,0,0]}><TaxiCar seed={2} speed={4}/></group>
          <Probe/>
        </Canvas>
      );`},bundle:true,jsx:"automatic",write:false,define:{"process.env.NODE_ENV":'"production"'}
  });
  const browser=await chromium.launch({executablePath:process.env.CHROME,args:["--enable-unsafe-swiftshader"]});
  t.after(()=>browser.close());
  const page=await browser.newPage({viewport:{width:620,height:520}});
  const errors=[];
  page.on("pageerror",e=>errors.push(e.message));
  await page.route("**/*",route=>route.fulfill(route.request().url().includes("/world/")
    ? {path:"public"+new URL(route.request().url()).pathname}
    : {contentType:"text/html",body:"<style>body{margin:0}main{height:100vh}</style><main></main>"}));
  await page.goto("https://test.local");
  await page.addScriptTag({content:outputFiles[0].text});
  for(const kind of [0,1,2,3,4]){
    await page.evaluate(i=>{window.kind=i;window.count=0},kind);
    await page.waitForFunction(()=>window.count>4,null,{timeout:8000});
    const vehicle=await page.evaluate(()=>window.vehicle);
    assert.equal(vehicle.wheels,[4,4,3,2,4][kind]);
    assert.equal(vehicle.glass,kind!==3);
    assert.ok(vehicle.draws<=8);
    assert.ok(vehicle.bottom<.39 && vehicle.bottom>.04,JSON.stringify(vehicle));
    assert.ok(vehicle.top<[3.1,1.8,1.85,2,1.8][kind],JSON.stringify(vehicle));
    await page.waitForFunction(prev=>window.vehicle.angle.some((v,i)=>Math.abs(v-prev[i])>.001),vehicle.angle,{timeout:1500});
    if(process.env.PREVIEW) await page.screenshot({path:process.env.PREVIEW+kind+".png"});
  }
  assert.deepEqual(errors,[]);
});
