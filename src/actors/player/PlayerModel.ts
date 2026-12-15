import {
  BoxGeometry,
  type BufferGeometry,
  CapsuleGeometry,
  CircleGeometry,
  ConeGeometry,
  CylinderGeometry,
  GreaterDepth,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshLambertMaterial,
  Object3D,
  SphereGeometry,
  TorusGeometry,
  type Vector3,
} from 'three';
import { clamp, lerp } from '../../core/math';
import { mergeParts, part, type PartTransform } from '../../render/geometry';

/**
 * The player: an original chibi villager in autumn clothes — knit beanie with a pom-pom, red
 * scarf, cream sweater, denim overalls and little boots. Built procedurally as a placeholder
 * until a final rigged character replaces it behind this same class.
 *
 * Each animated body part is one merged, vertex-coloured mesh (8 draw calls for the whole
 * character). A warm silhouette shows the player through trees and roofs that block the view.
 * Animation is procedural: idle breathing, walk and run cycles, follow-through on scarf/pom-pom.
 */

const C = {
  skin: 0xf7d2b6,
  cheek: 0xf29a8f,
  hair: 0x8a3e1f,
  beanie: 0xd9622b,
  beanieRib: 0xb64d20,
  pom: 0xf6ead6,
  scarf: 0xb03030,
  scarfFringe: 0xe8d9b0,
  sweater: 0xf1e3c6,
  overalls: 0x4a6d93,
  boots: 0x5b3a22,
  eye: 0x2a1d17,
  white: 0xffffff,
  button: 0xe2b85a,
  mouth: 0x8a3a2a,
};

type Piece = [
  BufferGeometry,
  number | ((x: number, y: number, z: number) => number),
  PartTransform?,
];

export type PlayerAction =
  'chop' | 'mine' | 'till' | 'water' | 'gather' | 'cast' | 'hookset' | 'hammer';
export type HeldTool = 'axe' | 'pickaxe' | 'hoe' | 'wateringCan' | 'fishingRod' | 'hammer';
/**
 * How the fishing rod is held: carried upright (by the water, ready to cast), held out over the
 * water (line out), or fought with (a fish on; `tension` bends the tip down).
 */
export type FishingPose = 'carry' | 'hold' | 'reel';

const easeOut = (t: number): number => 1 - (1 - t) * (1 - t);
const easeIn = (t: number): number => t * t;
const span = (u: number, a: number, b: number): number => clamp((u - a) / (b - a), 0, 1);

export class PlayerModel {
  readonly root = new Group();
  private readonly body = new Group();
  private readonly head = new Group();
  private readonly armL = new Group();
  private readonly armR = new Group();
  private readonly legL = new Group();
  private readonly legR = new Group();
  private readonly pom = new Group();
  private readonly scarfTail = new Group();
  private readonly tools: Record<HeldTool, Group> = {
    axe: new Group(),
    pickaxe: new Group(),
    hoe: new Group(),
    wateringCan: new Group(),
    fishingRod: new Group(),
    hammer: new Group(),
  };
  /** The rod tip, where the fishing line starts. */
  private readonly rodTip = new Object3D();
  private fishing: FishingPose | null = null;
  private tension = 0;
  /** Rod angle from straight up toward the front (radians), set by poses and actions. */
  private rodAngle = 0;
  private action: { kind: PlayerAction; t: number; duration: number; impact: number } | null = null;
  /** Seconds the tool stays in hand after the last action. */
  private toolTimer = 0;
  /** The tool chosen on the hotbar: carried whenever the hands are free. */
  private held: HeldTool | null = null;
  private readonly material = new MeshLambertMaterial({ vertexColors: true });
  /**
   * Drawn only where something in front hides the player (depth test "greater"). It must be
   * opaque and draw after the world but before the player itself: drawn after the player, it
   * would also show wherever one body part hides another.
   */
  private readonly silhouette = new MeshBasicMaterial({
    color: 0xf0c27e,
    depthFunc: GreaterDepth,
    depthWrite: false,
  });
  private readonly geometries: BufferGeometry[] = [];

  private phase = 0;
  private lastStep = 0;
  /** Counts footsteps (the game plays a sound whenever it changes). */
  steps = 0;
  private time = 0;
  private walkBlend = 0;
  private lean = 0;

  constructor() {
    this.root.name = 'player';
    this.build();
  }

