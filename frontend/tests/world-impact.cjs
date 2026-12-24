/* eslint-disable @typescript-eslint/no-require-imports */
const {test} = require("node:test");
const assert = require("node:assert/strict");
const {chromium} = require("playwright");
const {build} = require("esbuild");

test("traffic impact slides, lands, kneels and returns to control in both modes", async t=>{
  const bundle=await build({stdin:{resolveDir:process.cwd(),loader:"jsx",contents:`
    import {createRoot} from 'react-dom/client';
    import {Canvas,useFrame} from '@react-three/fiber';
    import {impactLanding} from './app/world/impact';
    import {NORTH_END,SOUTH_END} from './app/world/district';
    window.boundaries=[impactLanding(-1,-NORTH_END,true).z===-NORTH_END,impactLanding(1,SOUTH_END,true).z===SOUTH_END,
      impactLanding(1,54,false).z===54, impactLanding(-1,-54,false).z===-54];
    import Player from './app/world/Player';
    import {useAppStore} from './app/world/appStore';
    import {worldControls as wc} from './app/world/controls';
    window.__cineActive=true;
    window.__warp=[1.6,8,0];
    useAppStore.setState({mode:"restore"});
    function Probe(){
      useFrame(({scene,camera,setFrameloop,advance,clock})=>{
        const hip=scene.getObjectByName("mixamorig4Hips");
        if(!hip||!scene.getObjectByName("Linepack"))return;
        camera.position.set(2.9,1.25,12.7);
        camera.lookAt(2.9,.97,8.9);
        window.start=(mode)=>{
          setFrameloop('never');
          useAppStore.setState({mode});
          window.__warp=[1.6,8,0];
          wc.input.x=0;
          advance(clock.elapsedTime+.03,true);
          window.__warp=null;
          wc.react="hit";
          wc.respawn=impactLanding(1.6,8,mode==="restore");
          wc.invuln=3;
        };
        window.tick=frames=>{
          for(let i=0;i<frames;i++){
            wc.invuln=Math.max(0,wc.invuln-.05);
            advance(clock.elapsedTime+.05,true);
          }
          let visible=true;
          for(let o=hip;o;o=o.parent)visible&&=o.visible;
          return {x:wc.playerPos.x,z:wc.playerPos.z,hip:hip.matrixWorld.elements[13],stun:wc.stun,yaw:wc.playerYaw,visible};
        };
        window.move=()=>{wc.input.x=1};
      });
      return null;
    }
    createRoot(document.querySelector("main")).render(<Canvas gl={{preserveDrawingBuffer:true}} dpr={1} camera={{fov:43}}>
      <color attach="background" args={["#93a1ac"]}/>
      <hemisphereLight intensity={1.6}/><directionalLight position={[-1,4,3]} intensity={2.1}/>
      <mesh rotation={[-Math.PI/2,0,0]}><planeGeometry args={[80,80]}/><meshStandardMaterial color="#524c50"/></mesh>
      <Player/><Probe/>
    </Canvas>);
  `},bundle:true,write:false,jsx:"automatic",define:{"process.env.NODE_ENV":'"development"'}});
  const browser=await chromium.launch({executablePath:process.env.CHROME,args:["--enable-unsafe-swiftshader"]});
  t.after(()=>browser.close());
  const page=await browser.newPage({viewport:{width:480,height:380}});
  const errors=[];
  page.on("pageerror",e=>{errors.push(e.message);console.error(e.message)});
  await page.route("**/*",route=>{
    const path=new URL(route.request().url()).pathname;
    return route.fulfill(path.endsWith(".glb")?{path:"public"+path}:{contentType:"text/html",body:"<style>body{margin:0}main{height:100vh}</style><main></main>"});
  });
  await page.goto("http://impact.local");
  await page.addScriptTag({content:bundle.outputFiles[0].text});
  await page.waitForFunction(()=>window.tick!==undefined);
  assert.deepEqual(await page.evaluate(()=>window.boundaries),[true,true,true,true]);
  for(const mode of ["restore","charge"]){
    await page.evaluate(m=>window.start(m),mode);
    const landing=mode==="restore"?3.3:3.68;
    const poses=[];
    for(const [i,frames] of [1,4,7,9,5,5,6,8,6].entries()){
      const state=await page.evaluate(n=>window.tick(n),frames);
      assert.equal(state.visible,true);
      poses.push(state);
      if(process.env.PREVIEW&&mode==="restore")await page.screenshot({path:process.env.PREVIEW+"-impact"+i+".png"});
    }
    assert.ok(poses[0].x<1.65);
    assert.ok(poses[1].x>1.65&&poses[1].x<landing);
    assert.equal(poses[2].x,landing);
    assert.ok(Math.abs(poses[2].yaw-Math.PI/2)<.01);
    assert.ok(poses[3].hip<.4);
    assert.ok(poses[5].hip>poses[3].hip&&poses[5].hip<.55);
    assert.ok(poses[6].hip>poses[5].hip&&poses[6].stun>0);
    assert.ok(poses[8].hip>.86&&poses[8].stun===0);
    await page.evaluate(()=>window.move());
    assert.ok((await page.evaluate(()=>window.tick(3))).x>landing);
  }
  assert.deepEqual(errors,[]);
});
