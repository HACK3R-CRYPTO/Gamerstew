"use client";

import WindowBlock from "./WindowBlock";
import Batch from "./Batch";
import { flat, WORLD } from "./theme";
import { asphaltMap, roadUV } from "./surfaces";
import { facadeMaterial } from "./facade";

// The timed games share the crossroads. Restore lets players enter both branches.
// Leave the live side streets and their physics to the free-roam map.
export default function Neighbourhood({ roaming }: { roaming: boolean }) {
  const roof = flat("#944832"), rail = flat("#413e42");
  const road = flat(WORLD.road, {map: asphaltMap(), roughness:.87});
  const paving=flat("#b69987",{roughness:.94});
  const paint=flat("#e8dbb4");
  const green=flat("#17735c");
  return (
    <Batch>
      {[-1,1].map(side => (
        <group key={side}>
          {!roaming && (
            <group>
              <mesh position={[side*18.05,0,0]} rotation={[-Math.PI/2,0,0]} material={road} receiveShadow>
                <planeGeometry args={[20,9]} onUpdate={roadUV}/>
              </mesh>
              {[10,14,18,22,26].map(x=>(
                <mesh key={x} position={[side*x,.012,0]} material={paint}>
                  <boxGeometry args={[1.75,.008,.095]}/>
                </mesh>
              ))}
              {[-1,1].map(edge=>(
                <group key={edge}>
                  <mesh position={[side*18,.08,edge*6.25]} material={paving} receiveShadow>
                    <boxGeometry args={[20,.16,3.5]}/>
                  </mesh>
                  {Array.from({length:16},(_,i)=>(
                    <mesh key={i} position={[side*(8.625+1.25*i),.1,edge*4.65]} material={i%2===0?paint:green}>
                      <boxGeometry args={[1.25,.2,.3]}/>
                    </mesh>
                  ))}
                  {[13,22.9].map((x,i)=>(
                    <group key={x} position={[side*x,0,edge*10.6]} rotation={[0,edge===1?Math.PI:0,0]}>
                      <WindowBlock w={9.8} d={5} h={edge*side===1?6+i*3:9-i*3} wi={i+(side+1)*2} awn={edge+1+i} r={.21+.45*i+.07*side} dish={i===0}/>
                    </group>
                  ))}
                </group>
              ))}
              <group position={[side*31,0,0]} rotation={[0,-side*Math.PI/2,0]}>
                <WindowBlock w={16} h={9} d={6} wi={side+3} awn={side+1} r={.5+.25*side}/>
              </group>
            </group>
          )}
          {/* Offset the far row to suggest a bend past the last playable block. */}
          <group position={[0,0,side*60]}>
            <mesh position={[0,0,side*6]} rotation={[-Math.PI/2,0,0]} material={road}>
              <planeGeometry args={[9,12]} onUpdate={roadUV}/>
            </mesh>
            {[-2,-1,0,1,2].map(i=>{
              const h = 6+3*((i+2)%3);
              return (
                <group key={i} position={[i*12+side*3,0,side*(17+Math.abs(i)*1.5)]}>
                  <mesh position={[0,h/2,0]} material={facadeMaterial("#c9b38e",12,h)}>
                    <boxGeometry args={[11.8,h,10]}/>
                  </mesh>
                  <mesh position={[0,h+.18,0]} material={rail}>
                    <boxGeometry args={[12,.36,10.5]}/>
                  </mesh>
                </group>
              );
            })}
          </group>
        </group>
      ))}
    </Batch>
  );
}
