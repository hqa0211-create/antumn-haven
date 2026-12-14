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
  SphereGeometry,
  TorusGeometry,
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

type Piece = [BufferGeometry, number, PartTransform?];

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
  private readonly material = new MeshLambertMaterial({ vertexColors: true });
  private readonly silhouette = new MeshBasicMaterial({
    color: 0xffd79a,
    depthFunc: GreaterDepth,
    depthWrite: false,
    transparent: true,
    opacity: 0.55,
  });
  private readonly geometries: BufferGeometry[] = [];

  private phase = 0;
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
    // The silhouette is transparent, so it draws after all opaque geometry (player included)
    // and only shows where something nearer hides the player.
    const ghost = new Mesh(geo, this.silhouette);
    ghost.renderOrder = 10;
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

    this.pom.position.set(0, 0.4, -0.07);
    head.add(this.pom);
    this.add(this.pom, [
      [new SphereGeometry(0.075, 10, 8), C.pom],
      [new ConeGeometry(0.03, 0.06, 6), C.beanieRib, { pos: [0, -0.06, 0] }],
    ]);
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
  }

  dispose(): void {
    for (const g of this.geometries) g.dispose();
    this.material.dispose();
    this.silhouette.dispose();
  }
}
