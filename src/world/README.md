# src/world

The valley: layout data (`layout/`), terrain heightfield and mesh, water, sky and lighting, instanced vegetation with cell culling and LOD, merged props, effects (falling leaves, chimney smoke), zones, and the collision world. Pure modules (layout, heightfield, scatter, collision, zones) never import Three.js and are unit-tested. Later: WorldGrid tile occupancy and chunk streaming for expanded regions.