  /** Merges pieces into one mesh (+ its silhouette twin) inside `group`. */
  private add(group: Group, pieces: Piece[]): void {
    const geo = mergeParts(pieces.map(([g, color, t]) => part(g, color, t ?? {})));
    this.geometries.push(geo);
    const mesh = new Mesh(geo, this.material);
    mesh.castShadow = true;
    mesh.renderOrder = 2;
    const ghost = new Mesh(geo, this.silhouette);
    ghost.name = 'silhouette';
    ghost.renderOrder = 1;
    group.add(ghost, mesh);
  }

  private build(): void {
    const { root, body, head } = this;
    root.add(body);

    // Legs (pivot at the hips) with boots.
    for (const [leg, x] of [
      [this.legL, -0.11],
      [this.legR, 0.11],
    ] as const) {
      leg.position.set(x, 0.36, 0);
      body.add(leg);
      this.add(leg, [
        [new CapsuleGeometry(0.075, 0.18, 4, 10), C.overalls, { pos: [0, -0.14, 0] }],
        [
          new CapsuleGeometry(0.085, 0.06, 4, 10),
          C.boots,
          { pos: [0, -0.3, 0.03], scale: [1, 0.8, 1.35] },
        ],
      ]);
    }

    // Torso, overall bib, buttons, scarf wrap.
    this.add(body, [
      [
        new CapsuleGeometry(0.2, 0.14, 6, 14),
        C.sweater,
        { pos: [0, 0.55, 0], scale: [1, 1, 0.85] },
      ],
      [
        new CapsuleGeometry(0.205, 0.05, 6, 14),
        C.overalls,
        { pos: [0, 0.45, 0], scale: [1.01, 1, 0.87] },
      ],
      [new BoxGeometry(0.2, 0.14, 0.05), C.overalls, { pos: [0, 0.6, 0.165] }],
      [new SphereGeometry(0.018, 6, 4), C.button, { pos: [-0.08, 0.66, 0.19] }],
      [new SphereGeometry(0.018, 6, 4), C.button, { pos: [0.08, 0.66, 0.19] }],
      [
        new TorusGeometry(0.15, 0.055, 6, 16),
        C.scarf,
        { pos: [0, 0.75, 0], rot: [Math.PI / 2, 0, 0] },
      ],
    ]);

    // Arms (pivot at the shoulders) with red mittens.
    for (const [arm, x] of [
      [this.armL, -0.24],
      [this.armR, 0.24],
    ] as const) {
      arm.position.set(x, 0.66, 0);
      body.add(arm);
      this.add(arm, [
        [new CapsuleGeometry(0.06, 0.18, 4, 10), C.sweater, { pos: [0, -0.13, 0] }],
        [new SphereGeometry(0.068, 10, 8), C.scarf, { pos: [0, -0.27, 0] }],
      ]);
    }

    // Scarf tail.
    this.scarfTail.position.set(0.09, 0.74, 0.13);
    body.add(this.scarfTail);
    this.add(this.scarfTail, [
      [new BoxGeometry(0.09, 0.24, 0.035), C.scarf, { pos: [0, -0.12, 0] }],
      [new BoxGeometry(0.09, 0.03, 0.04), C.scarfFringe, { pos: [0, -0.22, 0] }],
    ]);

    // Head: big and round, with hair, face, beanie.
    head.position.set(0, 0.98, 0);
    body.add(head);
    const face: Piece[] = [
      [new SphereGeometry(0.3, 22, 16), C.skin],
      [
        new SphereGeometry(0.31, 22, 12, 0, Math.PI * 2, 0, Math.PI * 0.62),
        C.hair,
        { pos: [0, 0.02, -0.025], rot: [-0.35, 0, 0] },
      ],
      [
        new SphereGeometry(0.315, 20, 10, 0, Math.PI * 2, 0, Math.PI * 0.45),
        C.beanie,
        { pos: [0, 0.06, -0.01], rot: [-0.18, 0, 0] },
      ],
      [
        new TorusGeometry(0.29, 0.045, 6, 22),
        C.beanieRib,
        { pos: [0, 0.12, 0], rot: [Math.PI / 2 - 0.18, 0, 0] },
      ],
      [
        new TorusGeometry(0.03, 0.009, 4, 10, Math.PI),
        C.mouth,
        { pos: [0, -0.085, 0.28], rot: [0, 0, Math.PI] },
      ],
      [
        new CylinderGeometry(0, 0.05, 0.1, 4),
        0xf2a93b,
        { pos: [0.2, 0.25, 0.12], rot: [0.4, 0, -0.9] },
      ],
    ];
    for (const x of [-0.14, 0, 0.14]) {
      face.push([
        new SphereGeometry(0.07, 8, 6),
        C.hair,
        { pos: [x, 0.16, 0.23], scale: [1.2, 0.7, 0.7] },
      ]);
    }
    for (const x of [-0.105, 0.105]) {
      face.push([
        new SphereGeometry(0.045, 10, 8),
        C.eye,
        { pos: [x, 0, 0.272], scale: [0.85, 1.15, 0.5] },
      ]);
      face.push([new SphereGeometry(0.014, 6, 4), C.white, { pos: [x + 0.014, 0.024, 0.292] }]);
      face.push([
        new CircleGeometry(0.045, 12),
        C.cheek,
        {
          pos: [x * 1.55, -0.07, 0.262],
          rot: [0, Math.atan2(x * 1.55, 0.262), 0],
          scale: [1.2, 0.8, 1],
        },
      ]);
    }
    this.add(head, face);

    this.buildTools();

    this.pom.position.set(0, 0.4, -0.07);
    head.add(this.pom);
    this.add(this.pom, [
      [new SphereGeometry(0.075, 10, 8), C.pom],
      [new ConeGeometry(0.03, 0.06, 6), C.beanieRib, { pos: [0, -0.06, 0] }],
    ]);
  }

