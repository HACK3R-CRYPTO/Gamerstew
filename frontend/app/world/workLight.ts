import type { MeshStandardMaterial } from "three";
import { worldControls } from "./controls";

// Keep the player and equipment readable in a blackout without lighting the
// whole street. A soft cool bounce preserves the original cloth and skin maps.
const fill = { get value() { return .30 * (1 - worldControls.lit); } };
export function workerLight(material: MeshStandardMaterial) {
  material.onBeforeCompile = shader => {
    shader.uniforms.uWorkerFill = fill;
    shader.fragmentShader = "uniform float uWorkerFill;\n" + shader.fragmentShader.replace(
      "#include <opaque_fragment>",
      `float edge = 1.0 - clamp(dot(normalize(vViewPosition), normal), 0.0, 1.0);
       outgoingLight += diffuseColor.rgb * vec3(.80, .92, 1.) * uWorkerFill;
       outgoingLight += vec3(.21, .16, .105) * edge * edge * edge;
       #include <opaque_fragment>`
    );
  };
  material.needsUpdate = true;
}
