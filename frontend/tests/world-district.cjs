/* eslint-disable @typescript-eslint/no-require-imports */
const {test}=require("node:test");
const assert=require("node:assert/strict");
const {buildSync}=require("esbuild");
const api=new Function("module",buildSync({
  stdin:{resolveDir:process.cwd(),contents:`
    export * from './app/world/district';
    export * from "./app/world/mud";
    export {POWER_POINTS, ENTRY_X, ENTRY_Z} from './app/world/restore';
  `},bundle:true,format:"cjs",write:false
}).outputFiles[0].text+";return module.exports;")({});
const {POWER_POINTS,EDGE,clearBoom,route,separateCabinets,restrictToStreet}=api;
test("all breaker pairs route through walkable corridors with a consistent distance",()=>{
  for(const [x,z] of POWER_POINTS)for(const [tx,tz] of POWER_POINTS){
    let px=x,pz=z,remaining=route(x,z,tx,tz).distance;
    for(let k=0;k<20 && remaining>1e-6;k++){
      const w=route(px,pz,tx,tz);
      assert.ok(Math.abs(remaining-w.distance)<1e-6);
      for(let i=0;i<=100;i++){
        const u=px+(w.x-px)*i/100,v=pz+(w.z-pz)*i/100;
        assert.ok(Math.min(Math.abs(u),Math.abs(v))<=EDGE);
        assert.equal(api.muddy(u,v),false,JSON.stringify({u,v}));
        for(const row of api.marketRows)
          assert.ok(Math.abs(u-row.x)>=api.rowHalfWidth-1e-6 || v*row.gap>=api.rowTip);
      }
      remaining-=Math.hypot(w.x-px,w.z-pz);
      px=w.x;pz=w.z;
    }
    assert.deepEqual([px,pz],[tx,tz]);
  }
});
test("cabinet faces stop approaching feet but allow tangential movement and safe spawn",()=>{
  const spawn={x:api.ENTRY_X,z:api.ENTRY_Z};
  separateCabinets(spawn,spawn.x,POWER_POINTS);
  assert.deepEqual(spawn,{x:api.ENTRY_X,z:api.ENTRY_Z});
  for(const [x,z] of POWER_POINTS)for(const [a,b] of [[1,0],[-1,0],[0,1],[0,-1]]){
    const p={x:x+a,z:z+b};
    for(let i=0;i<5;i++){
      const old=p.x;
      p.x+=-.3*a+.04*b;
      p.z+=-.3*b+.04*a;
      restrictToStreet(p,old);
      separateCabinets(p,old,POWER_POINTS);
      assert.ok((p.x-x)*a+(p.z-z)*b>.9);
    }
    assert.ok((p.x-x)*b+(p.z-z)*a>.19);
  }
});
test("desktop and mobile camera rays stop before corners and dead ends",()=>{
  for(const i of [-1,1])for(const j of [-1,1]){
    assert.equal(clearBoom(25*i,0,i,0,18),2);
    assert.equal(clearBoom(0,54*j,0,j,18),3);
    assert.ok(clearBoom(5*i,20*j,i,0,10)<2.4);
    assert.equal(clearBoom(9*i,0,-.6*i,.6*j,18),18);
    assert.equal(clearBoom(0,0,.6*i,.6*j,18),12.25);
  }
});

test("neither kerb nor any fixed line can bypass the market",()=>{
  for(const side of [-1,1])for(let z=-5.6;z<=5.61;z+=.1){
    const p={x:side*6,z};
    for(let i=0;i<100;i++){
      const old=p.x;
      p.x+=side*.24;
      restrictToStreet(p,old);
    }
    assert.ok(Math.abs(p.x)<22);
  }
});

test("a single diagonal cannot slip through all three rows or collect both breakers",()=>{
  for(const side of [-1,1])for(let start=-5.6;start<5.61;start+=.2){
    for(let slope=-1;slope<=1;slope+=.025){
      const p={x:side*6,z:start};
      let inner=false,outer=false;
      for(let n=0;n<200;n++){
        const old=p.x;
        p.x+=side*.1;
        p.z+=slope*.1;
        restrictToStreet(p,old);
        separateCabinets(p,old,POWER_POINTS);
        inner ||= Math.hypot(p.x-side*14,p.z-4.3)<2.3;
        outer ||= Math.hypot(p.x-side*22,p.z+4.3)<2.3;
      }
      assert.ok(Math.abs(p.x)<22 && !(inner&&outer),JSON.stringify({start,slope,p,inner,outer}));
    }
  }
});

test("a throw locks in the aisle, rewards sidestepping and leaves the entry safe",()=>{
  assert.equal(api.aisle(api.ENTRY_X),0);
  for(const [x] of POWER_POINTS)assert.equal(api.aisle(x),0);
  for(const {x,z} of api.spills){
    const lane=api.aisle(x);
    assert.ok(lane);
    const aim=api.aimPoint(x,z,3,0,lane);
    assert.equal(api.aisle(aim.x),lane);
    assert.ok(api.hitsPlayer(aim.x,aim.z,aim.x,aim.z));
    assert.ok(!api.hitsPlayer(aim.x,aim.z+1,aim.x,aim.z));
  }
});

test("mud has a soft rim, time to dodge and full traction during recovery",()=>{
  for(const {x,z} of api.spills){
    const grip=api.traction(x,z,0);
    const rim=api.traction(x,z+.9*api.mudRadius,0);
    assert.equal(grip,.75);
    assert.ok(grip<rim && rim<1);
    assert.equal(api.traction(x,z+api.mudRadius+.01,0),1);
    assert.equal(api.traction(x,z,.1),1);
    // Even after a 250ms reaction delay allow for acceleration from rest.
    assert.ok(3.5*grip*(api.FLIGHT-.25-.1)>api.SPLASH_RADIUS);
  }
});