  /**
   * Tools hang from the right hand. Handles run down the arm's axis (local -y); heads face
   * local -z, the direction the hand travels during a downward strike.
   */
  private buildTools(): void {
    const wood = 0x9a6a3e;
    for (const tool of Object.values(this.tools)) {
      tool.position.set(0, -0.27, 0);
      // Angled forward a little: clears the ground at rest, meets the target on the strike.
      tool.rotation.x = -0.4;
      tool.visible = false;
      this.armR.add(tool);
    }
    const handle: Piece = [
      new CylinderGeometry(0.024, 0.028, 0.58, 6),
      wood,
      { pos: [0, -0.2, 0] },
    ];
    this.add(this.tools.axe, [
      handle,
      [
        new BoxGeometry(0.045, 0.14, 0.2),
        (_x, _y, z) => (z < -0.075 ? 0xeef1f4 : 0xa9afb8),
        { pos: [0, -0.44, -0.07] },
      ],
      [new BoxGeometry(0.07, 0.09, 0.07), 0x5b5f66, { pos: [0, -0.44, 0.05] }],
    ]);
    this.add(this.tools.hammer, [
      [new CylinderGeometry(0.022, 0.026, 0.42, 6), wood, { pos: [0, -0.14, 0] }],
      [new BoxGeometry(0.08, 0.08, 0.2), 0x6b7078, { pos: [0, -0.36, -0.02] }],
      [
        new CylinderGeometry(0.045, 0.045, 0.04, 8),
        0x8d939b,
        {
          pos: [0, -0.36, -0.13],
          rot: [Math.PI / 2, 0, 0],
        },
      ],
    ]);
    this.add(this.tools.pickaxe, [
      [new CylinderGeometry(0.024, 0.028, 0.58, 6), wood, { pos: [0, -0.2, 0] }],
      [
        new ConeGeometry(0.035, 0.24, 6),
        0x9aa0a8,
        { pos: [0, -0.47, -0.13], rot: [-Math.PI / 2 - 0.25, 0, 0] },
      ],
      [
        new ConeGeometry(0.03, 0.16, 6),
        0x9aa0a8,
        { pos: [0, -0.47, 0.09], rot: [Math.PI / 2 + 0.25, 0, 0] },
      ],
      [new BoxGeometry(0.07, 0.08, 0.08), 0x5b5f66, { pos: [0, -0.47, 0] }],
    ]);
    this.add(this.tools.hoe, [
      [new CylinderGeometry(0.022, 0.026, 0.66, 6), wood, { pos: [0, -0.24, 0] }],
      [new BoxGeometry(0.05, 0.05, 0.08), 0x5b5f66, { pos: [0, -0.55, -0.03] }],
      [
        new BoxGeometry(0.17, 0.025, 0.12),
        (_x, _y, z) => (z < -0.1 ? 0xe2e6ea : 0x9aa0a8),
        { pos: [0, -0.57, -0.11], rot: [0.35, 0, 0] },
      ],
    ]);
    // The fishing rod: cork grip and reel at the hand, a long tapering blank, a red tip. Its angle
    // is set every frame (see `update`), independent of the arm.
    this.add(this.tools.fishingRod, [
      [new CylinderGeometry(0.03, 0.03, 0.22, 6), 0xc9a06a, { pos: [0, 0.02, 0] }],
      [
        new CylinderGeometry(0.045, 0.045, 0.05, 8),
        0x5b5f66,
        { pos: [0.05, -0.08, 0], rot: [0, 0, Math.PI / 2] },
      ],
      [new BoxGeometry(0.02, 0.06, 0.02), 0x8a8f96, { pos: [0.08, -0.1, 0.02] }],
      [new CylinderGeometry(0.009, 0.022, 1.45, 5), 0x6b4a2e, { pos: [0, -0.8, 0] }],
      [new CylinderGeometry(0.006, 0.009, 0.12, 5), 0xd9483a, { pos: [0, -1.56, 0] }],
      [
        new TorusGeometry(0.018, 0.004, 4, 8),
        0xd8d8d8,
        { pos: [0, -0.6, 0.02], rot: [0, Math.PI / 2, 0] },
      ],
      [
        new TorusGeometry(0.013, 0.004, 4, 8),
        0xd8d8d8,
        { pos: [0, -1.05, 0.015], rot: [0, Math.PI / 2, 0] },
      ],
    ]);
    this.rodTip.position.set(0, -1.62, 0);
    this.tools.fishingRod.add(this.rodTip);

    // The watering can hangs from its handle and is kept upright (see `update`).
    const tin = 0x5f8fa8;
    this.tools.wateringCan.rotation.x = 0;
    this.add(this.tools.wateringCan, [
      [new CylinderGeometry(0.085, 0.095, 0.15, 10), tin, { pos: [0, -0.13, 0] }],
      [new CylinderGeometry(0.088, 0.088, 0.02, 10), 0x4a7690, { pos: [0, -0.06, 0] }],
      [new BoxGeometry(0.02, 0.07, 0.02), 0x4a7690, { pos: [0, -0.02, -0.06] }],
      [new BoxGeometry(0.02, 0.07, 0.02), 0x4a7690, { pos: [0, -0.02, 0.06] }],
      [new BoxGeometry(0.02, 0.02, 0.13), 0x4a7690, { pos: [0, 0.01, 0] }],
      [
        new CylinderGeometry(0.014, 0.022, 0.2, 6),
        tin,
        { pos: [0, -0.13, 0.15], rot: [1.0, 0, 0] },
      ],
      [new ConeGeometry(0.035, 0.05, 8), 0x9ec3d6, { pos: [0, -0.06, 0.235], rot: [-2.1, 0, 0] }],
    ]);
  }

