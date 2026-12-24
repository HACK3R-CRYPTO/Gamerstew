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
import {playMudThrow,playMudLanding} from "./audio";

export default function DirtVolley(){
  const inner=useRef<THREE.Group>(null),outer=useRef<THREE.Group>(null);
  const first=useRef(0),second=useRef(0);
  const westInner=useRef<THREE.Group>(null),westOuter=useRef<THREE.Group>(null);
  const westFirst=useRef(0),westSecond=useRef(0);
  const timerRing=useRef<THREE.Mesh>(null);
  const target=useRef<THREE.Group>(null),ball=useRef<THREE.Mesh>(null);
  const spray=useRef<THREE.InstancedMesh>(null);
  const state=useRef({round:-1,start:0,next:0,lane:0,side:1,x:0,z:0,last:0,splash:-1,released:false,hit:false});
  const origin=useMemo(()=>new THREE.Vector3(),[]);
  const matrix=useMemo(()=>new THREE.Matrix4(),[]);
  useEffect(()=>()=>{mudAim.active=false;},[]);
  useFrame(()=>{
    const ring=target.current,clod=ball.current,drops=spray.current;
    if(!inner.current||!outer.current||!westInner.current||!westOuter.current||!ring||!clod||!drops)return;
    const s=state.current,game=useRestoreStore.getState(),now=crossingClock.seconds;
    const p=wc.playerPos;
    if(s.round!==restoreRound){
      Object.assign(s,{round:restoreRound,next:0,lane:0,x:p.x,z:p.z,last:now,splash:-1});
      first.current=second.current=0;
    }
    clod.visible=ring.visible=drops.visible=mudAim.active=false;
    first.current=second.current=westFirst.current=westSecond.current=0;
    if(game.mode!=="playing"||game.hold)return;
    const lane=aisle(p.x);
    const vulnerable=wc.stun<=0 && wc.invuln<=0 && !wc.react && timing.activeIdx==null;
    if(!s.lane && lane && vulnerable && now>=s.next){
      s.start=now;s.released=false;s.lane=lane;s.side=Math.sign(p.x);
      s.next=now+3.55;
      useShout.getState().shout("Step out of the circle!","bad");
    }
    // Fixed positions keep the actors visible from the junction. Inactive
    // rigs reuse their last pose and are culled by the camera.
    const a=s.side<0?westInner.current:inner.current;
    const b=s.side<0?westOuter.current:outer.current;
    const elapsed=now-s.start;
    const phase=elapsed<WINDUP?elapsed/WINDUP:1+(elapsed-WINDUP)/FLIGHT;
    if(s.lane===1)(s.side<0?westFirst:first).current=phase;
    if(s.lane===2)(s.side<0?westSecond:second).current=phase;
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
      const lip=streetHeight(x,Math.abs(z)+SPLASH_RADIUS);
      ring.position.set(x,Math.max(ground+.072,lip+.08),z);
      timerRing.current?.scale.setScalar(Math.max(.015,1-elapsed/(WINDUP+FLIGHT)));
      ring.visible=mudAim.active=true;

      if(phase>=1 && phase<2){
        if(!s.released){playMudThrow();s.released=true;}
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
        }
        playMudLanding(s.hit,Math.hypot(x-p.x,z-p.z));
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
  },-.1); // Set the hand pose before both thrower rigs render the release.
  return <>
    <group ref={inner} position={[12.22,.16,6.05]} rotation={[0,Math.PI,0]}><MudThrower phase={first}/></group>
    <group ref={outer} position={[20.18,.16,-6.05]}><MudThrower phase={second}/></group>
    <group ref={westInner} position={[-12.22,.16,6.05]} rotation={[0,Math.PI,0]}><MudThrower phase={westFirst}/></group>
    <group ref={westOuter} position={[-20.18,.16,-6.05]}><MudThrower phase={westSecond}/></group>
    <group ref={target} name="Dirt target" visible={false}>
      <mesh rotation={[-Math.PI/2,0,0]}>
        <ringGeometry args={[SPLASH_RADIUS-.105,SPLASH_RADIUS,32]}/>
        <meshBasicMaterial color="#ff5a28" toneMapped={false}/>
      </mesh>
      <mesh name="Dirt countdown" ref={timerRing} rotation={[-Math.PI/2,0,0]} position={[0,.012,0]}>
        <ringGeometry args={[SPLASH_RADIUS-.2,SPLASH_RADIUS-.11,32]}/>
        <meshBasicMaterial color="#fff9d9" toneMapped={false}/>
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
