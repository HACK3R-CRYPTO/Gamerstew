"use client";

import { EffectComposer, Bloom, Vignette, HueSaturation, BrightnessContrast } from "@react-three/postprocessing";

// Isolated into its own lazy chunk so @react-three/postprocessing is never
// downloaded or parsed on mobile devices.
export default function PostFX() {
  return (
    <EffectComposer multisampling={0} enableNormalPass={false}>
      <Bloom luminanceThreshold={0.82} luminanceSmoothing={0.15} intensity={0.55} mipmapBlur />
      <HueSaturation saturation={0.12} />
      <BrightnessContrast brightness={0.01} contrast={0.12} />
      <Vignette offset={0.3} darkness={0.5} />
    </EffectComposer>
  );
}

