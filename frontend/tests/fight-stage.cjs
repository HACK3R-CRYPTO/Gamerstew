/* eslint-disable @typescript-eslint/no-require-imports */
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { chromium } = require("playwright");
const esbuild = require("esbuild");

test("Challenge AI renders both animated fighters and resolves all three moves on a phone and desktop", async t => {
  const result = await esbuild.build({
    stdin: {resolveDir:process.cwd(),loader:"jsx",contents:`
      import {createRoot} from 'react-dom/client';
      import {flushSync} from 'react-dom';
      import {Clock, Scene, Vector3} from 'three';
      import Stage from './components/FightStage3D';
      const root = createRoot(document.querySelector('main'));
      // Drive WebGL time independently of software-renderer frame rates.
      let steps = 0;
      Clock.prototype.getDelta = function(){
        const dt = steps > 0 ? 1/30 : 0;
        this.elapsedTime += dt;
        if(steps>0) steps--;
        return dt;
      };
      Scene.prototype.onAfterRender = function(gl, scene, camera){
        const positions=["player-fighter","ai-fighter"].map(name=>this.getObjectByName(name)?.position.x);
        const feet = [];
        const xs = new Set();
        this.traverseVisible(o=>{
          if(o.isBone && /Foot$/.test(o.name)) feet.push(o.getWorldPosition(new Vector3()).y);
          if(o.isSkinnedMesh) xs.add(Math.sign(o.getWorldPosition(new Vector3()).x));
        });
        window.frame = {feet,positions,fighters:xs.size,calls:gl.info.render.calls,steps, count:(window.frame?.count||0)+1};
      };
      window.show = ({beat,result=null,playerMove=null,aiMove=null,matchOver=null,danger=false,frames=3})=>{
        steps = frames;
        flushSync(()=>root.render(<Stage {...{beat,result,playerMove,aiMove,matchOver,danger}} moveArt={[]} playerColor="#3de99f"/>));
        return window.frame?.count||0;
      };
      window.show({beat:"armed"});
    `},bundle:true,jsx:"automatic",write:false,define:{"process.env.NODE_ENV":'"production"'}
  });
  const browser = await chromium.launch({executablePath:process.env.CHROME,args:["--enable-unsafe-swiftshader"]});
  t.after(()=>browser.close());
  const page = await browser.newPage({viewport:{width:760,height:390}});
  const errors=[];
  page.on("pageerror",e=>errors.push(e.message));
  page.on("console",m=>{if(m.type()==="error")errors.push(m.text())});
  await page.route("**/*", route=>{
    const path=new URL(route.request().url()).pathname;
    return route.fulfill(path === "/" ? {
      contentType:"text/html",body:"<style>body{margin:0;background:linear-gradient(#08022080,#08022026,#0a04228c),url(/games/challenge-arena.webp) center 72%/cover no-repeat}main{height:100vh}</style><main></main>"
    } : {path:"public"+path});
  });
  await page.goto("https://test.local");
  await page.addScriptTag({content:result.outputFiles[0].text});
  const beat = async (props, shot) => {
    const before=await page.evaluate(p=>window.show(p),props);
    await page.waitForFunction(n=>window.frame?.count>n && !window.frame.steps && window.frame.fighters>=2,before,{timeout:14000})
      .catch(async e=>{throw Error(JSON.stringify({errors,frame:await page.evaluate(()=>window.frame),message:e.message}))});
    if(shot && process.env.PREVIEW) await page.screenshot({path:process.env.PREVIEW+"-"+shot+".png"});
    return page.evaluate(()=>window.frame);
  };
  for(const width of [760,328]){
    await page.setViewportSize({width,height:390});
    const idle=await beat({beat:"armed"},"ready"+width);
    assert(idle.calls>0);
    const stance=await beat({beat:"armed", frames:12});
    assert.equal(stance.feet.length,4);
    assert(stance.feet.every(y=>y>-.04 && y<.22), "guard pose must not accumulate and lift the feet: "+stance.feet);
    for(const [playerMove,aiMove,result] of [[0,2,"win"],[0,1,"loss"],[2,2,"tie"],[2,1,"win"]]){
      await beat({beat:"shaking"});
      const props={beat:"impact",playerMove,aiMove,result,matchOver:playerMove===2 && result==="win" ? "win" : null};
      const tag = playerMove===2 && result==="win" ? "snip" : result;
      const impact=await beat({...props,frames:9},tag+width);
      assert(impact.calls>idle.calls,"moves should be visible on impact");
      // A paper wrap lands later than the rock strike. At .67s only the latter recoils.
      const early=await beat({...props,frames:11},tag+"-contact"+width);
      if(result==="win") assert(early.positions[1]>idle.positions[1]+.1);
      if(result==="loss"){
        assert(Math.abs(early.positions[0]-idle.positions[0])<.05);
        const wrap=await beat({...props,frames:11},"wrap"+width);
        assert(wrap.positions[0]<idle.positions[0]-.1);
      }
      const reset=await beat({beat:"armed",frames:6});
      assert.equal(reset.calls,idle.calls);
    }
  }
  assert.deepEqual(errors,[]);
});
