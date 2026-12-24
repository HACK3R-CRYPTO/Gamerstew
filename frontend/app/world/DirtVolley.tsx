"use client";

import {useEffect,useMemo,useRef} from "react";
import {useFrame} from "@react-three/fiber";
import * as THREE from "three";
import MudThrower,{RELEASE} from "./MudThrower";
import {worldControls as wc} from "./controls";
import {crossingClock,restoreRound,timing,useRestoreStore} from "./restore";
import {WINDUP,FLIGHT,FLINCH,SPLASH_RADIUS,aisle,aimPoint,hitsPlayer,mudAim} from "./mud";
import {streetHeight} from "./stride";
import {useShout} from "./shout";
import {playCollision} from "./audio";

export default function DirtVolley(){
  const inner=useRef<THREE.Group>(null),outer=useRef<THREE.Group>(null);
  const first=useRef(0),second=useRef(0);
  const target=useRef<THREE.Group>(null),ball=useRef<THREE.Mesh>(null);
  const spray=useRef<THREE.InstancedMesh>(null);
  const state=useRef({round:-1,start:0,next:0,lane:0,side:1,x:0,z:0,last:0,splash:-1,hit:false});
  const origin=useMemo(()=>new THREE.Vector3(),[]);
  const matrix=useMemo(()=>new THREE.Matrix4(),[]);
  useEffect(()=>()=>{mudAim.active=false;},[]);
  useFrame(()=>{
    const a=inner.current,b=outer.current,ring=target.current,clod=ball.current,drops=spray.current;
    if(!a||!b||!ring||!clod||!drops)return;
    const s=state.current,game=useRestoreStore.getState(),now=crossingClock.seconds;
    const p=wc.playerPos;
    if(s.round!==restoreRound){
      Object.assign(s,{round:restoreRound,next:0,lane:0,x:p.x,z:p.z,last:now,splash:-1});
      first.current=second.current=0;
    }
    clod.visible=ring.visible=drops.visible=mudAim.active=false;
    a.visible=b.visible=false;
    if(game.mode!=="playing"||game.hold)return;
    const lane=aisle(p.x);
    const vulnerable=wc.stun<=0 && wc.invuln<=0 && !wc.react && timing.activeIdx==null;
    if(!s.lane && lane && vulnerable && now>=s.next){
      s.start=now;s.lane=lane;s.side=Math.sign(p.x);
      s.next=now+3.55;
      useShout.getState().shout("Dodge the dirt!","bad");
    }
    // Only the two rigs on the player's side are needed.
    const side=s.lane?s.side:Math.sign(p.x);
    a.visible=b.visible=Math.abs(p.x)>5.6||!!s.lane;
    a.position.set(side*12.22,.16,6.05);
    b.position.set(side*20.18,.16,-6.05);
    if(s.lane!==1)a.rotation.y=Math.PI;
    if(s.lane!==2)b.rotation.y=0;
    const elapsed=now-s.start;
    const phase=elapsed<WINDUP?elapsed/WINDUP:1+(elapsed-WINDUP)/FLIGHT;
    first.current=s.lane===1?phase:0;
    second.current=s.lane===2?phase:0;
    if(s.lane){
      const actor=s.lane===1?a:b;
      // Track briefly during wind-up, then commit. Never chase after release.
      if(elapsed<.32){
        const dt=Math.max(now-s.last,.001);
        const aim=aimPoint(p.x,p.z,(p.x-s.x)/dt,(p.z-s.z)/dt,s.lane);
        mudAim.x=aim.x;mudAim.z=aim.z;
        actor.rotation.y=Math.atan2(aim.x-actor.position.x,aim.z-actor.position.z);
        origin.set(...RELEASE).applyQuaternion(actor.quaternion).add(actor.position);
      }
      const {x,z}=mudAim;
      const ground=streetHeight(x,z);
      ring.position.set(x,ground+.072,z);
      ring.visible=mudAim.active=true;
      ring.rotation.y=elapsed*2.6;
      if(phase>=1 && phase<2){
        const f=phase-1;
        clod.visible=true;
        clod.position.set(origin.x+(x-origin.x)*f,origin.y+(ground+.12-origin.y)*f+
          4.905*FLIGHT*FLIGHT*f*(1-f),origin.z+(z-origin.z)*f);
        clod.rotation.x=f*8;
      }else if(phase>=2){
        s.hit=vulnerable && hitsPlayer(p.x,p.z,x,z);
        if(s.hit){
          mudAim.hitAt=now;
          wc.stun=FLINCH;wc.invuln=1.25;wc.actionTap=false;
          wc.shake=.18;
          playCollision();
        }
        drops.position.set(x,ground+.06,z);
        s.splash=now;
        s.lane=0;
        ring.visible=mudAim.active=false;
      }
    }
    s.x=p.x;s.z=p.z;s.last=now;
    const f=(now-s.splash)/.46;
    if(f>=0 && f<1){
      drops.visible=true;
      for(let i=0;i<drops.count;i++){
        const r=f*(.45+.18*(i%5)),angle=i*2.4;
        const h=(s.hit?5.5:2.5)+.46*(i%4);
        matrix.makeScale(.09*(1-f),.13*(1-f),.09*(1-f));
        matrix.setPosition(Math.cos(angle)*r,h*f*(1-f),Math.sin(angle)*r);
        drops.setMatrixAt(i,matrix);
      }
      drops.instanceMatrix.needsUpdate=true;
    }
  });
  return <>
    <group ref={inner}><MudThrower phase={first}/></group>
    <group ref={outer}><MudThrower phase={second}/></group>
    <group ref={target} name="Dirt target" visible={false}>
      <mesh rotation={[-Math.PI/2,0,0]}>
        <ringGeometry args={[SPLASH_RADIUS-.105,SPLASH_RADIUS,32]}/>
        <meshBasicMaterial color="#ff5a28" toneMapped={false}/>
      </mesh>
      <mesh rotation={[-Math.PI/2,0,0]}>
        <circleGeometry args={[SPLASH_RADIUS-.105,24]}/>
        <meshBasicMaterial color="#ff642c" transparent opacity={.24} depthWrite={false}/>
      </mesh>
    </group>
    <mesh ref={ball} name="Flying dirt" visible={false}>
      <icosahedronGeometry args={[.21,1]}/>
      <meshStandardMaterial color="#88401f" emissive="#371805" flatShading/>
    </mesh>
    <instancedMesh ref={spray} name="Mud spray" args={[undefined,undefined,20]} frustumCulled={false} visible={false}>
      <octahedronGeometry/><meshBasicMaterial color="#b76c32"/>
    </instancedMesh>
  </>;
}
