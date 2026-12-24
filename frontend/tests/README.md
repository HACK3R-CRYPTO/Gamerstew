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
