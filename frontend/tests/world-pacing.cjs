/* eslint-disable @typescript-eslint/no-require-imports */
const {test}=require("node:test");
const assert=require("node:assert/strict");
const {buildSync}=require("esbuild");
const {nextFrame}=new Function("module",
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