  /** Starts a chop/mine swing or a crouching pick-up. `tool` appears in the hand. */
  playAction(kind: PlayerAction, duration: number, impact: number, tool: HeldTool | null): void {
    this.action = { kind, t: 0, duration, impact };
    for (const [id, g] of Object.entries(this.tools)) g.visible = tool === id;
    this.toolTimer = tool ? 3 : 0;
  }

  /** Carries a tool (chosen on the hotbar) when not swinging or fishing; null = empty hands. */
  setHeld(tool: HeldTool | null): void {
    this.held = tool;
  }

  get acting(): boolean {
    return this.action !== null;
  }

  /** Holds (or puts away, with null) the fishing rod. `tension` 0–1 bends it while reeling. */
  setFishing(pose: FishingPose | null, tension = 0): void {
    if (pose && !this.fishing)
      for (const [id, g] of Object.entries(this.tools)) g.visible = id === 'fishingRod';
    if (!pose && this.fishing && !this.action) this.tools.fishingRod.visible = false;
    this.fishing = pose;
    this.tension = clamp(tension, 0, 1);
  }

  /** World position of the rod tip (call after the scene's matrices are updated). */
  rodTipWorld(target: Vector3): Vector3 {
    this.root.updateMatrixWorld();
    return this.rodTip.getWorldPosition(target);
  }

