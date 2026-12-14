# src/game

`Game` assembles the world (renderer, terrain, water, vegetation, props, player, camera, input), runs the fixed-timestep loop and exposes state to the Preact UI through signals (`stats`, `zone`, `hasMoved`). It handles quality changes, resize, pausing when hidden and WebGL context loss.
