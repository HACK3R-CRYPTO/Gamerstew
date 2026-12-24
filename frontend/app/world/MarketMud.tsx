"use client";

import {useMemo} from "react";
import * as THREE from "three";
import {mudRadius,spills} from "./mud";
import {paintedParts} from "./StreetLamps";

function roadside(){
  const {add,box,post,finish}=paintedParts();
  for(const {x,z,side} of spills){
    // Uneven wet rim, clear reflections and islands of silt above lane paint.
    for(let n=0;n<3;n++){
      const r=mudRadius*[1,.94,.76][n];
      const g=new THREE.CircleGeometry(r,32).rotateX(-Math.PI/2);
      const p=g.attributes.position;
      for(let i=1;i<p.count;i++){
        const scale=1+.055*Math.sin(i*Math.PI/4)+.025*Math.cos(i*5*Math.PI/16);
        p.setXYZ(i,p.getX(i)*scale,0,p.getZ(i)*scale);
      }
      add(g,["#d19a5a","#66452e","#8c633d"][n],x,.025+n*.003,z);
    }
    for(let i=0;i<8;i++){
      const t=i*2.4;
      const radius=i%2?.58:.8;
      box(x+Math.cos(t)*radius,.036,z+Math.sin(t)*radius,.13+.07*(i%3),.003,.025,"#f4d49a");
      post(x+Math.cos(t)*1.2,.024,z+Math.sin(t)*1.2,.055+i%3*.02,.01,"#825434");
    }
    // Crushed water bottles with caps, soggy paper, tomato skins and leaves.
    for(let i=0;i<3;i++){
      const u=x+side*(.69-.59*i),v=z+.57*Math.cos(i*3);
      add(new THREE.CylinderGeometry(.05,.065,.235,7).rotateZ(Math.PI/2),"#85b3c2",u,.09,v);
      add(new THREE.CylinderGeometry(.032,.032,.05,7).rotateZ(Math.PI/2),"#226fa6",u+.13,.09,v);
      add(new THREE.BoxGeometry(.22,.013,.16).rotateY(i+.55),"#ded5ab",u-.34,.044,v+.26);
      add(new THREE.SphereGeometry(.072,7,4).scale(1,.65,1),"#d94b22",u-.27,.081,v-.28);
      add(new THREE.SphereGeometry(.1,6,4).scale(1.4,.1,.52).rotateY(i+1),"#71933a",u+.12,.048,v-.32);
    }
    // Tied refuse sacks sit beyond the walking edge, out of the cart lanes.
    const ax=side*(Math.abs(x)<13?12.65:15.25), az=Math.sign(z)*6.4;
    for(let i=0;i<3;i++){
      const u=ax+(i-1)*.42,v=az+.26*(i%2),h=i===1?.38:.26;
      const plastic=["#2b343d","#414853","#252a35"][i];
      add(new THREE.SphereGeometry(1,8,6).scale(.3,h,.31),plastic,u,.16+h,v);
      post(u,.16+2*h,v,.046,.14,plastic,.117);
      post(u,.135+2*h,v,.068,.03,"#e6bd68");
    }
  }
  return finish();
}

export default function MarketMud(){
  const surface=useMemo(()=>roadside(),[]);
  return <mesh name="Market runoff" geometry={surface}><meshStandardMaterial vertexColors roughness={.42}/></mesh>;
}
