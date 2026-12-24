/* eslint-disable @typescript-eslint/no-require-imports */
const {test}=require("node:test");
const assert=require("node:assert/strict");
const {buildSync}=require("esbuild");
const {nextFrame,autoCeiling,resolutionGovernor}=new Function("module",
  buildSync({entryPoints:["app/world/pacing.ts"],format:"cjs",write:false}).outputFiles[0].text+
  ";return module.exports;")({});
test("governor holds target on 60/90/120/144 Hz and resumes without bursts",()=>{
  for(const hz of [60,90,120,144]) for(const rate of [30,60]){
    let deadline=0, count=0;
    for(let i=0;i<hz*10;i++){
      const t=i*1000/hz;
      if(t+.75<deadline)continue;
      count++;
      deadline=nextFrame(deadline,t,rate);
    }
    assert.equal(count,rate*10);
    assert.equal(nextFrame(deadline,90000,rate),90000+1000/rate);
  }
});

const {stride,streetHeight}=new Function("module",
  buildSync({entryPoints:["app/world/stride.ts"],format:"cjs",write:false}).outputFiles[0].text+
  ";return module.exports;")({});
test("analog walk, run, blocked feet, kerbs and flat junctions",async()=>{
  const {AnimationClip,AnimationMixer,Object3D}=await import("three");
  const mixer=new AnimationMixer(new Object3D());
  const clips=["Idle","Walk","Run"].map(name=>mixer.clipAction(new AnimationClip(name,1,[])));
  const feet={half:0,x:0,z:0},p={x:0,z:0},sounds=[];
  let gait="Idle";
  function step(speed){
    gait=stride(speed,gait,feet,p,(fast,right)=>sounds.push([fast,right]),...clips);
    return gait;
  }
  assert.equal(step(1.55),"Walk");
  mixer.update(.54);p.x=.77;step(1.55);
  assert.deepEqual(sounds,[[false,true]]);
  assert.equal(step(3.5),"Run");
  mixer.update(.72);step(3.5);
  assert.equal(sounds.length,1);
  assert.equal(step(2.1),"Run");
  assert.equal(step(1.85),"Walk");
  assert.equal(step(0),"Idle");
  assert.equal(streetHeight(-5,20),.16);
  assert.equal(streetHeight(5,0),0);
  assert.equal(streetHeight(3,8),0);
  assert.ok(streetHeight(-4.35,10)<streetHeight(-4.58,10));
});

test("Auto spends spare pixels on compact phones and bounds larger screens",()=>{
  const mobile = (w,h)=>autoCeiling(w,h,true);
  assert.equal(mobile(390,844),1.875);
  assert.equal(mobile(844,390),1.875);
  assert.equal(mobile(1024,1366),1);
  assert.equal(autoCeiling(1920,1080,false),1.375);
  assert.equal(autoCeiling(3840,2160,false),1);
  for (const [w,h] of [[360,800],[390,844],[430,932],[820,1180],[1024,1366]]) {
    const area = w*h;
    assert.ok(area * mobile(w,h)**2 <= Math.max(area,1_200_000));
  }
});

test("Auto requires six seconds of headroom, rolls back a slow sharpness probe and avoids oscillation",()=>{
  const phone = resolutionGovernor(60,1.5,1,1.875,3,true,true);
  const feed = (n, measured) => { for(let i=0;i<n;i++) phone.sample(measured,1000/measured); };
  feed(2,60);
  assert.equal(phone.dpr,1.5);
  feed(1,60);
  assert.equal(phone.dpr,1.75);
  feed(3,60);
  assert.equal(phone.dpr,1.875);
  assert.equal(phone.sample(45,22),false);
  assert.equal(phone.dpr,1.5);
  feed(12,60);
  assert.equal(phone.dpr,1.75);
  feed(1,49);
  feed(12,60);
  assert.equal(phone.dpr,1.5);
  feed(6,32);
  assert.deepEqual([phone.rate,phone.dpr],[30,1]);
});

test("Auto prioritises frame rate, respects physical resolution and preserves Smooth and Sharp",()=>{
  const mid = resolutionGovernor(30,1.25,1,2,3,true,true);
  const smooth = resolutionGovernor(30,1.25,1,2,3,true,false);
  const sharp = resolutionGovernor(60,2,1.5,1,3,true,false);
  const laptop = resolutionGovernor(60,1.75,1.25,2,1,false,true);
  for(const g of [mid,smooth,sharp,laptop]) for(let i=0;i<3;i++) g.sample(g.rate,16.67);
  assert.deepEqual([mid.rate,mid.dpr],[60,1.25]);
  assert.deepEqual([smooth.rate,smooth.dpr],[30,1.25]);
  assert.equal(sharp.dpr,2);
  assert.equal(laptop.dpr,1);
});
