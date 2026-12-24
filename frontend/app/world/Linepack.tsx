"use client";
import { workerLight } from "./workLight";

import { Component, Suspense, type ReactNode, useEffect } from "react";
import { useGLTF } from "@react-three/drei";
import * as THREE from "three";
import { useAppStore } from "./appStore";

const pack = { file: "linepack", node: "Linepack", bone: "Spine2", roughness: .79 };
const helmet = { file: "safety-helmet", node: "SafetyHelmet", bone: "Head", roughness: .33 };

// The rig owns each attachment only while its mode is active. The GLTF cache
// owns the shared geometry even after a cosmetic has been taken off.
function Gear({ rig, item }: { rig: THREE.Object3D; item: typeof pack }) {
  const { nodes } = useGLTF(`/world/models/${item.file}.glb`);
  useEffect(() => {
    const bone = rig.getObjectsByProperty("isBone", true).find(o => o.name.endsWith(item.bone));
    const model = nodes[item.node] as THREE.Mesh | undefined;
    if (!bone || !model?.geometry) return;
    const finish = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: item.roughness });
    workerLight(finish);
    const mesh = new THREE.Mesh(model.geometry, finish);
    mesh.name = item.node;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    bone.add(mesh);
    return () => {
      mesh.removeFromParent();
      finish.dispose();
    };
  }, [nodes, rig, item]);
  return null;
}

// The game can still start when a cosmetic model is unavailable.
class PackGuard extends Component<{ children: ReactNode }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  render() { return this.state.failed ? null : this.props.children; }
}

export default function Linepack({ rig }: { rig: THREE.Object3D }) {
  const restoring = useAppStore(state => state.mode === "restore");
  return <>
    <PackGuard><Gear rig={rig} item={pack}/></PackGuard>
    {restoring && <PackGuard>
      <Suspense fallback={null}><Gear rig={rig} item={helmet}/></Suspense>
    </PackGuard>}
  </>;
}
