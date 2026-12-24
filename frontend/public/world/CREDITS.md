# 3D asset credits

## Vehicles
- Taxi (public/world/models/taxi-meshy.glb): 3D model reconstructed with Meshy
  (meshy-6, image-to-3D, PBR) from a generated yellow-saloon reference
  (GPT Image 2); textures resized to 1024.
- Taxi, legacy/unused (public/world/models/taxi-model.glb): "Taxi" by Poly by
  Google — CC-BY 3.0. Source: https://poly.pizza/m/40_vZove67z
- Keke napep (public/world/models/keke-meshy.glb): 3D model reconstructed with
  Meshy (meshy-6, image-to-3D, PBR) from a generated keke reference (GPT Image 2);
  decimated + textures resized to 1024.
- Danfo (public/world/models/danfo-meshy.glb): 3D model reconstructed with Meshy
  (meshy-6, image-to-3D, PBR) from a generated danfo reference (GPT Image 2);
  decimated + textures resized to 1024.

## Textures (generated)
- Lagos building facades, danfo/transformer/generator/taxi skins, signwriting decals,
  billboard, canopy, road: generated with Stable Studio (GPT Image 2).
- Asphalt/concrete PBR: ambientCG (CC0).

## Trees
- Palm tree (public/world/models/palm-tree.glb): "Palm tree" by Poly by Google — CC-BY 3.0.
  Source: https://poly.pizza/m/4m2Tj2QvJjo
- Leafy tree (public/world/models/leaf-tree.glb): "Tree" by Poly by Google — CC-BY 3.0.
  Source: https://poly.pizza/m/6pwiq7hSrHr

## Other low-poly models
- Kenney Car Kit (public/world/kenney): CC0.

## Characters
- Player + pedestrians (public/world/models/player.glb, public/world/models/peds/*.glb):
  Mixamo characters + Walk/Idle/Run animations (Adobe Mixamo, royalty-free). Textures
  resized to 512. Pedestrians share one Walk/Idle clip pair, bound to each character by
  rewriting the Mixamo bone-prefix number to the character's own skeleton.

## Sound effects
- "Comot for road" shout (public/world/audio/comot-for-road.mp3): comedy sound effect
  downloaded from https://innochris.com/comot-for-road-comedy-sound-effect/ (file hosted at
  realmoneystudios.com). Trimmed, mono, loudness-normalised. NO LICENCE IS STATED on the
  source page: confirm usage rights (or replace with our own recording) before a public
  or commercial release.

## Crowd animations (Street Strike)

`models/anim/cheer-happy.glb`, `cheer-excited.glb`, `cheer-rally.glb`, `clap.glb`, `clap-standing.glb`: Mixamo (Adobe) clips, converted from FBX with fbx2gltf.
`models/anim/boo-rejected.glb`, `boo-badshot.glb`, `sad-idle.glb` and characters `peds/ch06.glb`, `ch21.glb`, `ch22.glb`, `ch46.glb`, `prisoner.glb`: Mixamo (Adobe), converted with fbx2gltf and reduced with glTF-Transform.
`models/anim/idle-standard.glb`, `idle-look.glb`, `idle-wait.glb`, `idle-heavy.glb`, `idle-heavy2.glb` and character `peds/ch20.glb`: Mixamo (Adobe).

## Street Strike crowd sound

- `public/bowling/audio/crowd-cheer.mp3`, `crowd-yeah.mp3`: cut from "Clapping hurray" by starlite, public domain, via Wikimedia Commons.
- `public/bowling/audio/crowd-clap.mp3`: cut from "applause-2" by Sandermotions, CC0, via Wikimedia Commons.
- `public/bowling/audio/glass-1..6.mp3`: cut from "Binging Glass" by hugh, public domain, via Wikimedia Commons.
- `public/bowling/audio/night.mp3`: cut from "Country night noise", public domain, via Wikimedia Commons.
- `public/bowling/audio/music.mp3`: "Funk Game Loop" by Kevin MacLeod (incompetech.com), licensed under Creative Commons Attribution 4.0 (https://creativecommons.org/licenses/by/4.0/). Re-encoded and levelled. THIS LICENCE REQUIRES CREDIT: keep this line, and show the credit somewhere players can reach before a public launch.

## Pets (public/pets)
- The five pet stages (egg, baby, teen, crystal, king) are built and rendered in Blender from the terminal by `frontend/tools/blender/build_pets.py`, then trimmed, centred and given a soft shadow by `finish_pets.py`. Our own geometry and materials; no outside assets.

## Street detail update
- Roadside generator model created in Blender. Rebuild from the frontend folder with `blender -b --factory-startup -P tools/generator.py`. The cloud and asphalt textures are original procedural materials.
- Breaker switch, generator motor and gutter impact effects created with OpenAI Sound. The motor loop uses a 250 ms crossfade.
- Original Blender lineworker pack, safety helmet and transformer. Rebuild with Blender in background mode using `tools/linepack.py`, `tools/hardhat.py` and `tools/transformer.py` from the frontend folder. The charging kiosk is the station asset in `tools/blender/build_devices.py`.
- Socket insertion, transformer surge and shoe impact effects created with OpenAI Sound. Playback follows the device, switch and gait state.
- The quiet market and road ambience in `audio/market.mp3` was created with OpenAI Sound and looped with a half-second crossfade. The painted shop signs and shutter murals share an original canvas texture.
- Traffic impact, electrical arc and tyre kerb contact effects in `bump.mp3`, `arc.mp3` and `rubber.mp3` were created with OpenAI Sound.
- Lagos taxi, keke, okada and danfo models use the repository Blender scripts in `tools/blender` at the repository root. The posed vehicle occupants, flight geometry, market tables and cart bodies are procedural. Porters reuse the existing pedestrian rigs and walk clip.
- The Oshodi garage intro in `audio/oshodi.mp3` is a new spoken call made with OpenAI Sound. The original road ambience plays separately.
- The short throw and landing effects in `audio/mud-throw.mp3` and `audio/mud-splat.mp3` were created with OpenAI Sound.
