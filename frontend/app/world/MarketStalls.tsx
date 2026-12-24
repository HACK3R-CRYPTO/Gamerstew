"use client";

import { useMemo } from "react";
import * as THREE from "three";
import { marketRows } from "./district";
import { paintedParts } from "./StreetLamps";
import MarketMud from "./MarketMud";

// Low market tables keep the timing lanes visible over the produce. All
// four rows, including their end markers, share one vertex-painted draw.
function rows(){
  const {add,box,post,finish}=paintedParts();
  for(const {x,gap} of marketRows){
    const indigo=x>0?"#214989":"#137263";
    const trim=gap>0?"#ffad24":"#ef623a";
    const wood="#975833";
    const cream="#fff0ce";
    for(let i=-1;i<6;i++){
      const z=-gap*(i*1.1-.24);
      const floor=i>=5?.16:0;
      const y=.64+floor;
      for(const sign of [-1,1]){
        for(const end of [-1,1]) box(x+.415*sign,y/2,z+.44*end,.065,y,.065,wood);
        box(x+.45*sign,y-.15,z,.04,.32,1.075,indigo);
        for(let n=-1;n<2;n++)
          add(new THREE.BoxGeometry(.045,.14,.14).rotateX(.785),n===0?cream:trim,x+.46*sign,y-.15,z+.32*n);
        box(x,y-.14,z+.49*sign,.9,.28,.065,wood);
      }
      box(x,y,z,1,.08,1.1,"#ba8054");
      if(i===-1){
        // High-contrast tape across the open end marks the path around the row.
        for(let j=-2;j<=2;j++)
          box(x+j*.18,.38,z+gap*.54,.18,.38,.025,j%2?cream:trim);
      }
      if(i%3===0){
        for(const a of [-1,1]) for(const b of [-1,1]){
          const cx=x+.22*a,cz=z+.245*b;
          post(cx,y+.115,cz,.156,.16,"#be8c4a",.213);
          post(cx,y+.21,cz,.22,.044,"#e7ba75");
          add(new THREE.SphereGeometry(.18,8,5).scale(1,.54,1),
            a===b?"#f6e0aa":trim,cx,y+.22,cz);
        }
      }else if(i%3===1){
        // Piles of folded cloth with narrow contrasting borders.
        for(const a of [-1,1]) for(let n=0;n<5;n++){
          const cx=x+.225*a+.013*Math.sin(n);
          box(cx,y+.078+.073*n,z,.43,.071,.91,[trim,indigo,cream,"#c44b72"][(n+(a+1))%4]);
          box(cx,y+.078+.073*n,z-.29,.436,.073,.048,cream);
        }
      }else{
        for(const a of [-1,0,1])for(const b of [-1,0,1]){
          add(new THREE.SphereGeometry(.155,8,5).scale(.9,1.14,.97),
            (a+b)%2?"#568345":"#91ad46",x+.29*a,y+.21,z+.31*b);
        }
      }
    }
    if(Math.abs(x)<8) continue;
    // Canopies stay beside the shopfronts so the camera can see the route.
    const back=-gap*6.8;
    for(const side of [-1,1])post(x+side*1.21,1.43,back,.038,2.56,"#696154");
    for(let panel=-4;panel<=4;panel++){
      const color=panel%2?indigo:cream;
      add(new THREE.BoxGeometry(.33,.055,2.28).rotateX(gap*.21),color,x+panel*.33,2.74,back);
      box(x+panel*.33,2.4,back+gap*1.11,.33,.215,.05,color);
    }
    box(x,.61,back,2.34,.9,.76,indigo);
    box(x,1.08,back,2.43,.07,.83,wood);
    for(let n=-4;n<=4;n++)post(x+n*.24,1.33,back,.111,.44,[cream,trim,"#c3483a"][(n+4)%3]);
  }
  return finish();
}

export default function MarketStalls(){
  const geometry=useMemo(()=>rows(),[]);
  return <><MarketMud/><mesh name="Market tables" geometry={geometry} receiveShadow>
    <meshStandardMaterial vertexColors roughness={.87}/>
  </mesh></>;
}
