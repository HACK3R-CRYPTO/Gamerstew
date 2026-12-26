# 3D game and reward UI checks

Run these from the frontend directory with Node, esbuild, Playwright and Chromium available. To keep browser tools outside the app dependency tree, use a temporary prefix.

```sh
tools_dir=$(mktemp -d)
npm install --prefix "$tools_dir" esbuild playwright
"$tools_dir/node_modules/.bin/playwright" install chromium
NODE_PATH="$tools_dir/node_modules" node --test tests/*.cjs
```

Set CHROME to a local Chromium executable to use an existing browser. Set PREVIEW to an output path prefix such as /tmp/road to save screenshots.

The tests bundle the React components in memory. They simulate API responses, wallet actions, verification and navigation. No keys, live payouts or running servers are needed.


The game tests exercise frame scheduling, mobile controls, rendering, spatial audio and interruption handling. The scene test uses Chromium software WebGL. It is a correctness check, not a device frame-rate benchmark. Set PREVIEW to capture the street, shopfronts, blackout, generator and rewards views.

### Simon Memory

Run the Simon browser check against a local development server with the guest pattern harness enabled. Set `SIMON_TEST_ORIGIN=http://localhost:3000` and run `node --test tests/simon-core.cjs` with the browser setup above. Set `SIMON_VIDEO` to a capture directory to record the run and check the PNG download fallback.

To rebuild the machine from the frontend folder, run the following commands with Blender and the browser setup above.

```sh
blender -b --factory-startup -P ../tools/blender/simon_core.py
node scripts/render-simon.cjs
```

Three.js renders the Blender GLB on demand. The six WebP states provide a fallback while loading and on constrained devices.
