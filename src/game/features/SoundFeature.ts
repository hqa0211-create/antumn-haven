import type { PlayerController } from '../../actors/player/PlayerController';
import type { PlayerModel } from '../../actors/player/PlayerModel';
import { Ambience } from '../../audio/Ambience';
import type { AudioManager } from '../../audio/AudioManager';
import { Music } from '../../audio/Music';
import { distanceToPolyline, smoothstep } from '../../core/math';
import type { CollisionWorld } from '../../world/collision';
import { GLADE_POND, RIVER } from '../../world/layout/valley';
import type { Heightfield } from '../../world/terrain/heightfield';
import { lakeEllipse } from '../../world/terrain/heightfield';
import { forestDensity, inFarm, pathInfluence } from '../../world/terrain/surface';

export interface SoundDeps {
  readonly audio: AudioManager;
  readonly collision: CollisionWorld;
  readonly heightfield: Heightfield;
  readonly player: PlayerController;
  readonly model: PlayerModel;
}

/**
 * The game's music and soundscape: background music (day and night moods), ambience that
 * follows where the player is (river, lake, forest, time of day) and footsteps that match the
 * ground underfoot.
 */
export class SoundFeature {
  readonly music = new Music();
  readonly ambience = new Ambience();
  private lastSteps = 0;
  private timer = 0;

  constructor(private readonly d: SoundDeps) {
    d.audio.attach(this.music, 'music');
    d.audio.attach(this.ambience, 'ambience');
    this.lastSteps = d.model.steps;
  }

  /**
   * @param daylight 0 (night) .. 1 (day)
   * @param nightMusic true for the evening/night music mood
   */
  update(dt: number, daylight: number, nightMusic: boolean): void {
    const { player, model, audio } = this.d;
    if (model.steps !== this.lastSteps) {
      this.lastSteps = model.steps;
      const run = player.speed > 4.6;
      audio.play(this.surface(player.x, player.z), run ? 1 : 0.75);
    }
    this.timer -= dt;
    if (this.timer > 0) return;
    this.timer = 0.25;
    const { x, z } = player;
    const riverEdge = distanceToPolyline(x, z, RIVER.points) - RIVER.halfWidth;
    const pond = Math.hypot(x - GLADE_POND.x, z - GLADE_POND.z) - GLADE_POND.radius;
    this.ambience.setParams({
      daylight,
      river: 1 - smoothstep(0, 18, riverEdge),
      lake: Math.max(1 - smoothstep(0.7, 1.3, lakeEllipse(x, z)), 1 - smoothstep(0, 9, pond)),
      forest: smoothstep(0.3, 0.85, forestDensity(x, z)),
    });
    this.music.setNight(nightMusic);
  }

  /** What the player is walking on. */
  private surface(x: number, z: number): 'stepGrass' | 'stepDirt' | 'stepWood' {
    if (this.d.collision.groundHeight(x, z) > this.d.heightfield.sample(x, z) + 0.05)
      return 'stepWood';
    const path = pathInfluence(x, z);
    if (path.road > 0.5 || path.trail > 0.6 || inFarm(x, z)) return 'stepDirt';
    return 'stepGrass';
  }
}
