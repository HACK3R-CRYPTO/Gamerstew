"use client";

import * as THREE from "three";
import { passengerGeometry, type Pose } from "./passengerGeometry";

type Vehicle = "danfo" | "keke" | "okada";
type Point = [number, number, number];
const cloth = new THREE.MeshStandardMaterial({ name: "passenger", vertexColors: true, roughness: 0.87 });

function person(name: string, pose: Pose, seed: number, seat: Point) {
  const mesh = new THREE.Mesh(passengerGeometry(pose, seed), cloth);
  mesh.name = name;
  mesh.position.set(...seat);
  return mesh;
}

// Seat centres in the Blender exports, after conversion from Z-up to Y-up.
// The original joined parts have origins in their arms, not on the seats.
function seat(kind: Vehicle, n: number): Point {
  if (kind === "keke") return n < 0 ? [0, 0.7, 0.2] : [n ? 0.3 : -0.3, 0.7, -0.84];
  if (kind === "okada") return [0, 0.91, n < 0 ? -0.1 : -0.66];
  if (n < 1) return [n < 0 ? 0.5 : -0.42, 0.88, 1.42];
  if (n >= 10) return [-0.6 + 0.4 * (n - 10), 0.88, -2.08];
  return [[-0.22, 0.2, 0.62][(n - 1) % 3], 0.88, [0.17, -0.63, -1.41][Math.floor((n - 1) / 3)]];
}

// Keep the driver's name and passenger slots for the existing occupancy
// and ride controls. The vehicle baker includes the figures in its solid draw.
export function replaceOccupants(model: THREE.Object3D, kind: Vehicle, seed = 0) {
  for (const part of [...model.children]) {
    if (!/^(driver|pax_\d+|conductor)$/.test(part.name)) continue;
    const conductor = part.name === "conductor";
    const driver = part.name === "driver";
    const n = driver ? -1 : Number(part.name.slice(4));
    const pose = conductor ? "conductor" : driver ? kind : kind === "okada" ? "pillion" : "passenger";
    const mesh = person(
      part.name,
      pose,
      conductor ? seed + 4 : seed + n + 1,
      conductor ? [-1.12, 1.13, 0.89] : seat(kind, n),
    );
    if (conductor) mesh.rotation.y = -Math.PI / 2;
    if (kind === "danfo" && n > 0) mesh.scale.x = 0.82;
    mesh.visible = part.visible;
    model.remove(part);
    model.add(mesh);
  }
}

export function taxiOccupants(seed = 0) {
  const group = new THREE.Group();
  group.add(
    person("driver", "taxi", seed, [0.36, 0.58, 0.02]),
    person("pax_0", "taxiPassenger", seed + (seed % 4 === 2 ? 3 : 1), [-0.36, 0.58, 0.02]),
  );
  group.scale.y = 0.88;
  group.position.y = 0.58 * (1 - 0.88);
  return group;
}

// Legacy standalone seats use feet as origin and face negative Z.
export default function Occupant({
  position = [0, 0, 0],
  rotation = 0,
  scale = 1,
  char = 0,
}: {
  position?: Point;
  rotation?: number;
  scale?: number;
  char?: number;
}) {
  return (
    <group position={position} rotation={[0, rotation + Math.PI, 0]} scale={scale}>
      <mesh
        position={[0, 0.36, 0]}
        geometry={passengerGeometry("passenger", char)}
        material={cloth}
        dispose={null}
      />
    </group>
  );
}