  /**
   * Advances the animation.
   * @param dt seconds
   * @param speed current ground speed (m/s)
   * @param turnRate yaw change rate (rad/s), for a little lean into turns
   */
  update(dt: number, speed: number, turnRate: number): void {
    this.time += dt;
    const targetWalk = clamp(speed / 3.0, 0, 1.7);
    this.walkBlend = lerp(this.walkBlend, targetWalk, 1 - Math.exp(-10 * dt));
    const w = Math.min(this.walkBlend, 1);
    const run = clamp(this.walkBlend - 1, 0, 0.7) / 0.7;

    // Stride frequency rises with speed.
    if (w > 0.02) this.phase += dt * (5.2 + speed * 1.7);
    // A footstep each time a foot comes down (twice per stride), for footstep sounds.
    const stepIndex = Math.floor(this.phase / Math.PI);
    if (stepIndex !== this.lastStep) {
      this.lastStep = stepIndex;
      if (w > 0.35) this.steps++;
    }
    const s = Math.sin(this.phase);
    const c = Math.cos(this.phase);

    const swing = 0.7 * w + 0.25 * run;
    this.legL.rotation.x = s * swing;
    this.legR.rotation.x = -s * swing;
    this.armL.rotation.x = -s * (0.6 * w + 0.35 * run);
    this.armR.rotation.x = s * (0.6 * w + 0.35 * run);
    this.armL.rotation.z = -0.12 - 0.06 * (1 - w);
    this.armR.rotation.z = 0.12 + 0.06 * (1 - w);

    // Idle breathing and gentle sway, fading out while walking.
    const breathe = Math.sin(this.time * 2.2) * 0.012 * (1 - w);
    const bob = Math.abs(c) * (0.05 * w + 0.03 * run);
    this.body.position.y = bob + breathe;
    this.body.scale.set(1 - breathe * 0.6, 1 + breathe, 1 - breathe * 0.6);

    this.lean = lerp(this.lean, clamp(-turnRate * 0.05, -0.18, 0.18), 1 - Math.exp(-6 * dt));
    this.body.rotation.x = 0.08 * w + 0.12 * run;
    this.body.rotation.z = this.lean;

    this.head.rotation.y = Math.sin(this.time * 0.6) * 0.14 * (1 - w);
    this.head.rotation.z = Math.sin(this.time * 0.9) * 0.04 * (1 - w) + c * 0.03 * w;
    this.head.rotation.x = -0.05 * w;

    // Follow-through on the pom-pom and scarf tail.
    this.pom.rotation.x = -0.25 * w - Math.abs(s) * 0.15 * w + Math.sin(this.time * 2) * 0.05;
    this.pom.rotation.z = c * 0.12 * w;
    this.scarfTail.rotation.x = -0.15 - 0.55 * w - Math.abs(s) * 0.2 * w - 0.3 * run;
    this.scarfTail.rotation.z = Math.sin(this.time * 3 + 1) * 0.1;

    this.body.rotation.y = 0;
    this.rodAngle = 0.12;
    if (this.fishing) this.applyFishingPose(w);
    this.applyAction(dt);
    // The rod keeps its own angle whatever the arm does (cancel the arm's pitch).
    this.tools.fishingRod.rotation.x = -this.armR.rotation.x + Math.PI + this.rodAngle;
    // Keep the watering can hanging upright whatever the arm does (plus any pour tilt).
    this.tools.wateringCan.rotation.x = -this.armR.rotation.x + this.pour;
    if (!this.action && this.toolTimer > 0) {
      this.toolTimer -= dt;
      if ((this.toolTimer <= 0 || w > 0.3) && !this.fishing) {
        for (const g of Object.values(this.tools)) g.visible = false;
        this.toolTimer = 0;
      }
    }
    if (!this.action && this.toolTimer <= 0 && !this.fishing)
      for (const [id, g] of Object.entries(this.tools)) g.visible = id === this.held;
  }

  private pour = 0;

  private applyFishingPose(walk: number): void {
    const t = this.time;
    if (this.fishing === 'carry') {
      // Rod over the shoulder, nearly upright; the arm swings a little less.
      this.armR.rotation.x *= 0.4;
      this.armR.rotation.x -= 0.35;
      this.rodAngle = 0.18 + Math.sin(t * 2) * 0.02 * (1 - walk);
      return;
    }
    // Both hands on the rod out over the water.
    const reeling = this.fishing === 'reel';
    const k = this.tension;
    this.armR.rotation.x = -0.8 - (reeling ? 0.15 : 0);
    this.armR.rotation.z = 0.02;
    this.armL.rotation.x = -0.62 + (reeling ? Math.sin(t * 16) * 0.16 : 0);
    this.armL.rotation.z = 0.3;
    this.body.rotation.x -= reeling ? 0.08 + 0.1 * k : 0;
    this.head.rotation.x += 0.12;
    this.rodAngle = reeling
      ? 0.55 + k * 0.5 + Math.sin(t * 23) * 0.04 * k
      : 1.0 + Math.sin(t * 1.3) * 0.03 + k * 0.25;
  }

