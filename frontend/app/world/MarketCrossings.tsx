"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useFrame } from "@react-three/fiber";
import type { Group } from "three";
import MarketCart from "./MarketCart";
import { type CrossingIndex, arrowOffset, cartHint, cartSpeed, cartAt, cartYaw, touchesCart } from "./cartCrossing";
import { mapCarts, worldControls as wc } from "./controls";
import { crossingClock, restoreRound, useRestoreStore } from "./restore";
import { playCollision } from "./audio";
import { HIT_SECONDS } from "./impact";
import { streetHeight } from "./stride";
import { mudAim } from "./mud";
import { useShout } from "./shout";

function Crossing({ index }: {index: CrossingIndex}) {
  const reducedMotion = useMemo(() => window.matchMedia("(prefers-reduced-motion: reduce)"), []);
  const rig = useRef<Group>(null);
  const warning = useRef<Group>(null);
  const timer = useRef({round:-1, skip:false, rolling:false, alerted:false});
  const [moving,setMoving] = useState(false);
  useEffect(()=>()=>{ delete mapCarts[index]; },[index]);

  useFrame(()=>{
    const group=rig.current;
    if (!group || !warning.current) return;
    const game=useRestoreStore.getState();
    const t=timer.current;
    const seconds=crossingClock.seconds;
    const cart=cartAt(seconds,index);
    if (t.round!==restoreRound) {
      t.round=restoreRound;
      // Skip a crossing already in progress when this device finishes
      // loading. Future departures stay synchronised with the round.
      t.skip=seconds>.1 && (cart.warning || cart.moving);
      t.alerted=false;
    }
    if (!cart.warning && !cart.moving) t.skip=false;
    if (t.skip || game.mode!=="playing" || game.hold) {
      group.visible=warning.current.visible=false;
      delete mapCarts[index];
      return;
    }
    mapCarts[index]=cart;
    group.visible=true;
    group.position.set(cart.x,streetHeight(cart.x,cart.z),cart.z);
    group.rotation.y=cartYaw(seconds,index,cart.dir);
    if (cart.moving!==t.rolling) {
      t.rolling=cart.moving;
      setMoving(cart.moving);
    }
    // Painted arrows warn from either approach, even with the porter off screen.
    const lane=warning.current;
    lane.visible=cart.warning || cart.moving;
    lane.position.x=cart.x;
    lane.rotation.y=group.rotation.y;
    lane.position.z=arrowOffset(seconds,cart.dir,reducedMotion.matches);
    const p=wc.playerPos;
    if (!cart.warning && !cart.moving) t.alerted=false;
    const hint=cartHint(cart,p.x,p.z,mudAim.active);
    if (hint && !t.alerted && wc.stun<=0 && !wc.react) {
      t.alerted=true;
      useShout.getState().shout(hint, "bad");
    }
    if (wc.stun>0 || wc.invuln>0 || wc.react || !touchesCart(cart,p.x,p.z)) return;
    // A glancing knock costs time only. Stay on this block, clear of the
    // porter's return path and the two transformers either side of it.
    wc.respawn={x:cart.x+(p.x>cart.x?1.65:-1.65),z:p.z};
    wc.react="hit";
    wc.invuln=HIT_SECONDS+.9;
    wc.stun=HIT_SECONDS;
    wc.shake=.3;
    wc.actionTap=false;
    playCollision();
  });
  return <>
    <group ref={rig} visible={false} name={`Market crossing ${index}`}>
      <MarketCart moving={moving} speed={cartSpeed(index)} express={index>=2}/>
    </group>
    <group ref={warning} visible={false}>
      {[-3,-1,1,3].map(z=> <mesh key={z} rotation={[-Math.PI/2,0,Math.PI]} position={[0,.035,z]}>
        <circleGeometry args={[.4,3,Math.PI/2]}/>
        <meshBasicMaterial color="#ffb542" toneMapped={false}/>
      </mesh>)}
    </group>
  </>;
}

export default function MarketCrossings(){
  return <><Crossing index={0}/><Crossing index={1}/><Crossing index={2}/><Crossing index={3}/></>;
}
