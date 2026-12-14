# src/assets

(Phase 1) AssetManager: ref-counted loading and disposal of models (glTF + meshopt), textures (KTX2) and audio. Procedural placeholder models live behind the same API so real assets can replace them without touching gameplay code.

Runtime game files go in `public/game-assets/` (models/, textures/, audio/) — **not**
`public/assets/`, because Vite's own content-hashed bundles are served from `/assets/` with
immutable year-long caching (see `vercel.json`).
