"use client";
import { Bloom, EffectComposer, Vignette } from "@react-three/postprocessing";

export default function LaneFX() {
  return (
    <EffectComposer multisampling={0} enableNormalPass={false}>
      <Bloom luminanceThreshold={0.82} luminanceSmoothing={0.2} intensity={0.52} mipmapBlur />
      <Vignette offset={0.3} darkness={0.42} />
    </EffectComposer>
  );
}
