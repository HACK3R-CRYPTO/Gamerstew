/* eslint-disable @typescript-eslint/no-require-imports */
const assert = require("node:assert/strict");
const { test } = require("node:test");
const { chromium } = require("playwright");
const esbuild = require("esbuild");

test("effects decode, respond to mute and pause in the background",async t=>{
  const browser=await chromium.launch({executablePath:process.env.CHROME});
  t.after(()=>browser.close());
  const page=await browser.newPage();
  const errors=[];
  page.on("pageerror",e=>errors.push(e.message));
  await page.route("**/*",route=>{
    const path=new URL(route.request().url()).pathname;
    if(path==="/")return route.fulfill({contentType:"text/html",body:"<button>Play</button>"});
    if(["/world/audio/mud-throw.mp3","/world/audio/mud-splat.mp3","/world/audio/oshodi.mp3","/world/audio/up.mp3","/world/audio/bump.mp3","/world/audio/arc.mp3","/bowling/audio/rubber.mp3","/world/audio/road-ambient.mp3","/world/audio/market.mp3","/world/audio/step.mp3","/world/audio/surge.mp3","/world/audio/plug.mp3","/world/audio/breaker.mp3","/world/audio/generator.mp3","/bowling/audio/landing.mp3"].includes(path))
      return route.fulfill({path:"public"+path});
    return route.abort();
  });
  await page.goto("https://test.local");
  const bundle=esbuild.buildSync({stdin:{resolveDir:process.cwd(),contents:`
    import * as world from './app/world/audio';
    import * as bowl from './app/bowling/sfx';
    window.game={world,bowl};
    window.clips=[];window.contexts=[];window.sources=[];
    const Original=window.AudioContext;
    window.AudioContext=class extends Original{
      constructor(){super();contexts.push(this)}
      createBufferSource(){
        const source=super.createBufferSource();

        sources.push(source);
        return source;
      }
    };
    window.Audio=class extends Audio{constructor(url){super(url);clips.push(this)}};
    document.querySelector('button').onclick=()=>{
      world.setWorldAudioEnabled(true);
      world.armWorldAudio();
      world.playSwitch(); world.playSocket();world.playCollision();world.playMiss(); world.playStep(true,false);
      bowl.armSfx();
    };
  `},bundle:true,write:false});
  await page.addScriptTag({content:bundle.outputFiles[0].text});
  await page.click("button");
  page.setDefaultTimeout(5000);
  await page.waitForFunction(()=>clips.some(a=>a.src.endsWith("/oshodi.mp3")&&a.currentTime>0));
  assert.equal(await page.evaluate(()=>{
    game.world.armWorldAudio();
    return clips.filter(a=>a.src.endsWith("/oshodi.mp3")&&!a.loop).length;
  }),1);
  await page.waitForFunction(()=>window.sources.some(s=>s.buffer?.duration>4));
  await page.waitForFunction(()=>["mud-throw","mud-splat","arc","bump","road-ambient","step","plug","surge","breaker"].every(id=>window.clips.some(a=>a.src.endsWith(id+".mp3")&&a.readyState>=2)));
  await page.waitForFunction(()=>{
    const offset=window.sources.length;
    window.game.bowl.thud();
    window.game.bowl.kerbHit(4);
    return new Set(window.sources.slice(offset).map(s=>s.buffer).filter(Boolean)).size===2;
  });
  await page.waitForFunction(()=>clips.some(a=>a.src.endsWith("road-ambient.mp3")&&a.currentTime>0));
  const mud=await page.evaluate(()=>{
    const {world}=game;
    const sound=name=>clips.find(a=>a.src.endsWith(name+".mp3"));
    world.playMudThrow();
    world.playMudLanding(false,4);
    const near=sound("mud-splat").volume;
    const plays=!sound("mud-throw").paused&&!sound("mud-splat").paused;
    world.playMudLanding(true,0);
    return plays && sound("mud-splat").volume>near;
  });
  assert.ok(mud);
  const road=await page.evaluate(()=>{
    game.world.armWorldAudio();
    const recordings=clips.filter(a=>a.src.endsWith("road-ambient.mp3"));
    const intro=recordings[0];
    return [recordings.length,intro.loop,intro.duration>100,!intro.paused,clips.some(a=>a.src.endsWith("market.mp3"))];
  });
  assert.deepEqual(road,[1,true,true,true,false]);
  await page.evaluate(()=>window.game.world.playNepaUp());
  assert.ok(await page.evaluate(()=>clips.find(a=>a.src.endsWith("/oshodi.mp3")).paused));
  await page.waitForFunction(()=>clips.some(a=>a.src.endsWith("road-ambient.mp3")&&a.muted));
  await page.evaluate(()=>clips.find(a=>a.src.endsWith("/up.mp3")).pause());
  await page.waitForFunction(()=>clips.some(a=>a.src.endsWith("road-ambient.mp3")&&!a.muted));
  const result=await page.evaluate(async()=>{
    const {world,bowl}=window.game;
    world.mixGenerator(1,.7,0);
    world.setWorldAudioMuted(true);
    world.playMudThrow();world.playMudLanding(true,0);
    await new Promise(r=>setTimeout(r,60));
    const silent=clips.every(c=>c.paused)&&contexts[0].state==="suspended";
    world.setWorldAudioMuted(false);
    Object.defineProperty(document,"hidden",{configurable:true,value:true});
    document.dispatchEvent(new Event("visibilitychange"));
    await new Promise(r=>setTimeout(r,100));
    const states=contexts.map(c=>c.state);
    const paused=contexts.every(c=>c.state==="suspended")&&clips.every(c=>c.paused);
    const hidden=world.driverShout()===null&&!world.conductorCall("OSHODI");
    Object.defineProperty(document,"hidden",{configurable:true,value:false});
    document.dispatchEvent(new Event("visibilitychange"));
    const resumed=clips.some(c=>c.src.endsWith("road-ambient.mp3")&&!c.paused);
    world.setWorldAudioEnabled(false);bowl.closeSfx();
    return {silent,paused,states,hidden,resumed,stopped:clips.every(c=>c.paused)};
  });
  assert.deepEqual(result,{silent:true,paused:true,hidden:true,resumed:true,stopped:true,states:["suspended","suspended"]});
  assert.deepEqual(errors,[]);
});
