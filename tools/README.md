# tools

Developer scripts that run outside the game (asset pipeline).

- `generate-icons.mjs` — renders `public/icons/icon.svg` into PWA/iPad PNG icons.
  Run: `NODE_PATH=$(npm root -g) node tools/generate-icons.mjs` (needs Playwright + Chromium).

Future: model optimization (gltf-transform), texture compression (KTX2).
