/* eslint-disable @typescript-eslint/no-require-imports */
const {test}=require("node:test");
const assert=require("node:assert/strict");
const {buildSync}=require("esbuild");
const api=new Function("module",buildSync({
  stdin:{resolveDir:process.cwd(),contents:`
    export * from './app/world/district';
    export {POWER_POINTS, ENTRY_X, ENTRY_Z} from './app/world/restore';
  `},bundle:true,format:"cjs",write:false
}).outputFiles[0].text+";return module.exports;")({});
const {POWER_POINTS,EDGE,clearBoom,route,separateCabinets,restrictToStreet}=api;
test("all breaker pairs route through walkable corridors with a consistent distance",()=>{
  for(const [x,z] of POWER_POINTS)for(const [tx,tz] of POWER_POINTS){
    const w=route(x,z,tx,tz);
    const last=route(w.x,w.z,tx,tz);
    assert.deepEqual([last.x,last.z],[tx,tz]);
    assert.ok(Math.abs(w.distance-Math.hypot(x-w.x,z-w.z)-last.distance)<1e-6);
    for(const [a,b] of [[x,z],[tx,tz]]) for(let i=0;i<=100;i++){
      const px=w.x+(a-w.x)*i/100,pz=w.z+(b-w.z)*i/100;
      assert.ok(Math.min(Math.abs(px),Math.abs(pz))<=EDGE);
    }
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
