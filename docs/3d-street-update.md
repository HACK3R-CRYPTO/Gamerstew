# GameArena street games

## What players should notice

In **UP NEPA** the street itself shows progress. Compare the warm interiors and shop displays before and after restoring power. Roof tanks, railings, patched walls, shutters and overhead cables break up repeated buildings. A nearby generator can be located by ear. Move toward a breaker and tap when the marker reaches green. The input handler separates a breaker tap from movement and a held item gesture.

In **Street Strike** the tyre stripe, lane dots and arrows form one aiming line. Slide sideways to position the tyre and swipe up to throw. Speed comes from the gesture and a change of direction adds hook. A single diagonal movement ending at release should never count as a curve. Keyboard players can align with the arrows and roll with Space or Enter.

## Rendering and audio

The street uses shared seeded textures, batched architecture and instanced generators. The sky uses depth testing so buildings can hide expensive sky pixels. Reduced settings avoid expensive reflections and postprocessing. The frame scheduler carries timing between display ticks and drops long pauses on resume. This keeps a 90 Hz display from forcing a 60 fps target down to 45 by rounding every interval.

From frontend, regenerate the vertex-painted model with `blender -b --factory-startup -P tools/generator.py`. See [asset credits](../frontend/public/world/CREDITS.md). New effects include the generator loop, breaker switch and tyre landing. Check mute, backgrounding and return with headphones.

## Verification and release checks

Run the [frontend tests](../frontend/tests/README.md). Chromium checks cover dusk, blackout and recovery, interrupted gestures, audio and timing. A production smoke test at 412 × 840 reached the UP NEPA mode picker and rolled a tyre against the CPU. Local requests transferred about 5.0 MiB for UP NEPA and 3.4 MiB for Street Strike at the early sample. External requests were blocked, so these samples exclude online services and later downloads.

Before declaring the performance targets met, record cold-cache total transfer through the first complete round against the 15 MB target. Measure sustained frame times on a midrange phone at medium settings and a laptop at high settings against the 60 fps goal. Repeat gesture, audio and recovery checks in Safari and Firefox. Verify online play and scores with services connected.

## UP NEPA mode checks

The two timed games use the same human rig. Restore adds a helmet and a switch pose with a moving wrist target. Charge Rush uses a two-handed grip for compact items and an overhead lift for heavier appliances. Partial stick input walks, full input runs, and each gait controls its own footfall timing. Keke traffic remains in the street. Vehicle entry is disabled in both rounds and in free roam.

The Blender build scripts are listed in [the credits](../frontend/public/world/CREDITS.md). Run the suite in [the test instructions](../frontend/tests/README.md). The mode integration test uses controlled positions and tap timing with the actual gameplay directors. It checks a missed switch, recovery, a successful throw, pickup, interrupted charging and a subsequent payout. The preview uses staged camera angles. The 2.3 metre interaction radius still allows a successful switch from beyond physical reach. No animation extends the player's arm to cover that distance.

## Restore onboarding and lighting

Restore starts beside the fourth-index breaker at the left kerb. The opening interaction teaches the timing bar before a road crossing. Passing vehicles stay inside the outer shoulder and cannot award dodge points there. The road penalty remains active for players who linger in a live lane.

The map is camera-relative. White marks the player, orange marks traffic, and the gold ring or edge pointer leads to the objective. Distance is in metres. The map gives way to the timing bar when the player is at a switch.

Each breaker controls one lamp. The bulb, pavement glow and optional desktop point light use the same state. Moonlight and emergency sources remain visible during a blackout. Restore tests check a dark start, a miss, a successful switch, and a reset. Charge Rush cuts power to the street lamps during outages.

## Crossroads and recovery

Six transformers sit on the main road. Two more face each side street. The pointer follows a walkable corner while the distance label includes the remaining route. A warning targets one lit breaker within 14 metres and allows 2.6 seconds plus travel at 3.2 metres per second. A warning or trip pauses the six-second final hold. The score formula is unchanged.

A traffic impact sends the player sliding, then kneeling before control returns. The road timer counts stationary time so diagonal crossings no longer cost a life just for taking longer. Moving players remain vulnerable to cars.

The round tests cover 50 random seeds at each of 30 and 60 updates per second. They use assisted timing and look ahead to wait for porters. Road vehicles are tested separately. Test real traffic, hand timing, sustained frame rate and audio on physical phones before making device performance claims.

## Side street crossings

Three rows of market tables alternate across each side street. The minimap marks the blocked sections. The arrow leads around each end. The tables mount independently of the porters so a delayed model download never hides a solid barrier.

Two carts cross each market. The entrance cart gives 1.55 seconds of warning and travels at 3.15 m/s. The outer cart gives 1.8 seconds and travels at 2.6 m/s. After each cart's first two legs the interval between departures drops from twelve to nine seconds. The arrows and map show the crossing direction. A hit costs recovery time and leaves hearts intact.

The crossing clock pauses with the round. Late-loading devices skip active crossings until the next safe cycle. A failed porter asset disables moving carts.

## Street traffic and sky

The four moving vehicle types use Blender-built shells and rotating wheels. The seated figures use cached static poses. Motorcycle lean and steering respond to turns. A twinjet and a flock of seven birds use two draws. Tilt the camera upward along the street for a clearer view. The parked private cars still use the car kit.

## Market runoff, taxi cabin and adaptive detail

Throwers aim briefly at a runner in either market aisle. The ring and map mark the landing point. The aim locks half a second before release, leaving time to sidestep. After a 0.78 second flight the dirt splashes in a 0.92 metre radius. A hit causes a 0.68 second flinch without taking a heart. Mud slows movement by up to 25% at the centre, fading at the rim. After a hit, full traction returns for the recovery window. A short swish marks release and a wet splat marks landing. The fixed ring shows the hit radius while a second ring contracts toward impact. The minimap shows a halo and Dodge! while the player is inside.

The first unmuted interaction when audio is armed plays the new Oshodi call once. The original road recording loops behind the action and yields to foreground calls. A fallback market loop covers an unavailable road file. The cart and dirt tests simulate the moving hazards separately from the guided route simulations.

The taxi now has an open interior mesh with seat cushions, dashboard, steering wheel and trim. Passengers remain seated in static poses.

Auto graphics uses the viewport, display density and observed frame times to adjust render resolution. The pacing tests use synthetic frame timings. Device temperature, input latency and sustained performance still require checks on physical hardware.
