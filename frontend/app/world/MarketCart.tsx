"use client";

import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { useGLTF } from "@react-three/drei";
import * as THREE from "three";
import { clone } from "three/examples/jsm/utils/SkeletonUtils.js";
import { paintedParts } from "./StreetLamps";

const MODEL = "/world/models/peds/ch06.glb";
const WALK = "/world/models/anim/walk.glb";
const EXPRESS_MODEL = "/world/models/peds/ch20.glb";
type CartProps = {moving:boolean; speed:number; express:boolean};
const RADIUS = .35;
const iron = "#234044", gold = "#ffc552", wood = "#b46933";

function barrow(express:boolean) {
  const paint=express?"#b64221":"#008572";
  const { add, box, finish } = paintedParts();
  box(0,.59,0,1.03,.09,1.48,wood);
  for (const side of [-1,1]) {
    box(side*.35,.475,0,.075,.2,1.46,iron);
    for (const z of [-.71,0,.71]) box(side*.497,.825,z,.062,.48,.064,iron);
    for (const y of [.71,.865,1.01]) {
      box(side*.5,y,0,.05,.112,1.48,y===1.01 ? gold : paint);
      box(0,y,side*.717,.95,.112,.05,y===1.01 ? gold : paint);
    }
    // Welded handle rises behind the load to a wrapped crossbar.
    add(new THREE.BoxGeometry(.045,.8,.045).rotateX(-.52),iron,side*.32,.866,-.816);
    add(new THREE.CylinderGeometry(.032,.032,.18,8).rotateZ(Math.PI/2),gold,side*.22,1.21,-1.015);
    for (const z of [-.68,0,.68]) box(side*.529,1.01,z,.01,.038,.038,iron);
    box(side*.37,.72,.745,.105,.055,.012,"#ffefe1");
  }
  add(new THREE.CylinderGeometry(.022,.022,.72,8).rotateZ(Math.PI/2),iron,0,1.21,-1.015);
  box(0,.82,0,.91,.36,1.38,"#693e22");
  // Shallow pyramids of citrus and tomatoes, topped with stems.
  for (const side of [-1,1]) {
    const colors = express ? ["#96b632","#487b23","#cdce38"] : side===1 ? ["#dc3422","#ed4825","#b92212"] : ["#ffa51a","#eb7a10","#ed9917"];
    for(let layer=0;layer<3;layer++){
      for(let i=0;i<5-layer;i++) for(let j=0;j<4-layer;j++){
        const x=(i-2+.5*layer)*.18, z=side*.35+(j-1.5+.5*layer)*.167;
        const y=1.02+layer*.129;
        add(new THREE.SphereGeometry(.092,7,5),colors[(i+2*j+layer)%3],x,y,z);
        if(layer===2) add(new THREE.ConeGeometry(.037,.035,5),"#44792c",x,y+.091,z);
      }
    }
  }
  return finish();
}

function wheels() {
  const { add, finish } = paintedParts();
  for(const x of [-.565,.565]){
    add(new THREE.TorusGeometry(.297,.053,7,24).rotateY(Math.PI/2),"#24242e",x,0,0);
    add(new THREE.TorusGeometry(.256,.023,5,24).rotateY(Math.PI/2),"#a2b2bc",x,0,0);
    for(let i=0;i<6;i++)
      add(new THREE.BoxGeometry(.022,.51,.016).rotateX(i*Math.PI/6),iron,x,0,0);
    add(new THREE.CylinderGeometry(.067,.067,.115,10).rotateZ(Math.PI/2),gold,x,0,0);
  }
  add(new THREE.CylinderGeometry(.041,.041,1.12,8).rotateZ(Math.PI/2),iron,0,0,0);
  return finish();
}

function Porter({moving,speed,express}:CartProps) {
  const {scene}=useGLTF(express?EXPRESS_MODEL:MODEL);
  const {animations}=useGLTF(WALK);
  const rig=useMemo(()=>{
    const body=clone(scene);
    const walk=animations[0].clone();
    const prefix=body.getObjectByProperty("type","Bone")!.name.replace(/Hips$/,"");
    for(const track of walk.tracks){
      track.name=track.name.replace(/^mixamorig\d+/,prefix);
      if(track.name.endsWith("Hips.position")){
        for(let i=0;i<track.values.length;i+=3) track.values[i]=track.values[i+2]=0;
      }
    }
    const mixer=new THREE.AnimationMixer(body);
    const action=mixer.clipAction(walk);
    const arms=["Left","Right"].map((name,i)=>({
      arm:body.getObjectByName(prefix+name+"Arm")!,
      fore:body.getObjectByName(prefix+name+"ForeArm")!,
      hand:body.getObjectByName(prefix+name+"Hand")!,
      x:i===0?.22:-.22,
    }));
    const goal=new THREE.Vector3(), delta=new THREE.Vector3(), turn=new THREE.Quaternion();
    const up=new THREE.Vector3(0,1,0);
    function aim(bone:THREE.Object3D,x:number,y:number,z:number){
      goal.set(x,y,z);
      body.localToWorld(goal);
      bone.parent!.worldToLocal(goal);
      delta.subVectors(goal,bone.position).normalize();
      turn.setFromUnitVectors(up,delta);
      bone.quaternion.copy(turn);
    }
    function grip(){
      for(const {arm,fore,hand,x} of arms){
        aim(arm,x*1.3,1.25,.08);
        aim(fore,x,1.235,.27);
        aim(hand,x,1.19,.38);
      }
    }
    return {body,mixer,action,grip};
  },[scene,animations]);
  useEffect(()=>{
    rig.action.play();
    rig.mixer.update(0);
    rig.grip();
    return ()=>{rig.action.stop();};
  },[rig]);
  useFrame((_,dt)=>{
    if(!moving) return;
    rig.mixer.update(Math.min(.1,dt)*speed/1.68);
    rig.grip();
  });
  return <primitive object={rig.body} position={[0,0,-1.35]} />;
}

export default function MarketCart({moving,speed,express}:CartProps) {
  const axle=useRef<THREE.Mesh>(null);
  const load=useMemo(()=>barrow(express),[express]);
  const rolling=useMemo(()=>wheels(),[]);
  useFrame((_,dt)=>{
    if(moving && axle.current) axle.current.rotation.x+=Math.min(.1,dt)*speed/RADIUS;
  });
  return (
    <group>
      <mesh geometry={load} castShadow><meshStandardMaterial vertexColors /></mesh>
      <mesh ref={axle} geometry={rolling} position={[0,RADIUS,0]} castShadow><meshStandardMaterial vertexColors /></mesh>
      <Porter moving={moving} speed={speed} express={express} />
    </group>
  );
}

if(typeof window!=="undefined"){
  useGLTF.preload(MODEL);
  useGLTF.preload(EXPRESS_MODEL);
  useGLTF.preload(WALK);
}