  private applyAction(dt: number): void {
    this.pour = 0;
    const a = this.action;
    if (!a) return;
    a.t += dt;
    const u = Math.min(a.t / a.duration, 1);
    if (a.kind === 'cast') {
      // Rod back over the shoulder, then a whip forward that sends the line out.
      const release = a.impact / a.duration;
      if (u < release * 0.75) {
        const k = easeOut(span(u, 0, release * 0.75));
        this.rodAngle = 1.0 - 1.55 * k;
        this.armR.rotation.x = -0.8 - 1.4 * k;
        this.body.rotation.x -= 0.12 * k;
      } else if (u < release) {
        const k = easeIn(span(u, release * 0.75, release));
        this.rodAngle = -0.55 + 1.95 * k;
        this.armR.rotation.x = -2.2 + 1.5 * k;
        this.body.rotation.x += -0.12 + 0.3 * k;
      } else {
        const k = span(u, release, 1);
        this.rodAngle = 1.4 - 0.4 * k;
        this.armR.rotation.x = -0.7 - 0.1 * k;
        this.body.rotation.x += 0.18 * (1 - k);
      }
      this.armL.rotation.x = this.armR.rotation.x * 0.7;
      this.armL.rotation.z = 0.25;
    } else if (a.kind === 'hookset') {
      // A sharp lift of the rod (setting the hook, or swinging a fish out of the water).
      const k = Math.sin(Math.PI * Math.min(u * 1.4, 1));
      this.rodAngle = 0.9 - 0.95 * k;
      this.armR.rotation.x = -0.8 - 0.9 * k;
      this.armL.rotation.x = -0.6 - 0.6 * k;
      this.armL.rotation.z = 0.3;
      this.body.rotation.x -= 0.2 * k;
    } else if (a.kind === 'water') {
      // Hold the can out in front and tip it.
      const reach = Math.sin(Math.PI * Math.min(u * 1.15, 1));
      this.armR.rotation.x = -1.05 * reach;
      this.armR.rotation.z = 0.12 - 0.15 * reach;
      this.armL.rotation.x = -0.4 * reach;
      this.pour = 1.0 * Math.sin(Math.PI * span(u, 0.15, 0.95));
      this.body.rotation.x += 0.12 * reach;
      this.head.rotation.x += 0.2 * reach;
    } else if (a.kind === 'gather') {
      const k = Math.sin(Math.PI * u);
      this.body.position.y -= 0.16 * k;
      this.body.rotation.x += 0.5 * k;
      this.armL.rotation.x = this.armR.rotation.x = -1.2 * k;
      this.armL.rotation.z = -0.12 + 0.25 * k;
      this.armR.rotation.z = 0.12 - 0.25 * k;
      this.head.rotation.x += 0.25 * k;
    } else {
      const strike = a.impact / a.duration;
      const windEnd = strike * 0.72;
      // Tilling is a shorter, lighter swing than chopping or mining.
      const top = a.kind === 'till' ? 2.5 : a.kind === 'hammer' ? 2.2 : 3.35;
      let arm: number;
      let lean: number;
      if (u < windEnd) {
        const k = easeOut(span(u, 0, windEnd));
        arm = -top * k;
        lean = -0.14 * k;
      } else if (u < strike) {
        const k = easeIn(span(u, windEnd, strike));
        arm = -top + (top - 0.75) * k;
        lean = -0.14 + 0.44 * k;
      } else {
        const k = span(u, strike + 0.08, 1);
        const e = k * k * (3 - 2 * k);
        arm = -0.75 * (1 - e);
        lean = 0.3 * (1 - e);
      }
      this.armR.rotation.x = arm;
      this.armL.rotation.x = arm * 0.85;
      // Both hands come together on the handle.
      const grip = Math.min(-arm / 1.2, 1);
      this.armR.rotation.z = 0.12 - 0.3 * grip;
      this.armL.rotation.z = -0.12 + 0.42 * grip;
      this.body.rotation.x += lean;
      this.head.rotation.x -= lean * 0.4;
      if (a.kind === 'chop') {
        // A bit of a sideways, diagonal chop: twist into the swing.
        this.body.rotation.y =
          u < strike
            ? 0.32 * Math.sin((u / strike) * Math.PI * 0.5)
            : 0.32 * (1 - span(u, strike, 1));
        this.armR.rotation.y = -0.35 * grip;
      }
    }
    if (u >= 1) {
      this.action = null;
      this.armR.rotation.y = 0;
    }
  }

  dispose(): void {
    for (const g of this.geometries) g.dispose();
    this.material.dispose();
    this.silhouette.dispose();
  }
}
