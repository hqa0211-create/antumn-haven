import { signal } from '@preact/signals';
import {
  ACESFilmicToneMapping,
  Color,
  type Material,
  Mesh,
  MeshBasicMaterial,
  PCFShadowMap,
  PerspectiveCamera,
  Raycaster,
  RingGeometry,
  Scene,
  SRGBColorSpace,
  Vector2,
  Vector3,
  WebGLRenderer,
} from 'three';
import { PlayerController } from '../actors/player/PlayerController';
import { PlayerModel } from '../actors/player/PlayerModel';
import { AudioManager } from '../audio/AudioManager';
import { CameraRig } from '../camera/CameraRig';
import { type BootStep, runBootSteps } from '../core/boot';
import { GameLoop } from '../core/GameLoop';
import { InputManager } from '../input/InputManager';
import { AdaptiveResolution } from '../render/adaptiveResolution';
import { createMaterials, sharedUniforms, type WorldMaterials } from '../render/materials';
import { PerformanceMonitor } from '../render/performanceMonitor';
import {
  type DeviceHints,
  QUALITY_LEVELS,
  QUALITY_PRESETS,
  type QualityLevel,
  type QualityPreset,
  type QualitySetting,
  resolveQuality,
} from '../render/quality';
import { buildCollision } from '../world/buildCollision';
import type { CollisionWorld } from '../world/collision';
import { ChimneySmoke } from '../world/effects/ChimneySmoke';
import { FallingLeaves } from '../world/effects/FallingLeaves';
import { COTTAGE, SPAWN, WATER_LEVEL } from '../world/layout/valley';
import { SaveManager } from '../save/SaveManager';
import { SAVE_VERSION, type SaveData } from '../save/schema';
import { createProps, type PropsHandle } from '../world/props/Props';
import { scatterValley, type ValleyScatter } from '../world/scatter';
import { Environment } from '../world/sky/Environment';
import { Heightfield } from '../world/terrain/heightfield';
import { createTerrain } from '../world/terrain/TerrainMesh';
import { Vegetation } from '../world/vegetation/Vegetation';
import { createWater, type WaterHandle } from '../world/water/Water';
import { type ZoneId, zoneAt } from '../world/zones';
import { AnimalsFeature } from './features/AnimalsFeature';
import { HotbarFeature } from './features/HotbarFeature';
import { ProgressionFeature } from './features/ProgressionFeature';
import type { GameEvent } from '../data/quests';
import { BuildingFeature } from './features/BuildingFeature';
import { DayNightFeature } from './features/DayNightFeature';
import { SoundFeature } from './features/SoundFeature';
import { FarmingFeature } from './features/FarmingFeature';
import { FishingFeature } from './features/FishingFeature';
import { GatheringFeature } from './features/GatheringFeature';

/** Which feature the action button drives. */
export type ActionFocus = 'gather' | 'farm' | 'fish' | 'chest' | 'animal' | 'shop' | 'sleep';

/** Where the player goes to bed: just outside the cottage door. */
const BED_SPOT = { x: COTTAGE.x, z: COTTAGE.z + COTTAGE.depth / 2 + 1.2 };

export interface GameStats {
  fps: number;
  frameMs: number;
  pixelRatio: number;
  drawCalls: number;
  triangles: number;
  quality: string;
  /** Slowest frame in the last couple of seconds (ms). */
  worstMs: number;
}

export interface GameOptions {
  readonly container: HTMLElement;
  readonly quality: QualitySetting;
  readonly sound: boolean;
  readonly music: boolean;
  readonly soundVolume: number;
  readonly musicVolume: number;
  readonly device: DeviceHints;
  readonly onProgress?: (progress: number, label: string) => void;
  /** The graphics context stayed lost (the UI offers a reload). */
  readonly onContextLost?: () => void;
  /** The graphics came back by themselves (the UI hides its notice). */
  readonly onContextRestored?: () => void;
}

const nextFrame = () => new Promise<void>((r) => setTimeout(r, 0));

/**
 * The 3D game: owns the renderer, scene, world, player, camera and input, and runs the loop.
 * The UI talks to it through signals (`stats`, `zone`) and a few methods.
 */
export class Game {
  readonly stats = signal<GameStats>({
    fps: 0,
    frameMs: 0,
    pixelRatio: 1,
    drawCalls: 0,
    triangles: 0,
    quality: '',
    worstMs: 0,
  });
  readonly zone = signal<ZoneId>('farm');
  readonly hasMoved = signal(false);
  /** Which feature the action button drives right now. */
  readonly actionFocus = signal<ActionFocus>('gather');
  /** True while the screen fades out and in for a night's sleep. */
  readonly sleeping = signal(false);

  private renderer!: WebGLRenderer;
  private readonly scene = new Scene();
  private readonly camera = new PerspectiveCamera(36, 1, 0.3, 450);
  private rig!: CameraRig;
  private input!: InputManager;
  private loop!: GameLoop;
  private materials!: WorldMaterials;
  private heightfield!: Heightfield;
  private collision!: CollisionWorld;
  private env!: Environment;
  private water!: WaterHandle;
  private vegetation!: Vegetation;
  private props!: PropsHandle;
  private smoke!: ChimneySmoke;
  private leaves!: FallingLeaves;
  private player!: PlayerController;
  private scatter!: ValleyScatter;
  private audio!: AudioManager;
  private saves!: SaveManager;
  private saveData: SaveData | null = null;
  /** The gathering feature (inventory, resources, tools) — public for the HUD. */
  gathering!: GatheringFeature;
  /** The farming feature (plots, crops, seeds, watering can) — public for the HUD. */
  farming!: FarmingFeature;
  /** The fishing feature (rod, casting, catches, journal) — public for the HUD. */
  fishing!: FishingFeature;
  /** The building feature (build mode, placed structures, chests) — public for the HUD. */
  building!: BuildingFeature;
  /** The clock, sky and lantern light — public for the HUD. */
  dayNight!: DayNightFeature;
  private sound!: SoundFeature;
  animals!: AnimalsFeature;
  progression!: ProgressionFeature;
  hotbar!: HotbarFeature;
  private model!: PlayerModel;
  private marker!: Mesh;
  private adaptive!: AdaptiveResolution;
  private quality: QualityPreset;
  private qualitySetting: QualitySetting;
  private readonly perf = new PerformanceMonitor();
  private contextLost = false;
  private contextTimer: ReturnType<typeof setTimeout> | undefined;
  private resizeObserver: ResizeObserver | null = null;

  private time = 0;
  private statsTimer = 0;
  private frames = 0;
  private zoneTimer = 0;
  private readonly focus = new Vector3();
  private readonly cameraFocus = new Vector3();
  private lastSlots: unknown = null;
  private readonly raycaster = new Raycaster();
  private readonly ndc = new Vector2();
  private disposed = false;
  /** Seconds of play (drives respawns); saved. */
  private playTime = 0;
  private saveTimer = 0;
  private savedRevision = -1;
  private savedAtPlayTime = 0;
  private savingDisabled = false;
  private actionHeld = false;
  private builtLightsRevision = -1;
  private sleepTimers: ReturnType<typeof setTimeout>[] = [];
  private keyWasHeld = false;

  private constructor(private readonly opts: GameOptions) {
    this.qualitySetting = opts.quality;
    this.quality = resolveQuality(opts.quality, opts.device);
  }

  static async create(opts: GameOptions): Promise<Game> {
    const game = new Game(opts);
    await game.build();
    return game;
  }

  private async build(): Promise<void> {
    const { container } = this.opts;
    const q = this.quality;
    const steps: BootStep[] = [
      {
        id: 'save',
        label: 'Opening your satchel',
        run: async () => {
          this.saves = await SaveManager.open();
          const loaded = await this.saves.load();
          if (loaded.kind === 'ok') {
            this.saveData = loaded.data;
            this.playTime = loaded.data.playTime;
          }
          this.audio = new AudioManager();
          this.audio.setEnabled(this.opts.sound);
          this.audio.setMusic(this.opts.music);
          this.audio.setVolumes(this.opts.soundVolume, this.opts.musicVolume);
        },
      },
      {
        id: 'renderer',
        label: 'Lighting the lanterns',
        run: () => {
          this.renderer = new WebGLRenderer({
            antialias: q.antialias,
            powerPreference: 'high-performance',
            stencil: false,
          });
          const r = this.renderer;
          r.outputColorSpace = SRGBColorSpace;
          r.toneMapping = ACESFilmicToneMapping;
          r.toneMappingExposure = 1.05;
          r.shadowMap.enabled = q.shadows;
          r.shadowMap.type = PCFShadowMap;
          r.domElement.className = 'game-canvas';
          r.domElement.addEventListener('webglcontextlost', this.onContextLost);
          r.domElement.addEventListener('webglcontextrestored', this.onContextRestored);
          container.prepend(r.domElement);
          this.adaptive = new AdaptiveResolution(q.minPixelRatio, q.maxPixelRatio, q.pixelRatio);
          this.applyPixelRatio();
          this.materials = createMaterials();
        },
      },
      {
        id: 'terrain',
        label: 'Shaping the valley',
        weight: 3,
        run: () => {
          this.heightfield = new Heightfield();
          this.scene.add(createTerrain(this.heightfield, this.materials.flat));
          this.env = new Environment(this.scene, q);
        },
      },
      {
        id: 'water',
        label: 'Filling the lake',
        run: () => {
          this.water = createWater(this.heightfield);
          this.scene.add(this.water.mesh);
        },
      },
      {
        id: 'trees',
        label: 'Planting autumn trees',
        weight: 3,
        run: () => {
          const scatter = scatterValley(this.heightfield);
          this.scatter = scatter;
          this.collision = buildCollision(this.heightfield, scatter);
          this.vegetation = new Vegetation(scatter, this.materials, q);
          this.scene.add(this.vegetation.group);
        },
      },
      {
        id: 'cottage',
        label: 'Building the cottage',
        weight: 2,
        run: () => {
          this.props = createProps(this.heightfield, this.materials);
          this.scene.add(this.props.group);
          this.smoke = new ChimneySmoke(new Vector3(...this.props.chimney));
          this.scene.add(this.smoke.mesh);
          this.leaves = new FallingLeaves(q.fallingLeaves);
          this.scene.add(this.leaves.mesh);
          this.dayNight = new DayNightFeature({
            scene: this.scene,
            env: this.env,
            water: this.water,
            materials: this.materials,
            quality: q,
            save: this.saveData,
            staticLights: this.props.lights,
          });
        },
      },
      {
        id: 'player',
        label: 'Waking up',
        run: () => {
          // Resume where the player left off (if that spot is still standable).
          const saved = this.saveData?.player;
          const resume =
            saved &&
            Number.isFinite(saved.x) &&
            Number.isFinite(saved.z) &&
            this.collision.isWalkable(saved.x, saved.z) &&
            !this.collision.overlaps(saved.x, saved.z, 0.35);
          this.player = new PlayerController(
            this.collision,
            resume ? saved.x : SPAWN.x,
            resume ? saved.z : SPAWN.z,
            resume ? saved.yaw : Math.atan2(SPAWN.x - COTTAGE.x, SPAWN.z - COTTAGE.z),
          );
          this.model = new PlayerModel();
          this.scene.add(this.model.root);
          this.marker = new Mesh(
            new RingGeometry(0.28, 0.4, 24).rotateX(-Math.PI / 2),
            new MeshBasicMaterial({
              color: new Color(0xfff1d0),
              transparent: true,
              opacity: 0.85,
              depthWrite: false,
            }),
          );
          this.marker.visible = false;
          this.scene.add(this.marker);
          this.rig = new CameraRig(this.camera);
          this.input = new InputManager(container);
          this.gathering = new GatheringFeature({
            scene: this.scene,
            camera: this.camera,
            scatter: this.scatter,
            vegetation: this.vegetation,
            materials: this.materials,
            collision: this.collision,
            player: this.player,
            model: this.model,
            rig: this.rig,
            audio: this.audio,
            save: this.saveData,
            viewport: () => ({ width: container.clientWidth, height: container.clientHeight }),
            onEvent: this.onEvent,
          });
          this.farming = new FarmingFeature({
            scene: this.scene,
            materials: this.materials,
            player: this.player,
            model: this.model,
            audio: this.audio,
            particles: this.gathering.particles,
            inventory: this.gathering.controller.inventory,
            save: this.saveData,
            groundHeight: (x, z) => this.collision.groundHeight(x, z),
            terrainHeight: (x, z) => this.heightfield.sample(x, z),
            showPickups: (x, y, z, items) =>
              this.gathering.showPickupsAt(new Vector3(x, y, z), items),
            say: (text) => this.gathering.say(text),
            inventoryChanged: () => this.gathering.refreshInventory(),
            onEvent: this.onEvent,
          });
          this.fishing = new FishingFeature({
            scene: this.scene,
            materials: this.materials,
            player: this.player,
            model: this.model,
            rig: this.rig,
            audio: this.audio,
            particles: this.gathering.particles,
            collision: this.collision,
            inventory: this.gathering.controller.inventory,
            save: this.saveData,
            terrainHeight: (x, z) => this.heightfield.sample(x, z),
            say: (text) => this.gathering.say(text),
            inventoryChanged: () => this.gathering.refreshInventory(),
            onEvent: this.onEvent,
          });
          this.building = new BuildingFeature({
            scene: this.scene,
            materials: this.materials,
            player: this.player,
            model: this.model,
            rig: this.rig,
            audio: this.audio,
            particles: this.gathering.particles,
            collision: this.collision,
            inventory: this.gathering.controller.inventory,
            save: this.saveData,
            terrainHeight: (x, z) => this.heightfield.sample(x, z),
            say: (text) => this.gathering.say(text),
            inventoryChanged: () => this.gathering.refreshInventory(),
            onEvent: this.onEvent,
          });
          this.animals = new AnimalsFeature({
            scene: this.scene,
            materials: this.materials,
            player: this.player,
            model: this.model,
            rig: this.rig,
            audio: this.audio,
            particles: this.gathering.particles,
            collision: this.collision,
            inventory: this.gathering.controller.inventory,
            save: this.saveData,
            terrainHeight: (x, z) => this.heightfield.sample(x, z),
            day: () => this.dayNight.clock.day,
            showPickups: (x, y, z, items) =>
              this.gathering.showPickupsAt(new Vector3(x, y, z), items),
            say: (text) => this.gathering.say(text),
            inventoryChanged: () => this.gathering.refreshInventory(),
            onEvent: (e) =>
              this.onEvent(
                e.type === 'collect'
                  ? { type: 'collect', item: e.item, qty: e.qty }
                  : { type: e.type },
              ),
          });
          this.animals.syncCoops(this.building.coops());
          this.progression = new ProgressionFeature({
            player: this.player,
            audio: this.audio,
            inventory: this.gathering.controller.inventory,
            save: this.saveData,
            say: (text) => this.gathering.say(text),
            inventoryChanged: () => this.gathering.refreshInventory(),
            animals: {
              count: (k) => this.animals.count(k),
              chickenRoom: () => this.animals.chickenRoom,
              adopt: (k) => this.animals.adopt(k),
            },
          });
          this.progression.startDay(this.dayNight.clock.day, false);
          this.hotbar = new HotbarFeature({
            inventory: this.gathering.controller.inventory,
            model: this.model,
            audio: this.audio,
            save: this.saveData,
            selectSeed: (crop) => this.farming.selectSeed(crop),
            openBuild: () => {
              if (!this.building.active) this.toggleBuild();
            },
            inventoryChanged: () => this.gathering.refreshInventory(),
          });
          this.sound = new SoundFeature({
            audio: this.audio,
            collision: this.collision,
            heightfield: this.heightfield,
            player: this.player,
            model: this.model,
          });
          this.dayNight.setBuiltLights(this.building.lightSources());
          this.builtLightsRevision = this.building.revision;
          this.input.dragHandler = {
            begin: (x, y) => this.building.placing && this.building.beginDrag(this.groundAt(x, y)),
            move: (x, y) => this.building.moveDrag(this.groundAt(x, y)),
            end: () => this.building.endDrag(),
          };
          this.savedRevision = this.revision;
          this.resize();
          this.resizeObserver = new ResizeObserver(() => this.resize());
          this.resizeObserver.observe(container);
          this.syncPlayerView(1, 0);
          this.rig.update(0, this.focus);
        },
      },
      {
        id: 'shaders',
        label: 'Warming up',
        weight: 2,
        run: async () => {
          this.env.follow(this.focus, this.camera.position);
          this.vegetation.update(this.camera.position, this.focus);
          try {
            await this.renderer.compileAsync(this.scene, this.camera);
          } catch {
            this.renderer.compile(this.scene, this.camera);
          }
        },
      },
    ];

    const result = await runBootSteps(
      steps.map((s) => ({
        ...s,
        run: async () => {
          await nextFrame();
          await s.run();
        },
      })),
      (p) => this.opts.onProgress?.(p.progress, p.label),
    );
    if (!result.ok)
      throw result.error instanceof Error ? result.error : new Error(String(result.error));

    this.loop = new GameLoop(
      (dt) => this.step(dt),
      (alpha, dt) => this.render(alpha, dt),
    );
    document.addEventListener('visibilitychange', this.onVisibility);
    window.addEventListener('pagehide', this.onPageHide);
    this.loop.start();
    // First save right away, so a new game exists on disk with its starting tools.
    if (!this.saveData) void this.save();
  }

  // ---------------------------------------------------------------- simulation

  private readonly worldMove = { x: 0, z: 0 };

  private step(dt: number): void {
    this.playTime += dt;
    if (!this.sleeping.value) {
      const days = this.dayNight.step(dt);
      if (days > 0) this.onNewDay();
    }
    const stick = this.input.readMove();
    const steering = stick.magnitude > 0.25;
    const { fx, fz, rx, rz } = this.rig.groundAxes();
    const gather = this.gathering.controller;
    const farm = this.farming.controller;
    const fish = this.fishing.controller.phase.kind;
    // Stand still while swinging, unless the player clearly steers away. Farm work slows the
    // walk instead, so holding the button while walking along a row works the whole row.
    // Casting, fighting a fish and landing it hold the player in place; while the line just
    // waits, walking away reels it in.
    const fishLocked = fish === 'casting' || fish === 'reeling' || fish === 'landing';
    // While placing a building, the stick moves the preview instead of the player.
    const placing = this.building.placing;
    const building = this.building.active;
    const k =
      fishLocked || placing || (gather.busy && !steering)
        ? 0
        : farm.busy
          ? steering
            ? 0.45
            : 0
          : 1;
    const mx = rx * stick.x + fx * stick.y;
    const mz = rz * stick.x + fz * stick.y;
    this.worldMove.x = mx * k;
    this.worldMove.z = mz * k;
    this.player.step(dt, this.worldMove);
    this.building.step(dt, placing ? { x: mx, z: mz } : { x: 0, z: 0 });

    const focus = this.pickFocus();
    if (focus !== this.actionFocus.value) this.actionFocus.value = focus;
    const key = this.input.actionKeyHeld;
    // Fishing acts once per press (keyboard: on key down); the others repeat while held.
    if (key && !this.keyWasHeld && !building) {
      if (focus === 'fish') this.fishing.press();
      else if (focus === 'chest') this.building.pressChest();
      else if (focus === 'animal') this.animals.press();
      else if (focus === 'shop') this.progression.press();
      else if (focus === 'sleep') this.sleep();
    }
    this.keyWasHeld = key;
    const held =
      (this.actionHeld || key) &&
      !building &&
      focus !== 'chest' &&
      focus !== 'animal' &&
      focus !== 'shop' &&
      focus !== 'sleep';
    const fishing = this.fishing.active;
    this.gathering.step(
      dt,
      this.playTime,
      steering,
      held && focus === 'gather' && !farm.busy && !fishing,
    );
    this.farming.step(dt, this.playTime, held && focus === 'farm' && !gather.busy && !fishing);
    this.fishing.step(dt, steering && !fishLocked);
    this.animals.setNight(this.dayNight.isNight);
    this.animals.step(dt);
    this.progression.step();
    this.autosave(dt);
  }

  /** The action button works whatever is most specific: a tapped target, then what's ahead. */
  private pickFocus(): ActionFocus {
    const g = this.gathering.controller;
    const f = this.farming.controller;
    const fish = this.fishing.controller;
    if (fish.active) return 'fish';
    if (f.busy) return 'farm';
    if (g.busy) return 'gather';
    if (f.autoTile !== null) return 'farm';
    if (g.autoNode) return 'gather';
    if (fish.autoCast) return 'fish';
    // A tool in hand: its job comes first.
    const pref = this.hotbar.preference();
    if (pref === 'fish' && fish.ready) return 'fish';
    if (pref === 'gather' && g.target) return 'gather';
    if (pref === 'farm' && (f.target || f.canRefill)) return 'farm';
    if (pref === 'animal' && this.animals.ready) return 'animal';
    if (this.building.chestAhead.value !== null) return 'chest';
    if (this.animals.ready) return 'animal';
    if (this.progression.atMarket.value) return 'shop';
    if (this.nearBed && this.dayNight.view.value.canSleep) return 'sleep';
    if (f.target) return 'farm';
    if (g.target) return 'gather';
    // By the water: cast (the farm toolbar's water button still refills the can).
    if (fish.ready) return 'fish';
    return f.canRefill ? 'farm' : 'gather';
  }

  /** Something the player did (from any feature): quests and daily objectives count it. */
  private readonly onEvent = (e: GameEvent): void => {
    this.progression?.record(e);
  };

  /** All features' change counters (for autosave). */
  private get revision(): number {
    return (
      this.gathering.revision +
      this.farming.revision +
      this.fishing.revision +
      this.building.revision +
      this.animals.revision +
      this.progression.revision +
      this.hotbar.revision +
      this.dayNight.changeCount
    );
  }

  /** Standing by the cottage door. */
  private get nearBed(): boolean {
    return Math.hypot(this.player.x - BED_SPOT.x, this.player.z - BED_SPOT.z) < 3.2;
  }

  /** A new day began (at dawn, or after a night's sleep). */
  private onNewDay(): void {
    this.gathering.say(`Day ${this.dayNight.clock.day} begins`);
    this.progression.startDay(this.dayNight.clock.day, true);
  }

  /** Goes to bed: the screen fades out, the night passes (crops grow), and morning comes. */
  sleep(): void {
    if (this.sleeping.value || this.disposed) return;
    if (!this.dayNight.view.value.canSleep) {
      this.gathering.say('It’s too early for bed — come back in the evening');
      return;
    }
    this.sleeping.value = true;
    this.player.cancelMoveTo();
    this.audio.play('close', 0.6);
    this.sleepTimers.push(
      setTimeout(() => {
        const skipped = this.dayNight.sleep();
        if (skipped !== null) this.playTime += skipped;
        this.onNewDay();
        void this.save();
        this.sleepTimers.push(
          setTimeout(() => {
            this.sleeping.value = false;
          }, 900),
        );
      }, 1400),
    );
  }

  // ---------------------------------------------------------------- saving

  /** Saves 1.5 s after progress, and every 20 s if the player has moved or played on. */
  private autosave(dt: number): void {
    this.saveTimer += dt;
    const changed = this.revision !== this.savedRevision;
    if ((changed && this.saveTimer > 1.5) || this.saveTimer > 20) {
      if (changed || this.playTime - this.savedAtPlayTime > 19) void this.save();
      this.saveTimer = 0;
    }
  }

  private snapshot(): SaveData {
    return {
      version: SAVE_VERSION,
      savedAt: Date.now(),
      playTime: this.playTime,
      player: { x: this.player.x, z: this.player.z, yaw: this.player.yaw },
      ...this.gathering.serialize(),
      ...this.farming.serialize(),
      ...this.fishing.serialize(),
      ...this.building.serialize(),
      ...this.dayNight.serialize(),
      ...this.animals.serialize(),
      ...this.progression.serialize(),
      ...this.hotbar.serialize(),
    };
  }

  /** Writes the game to storage now. */
  save(): Promise<void> {
    if (
      this.savingDisabled ||
      !this.gathering ||
      !this.farming ||
      !this.fishing ||
      !this.building ||
      !this.animals ||
      !this.progression ||
      !this.hotbar
    )
      return Promise.resolve();
    this.savedRevision = this.revision;
    this.savedAtPlayTime = this.playTime;
    this.saveTimer = 0;
    return this.saves.save(this.snapshot());
  }

  /** Deletes the save and starts over (the caller reloads the game). */
  async resetProgress(): Promise<void> {
    this.savingDisabled = true;
    await this.saves.clear();
  }

  setSound(on: boolean): void {
    this.audio?.setEnabled(on);
  }

  setMusic(on: boolean): void {
    this.audio?.setMusic(on);
  }

  setVolumes(sound: number, music: number): void {
    this.audio?.setVolumes(sound, music);
  }

  /** The HUD's action button (true while pressed). A press acts once; holding repeats. */
  setActionHeld(held: boolean): void {
    if (!this.gathering || !this.farming || !this.fishing || !this.building) return;
    if (this.building.active) held = false;
    if (held && !this.actionHeld) {
      const focus = this.pickFocus();
      if (focus === 'sleep') this.sleep();
      else if (focus === 'chest') this.building.pressChest();
      else if (focus === 'animal') this.animals.press();
      else if (focus === 'shop') this.progression.press();
      else if (focus === 'fish') this.fishing.press();
      else if (focus === 'farm') this.farming.press();
      else this.gathering.controller.press();
    }
    this.actionHeld = held;
  }

  /** The HUD's hammer button: open or close build mode. */
  toggleBuild(): void {
    if (!this.building || this.fishing.active) return;
    this.gathering.controller.setAutoNode(null);
    this.farming.controller.setAutoTile(null);
    this.fishing.controller.setAutoCast(null);
    this.animals?.clearAuto();
    this.progression?.clearAuto();
    this.progression?.closeShop();
    this.building.toggle();
  }

  /** The fishing HUD's full-screen tap area (hook the bite, pull during the fight). */
  fishTap(): void {
    if (this.fishing?.active) this.fishing.press();
  }

  /** The HUD's water button: water the plot ahead. */
  pressWater(): void {
    this.farming?.pressWater();
  }

  // ---------------------------------------------------------------- rendering

  private syncPlayerView(alpha: number, dt: number): void {
    const p = this.player;
    const x = p.prevX + (p.x - p.prevX) * alpha;
    const y = p.prevY + (p.y - p.prevY) * alpha;
    const z = p.prevZ + (p.z - p.prevZ) * alpha;
    this.model.root.position.set(x, y, z);
    this.model.root.rotation.y = p.prevYaw + wrap(p.yaw - p.prevYaw) * alpha;
    this.model.update(dt, p.speed, p.turnRate);
    this.focus.set(x, y, z);
  }

  private render(alpha: number, dt: number): void {
    this.time += dt;
    sharedUniforms.uTime.value = this.time;

    // Taps → walk there.
    for (const tap of this.input.consumeTaps()) this.handleTap(tap.x, tap.y);
    const look = this.input.consumeLook();
    if (look.dx || look.dy) this.rig.rotate(look.dx, look.dy);
    const zoom = this.input.consumeZoom();
    if (zoom !== 1) this.rig.zoom(zoom);
    for (const code of this.input.consumeKeys()) this.handleKey(code);
    // The open chest shows the bag: keep it current.
    const slots = this.gathering.inventorySlots.value;
    if (slots !== this.lastSlots) {
      this.lastSlots = slots;
      this.building.inventoryUpdated();
      this.hotbar.inventoryUpdated();
    }

    this.syncPlayerView(alpha, dt);
    // While placing, the camera follows the building preview.
    const cursor = this.building.cursor;
    if (cursor) {
      // Hold still while a finger drags the preview (else the ground slides under the finger).
      if (!this.building.dragging)
        this.cameraFocus.set(cursor.x, this.collision.groundHeight(cursor.x, cursor.z), cursor.z);
      this.rig.update(dt, this.cameraFocus);
    } else this.rig.update(dt, this.focus);
    this.env.follow(this.focus, this.camera.position);
    this.vegetation.update(this.camera.position, this.focus);
    this.gathering.update(dt);
    this.farming.update(dt, this.playTime);
    this.fishing.update(dt);
    this.building.update(dt);
    if (this.building.revision !== this.builtLightsRevision) {
      this.builtLightsRevision = this.building.revision;
      this.dayNight.setBuiltLights(this.building.lightSources());
      this.animals.syncCoops(this.building.coops());
    }
    this.animals.update(this.time);
    this.props.merchant.rotation.z = Math.sin(this.time * 0.9) * 0.025;
    this.props.merchant.scale.y = 1 + Math.sin(this.time * 1.8) * 0.008;
    this.dayNight.update(dt, this.focus, this.time, this.renderer.getPixelRatio());
    const clock = this.dayNight.view.value;
    this.sound.update(dt, 1 - this.dayNight.sky.stars, clock.part === 'evening' || clock.night);
    this.leaves.update(this.focus);
    this.smoke.update(this.time);
    this.props.rowboat.position.y = -0.12 + Math.sin(this.time * 1.3) * 0.04;
    this.props.rowboat.rotation.z = Math.sin(this.time * 0.9) * 0.03;

    const target = this.player.moveTarget;
    this.marker.visible = target !== null;
    if (target) {
      this.marker.position.set(
        target.x,
        this.collision.groundHeight(target.x, target.z) + 0.05,
        target.z,
      );
      this.marker.scale.setScalar(1 + Math.sin(this.time * 6) * 0.12);
    }

    this.renderer.render(this.scene, this.camera);

    if (this.adaptive.update(dt * 1000)) this.applyPixelRatio();
    // On Auto, a device that can't hold 30 FPS even at the lowest resolution gets a lighter preset.
    const lower = this.lighterLevel();
    if (this.perf.update(dt * 1000, this.adaptive.atMin, lower !== null) && lower) {
      this.applyPreset(QUALITY_PRESETS[lower]);
      this.gathering.say(`Graphics set to ${QUALITY_PRESETS[lower].label} to keep things smooth`);
    }
    this.trackStats(dt);
  }

  private trackStats(dt: number): void {
    this.frames++;
    this.statsTimer += dt;
    this.zoneTimer += dt;
    if (this.zoneTimer > 0.5) {
      this.zoneTimer = 0;
      const z = zoneAt(this.player.x, this.player.z);
      if (z !== this.zone.value) this.zone.value = z;
      if (!this.hasMoved.value && this.input.hasMoved) this.hasMoved.value = true;
    }
    if (this.statsTimer >= 0.5) {
      const info = this.renderer.info.render;
      this.stats.value = {
        fps: Math.round(this.frames / this.statsTimer),
        frameMs: Math.round(this.adaptive.averageFrameMs * 10) / 10,
        pixelRatio: this.renderer.getPixelRatio(),
        drawCalls: info.calls,
        triangles: info.triangles,
        quality:
          this.qualitySetting === 'auto' ? `Auto · ${this.quality.label}` : this.quality.label,
        worstMs: this.perf.worstFrameMs,
      };
      this.frames = 0;
      this.statsTimer = 0;
    }
  }

  /** Keyboard shortcuts (development and hardware keyboards). */
  private handleKey(code: string): void {
    const b = this.building;
    if (code === 'KeyB') return this.toggleBuild();
    const digit = /^Digit([1-8])$/.exec(code);
    if (digit && !b.active) return this.hotbar.select(Number(digit[1]) - 1);
    if (!b.active) return;
    if (code === 'Escape') b.cancel();
    else if (code === 'KeyR') b.rotate(1);
    else if (code === 'KeyT') b.rotate(-1);
    else if (code === 'KeyG') b.cycleSnap();
    else if (code === 'Enter') b.confirm();
    else if (code === 'KeyM') b.startMove();
    else if (code === 'Delete' || code === 'Backspace') b.removeSelected();
  }

  /** The ground point under a screen position (CSS pixels), if any. */
  private groundAt(sx: number, sy: number): Vector3 | null {
    const el = this.renderer.domElement;
    this.ndc.set((sx / el.clientWidth) * 2 - 1, -(sy / el.clientHeight) * 2 + 1);
    this.raycaster.setFromCamera(this.ndc, this.camera);
    return this.groundHit(this.raycaster.ray.origin, this.raycaster.ray.direction);
  }

  /** Screen tap → find the ground point under it → walk there. */
  private handleTap(sx: number, sy: number): void {
    const el = this.renderer.domElement;
    this.ndc.set((sx / el.clientWidth) * 2 - 1, -(sy / el.clientHeight) * 2 + 1);
    this.raycaster.setFromCamera(this.ndc, this.camera);
    const { origin, direction } = this.raycaster.ray;
    // While the line is out, a tap on the scene hooks the fish (or reels in).
    if (this.fishing.active) {
      this.fishing.press();
      return;
    }
    const hit = this.groundHit(origin, direction);
    // Build mode: move the preview, or pick a structure (tapping open ground walks there).
    if (this.building.active) {
      const handled = this.building.handleTap(this.raycaster, hit);
      if (!handled && hit && !this.building.placing) this.player.moveTo(hit.x, hit.z);
      return;
    }
    // Tapping a storage chest walks there and opens it.
    if (this.building.handleTap(this.raycaster, hit)) {
      this.gathering.controller.setAutoNode(null);
      this.farming.controller.setAutoTile(null);
      this.fishing.controller.setAutoCast(null);
      this.animals.clearAuto();
      return;
    }
    // Tapping the market stall walks to the counter and opens the shop.
    if (hit && this.progression.handleTap(hit.x, hit.z)) {
      this.gathering.controller.setAutoNode(null);
      this.farming.controller.setAutoTile(null);
      this.fishing.controller.setAutoCast(null);
      this.animals.clearAuto();
      return;
    }
    this.progression.clearAuto();
    // Tapping an animal (or a laid egg) walks there and pets, feeds or collects.
    if (this.animals.handleTap(this.raycaster, hit)) {
      this.gathering.controller.setAutoNode(null);
      this.farming.controller.setAutoTile(null);
      this.fishing.controller.setAutoCast(null);
      return;
    }
    this.animals.clearAuto();
    // Tapping a tree, rock, branch or berry bush walks there and works it.
    const groundT = hit ? hit.distanceTo(origin) : null;
    // Tapping the water (the ray meets the surface before the lake or river bed): cast there.
    if (direction.y < 0) {
      const tw = (WATER_LEVEL - origin.y) / direction.y;
      if (groundT === null || tw < groundT - 0.05) {
        const wx = origin.x + direction.x * tw;
        const wz = origin.z + direction.z * tw;
        if (this.heightfield.sample(wx, wz) < WATER_LEVEL - 0.15) {
          if (this.fishing.handleWaterTap(wx, wz)) {
            this.gathering.controller.setAutoNode(null);
            this.farming.controller.setAutoTile(null);
            return;
          }
        }
      }
    }
    if (this.gathering.handleTap(origin, direction, groundT)) {
      this.farming.controller.setAutoTile(null);
      this.fishing.controller.setAutoCast(null);
      return;
    }
    // Tapping a plot on the farm walks there and works it (till, plant, water or harvest).
    if (hit && Math.hypot(hit.x - this.player.x, hit.z - this.player.z) < 30) {
      if (this.farming.handleTap(hit.x, hit.z)) {
        this.gathering.controller.setAutoNode(null);
        this.fishing.controller.setAutoCast(null);
        return;
      }
    }
    if (hit) {
      this.gathering.controller.setAutoNode(null);
      this.farming.controller.setAutoTile(null);
      this.fishing.controller.setAutoCast(null);
      this.player.moveTo(hit.x, hit.z);
    }
  }

  /** Ray-marches the heightfield (cheaper than raycasting the terrain mesh). */
  private groundHit(origin: Vector3, dir: Vector3): Vector3 | null {
    const p = origin.clone();
    let prevAbove = true;
    let t = 0;
    for (let i = 0; i < 600 && t < 200; i++) {
      t += 0.35;
      p.copy(origin).addScaledVector(dir, t);
      const above = p.y > this.collision.groundHeight(p.x, p.z);
      if (!above && prevAbove) {
        // Refine between the last two samples.
        let lo = t - 0.35;
        let hi = t;
        for (let k = 0; k < 8; k++) {
          const mid = (lo + hi) / 2;
          p.copy(origin).addScaledVector(dir, mid);
          if (p.y > this.collision.groundHeight(p.x, p.z)) lo = mid;
          else hi = mid;
        }
        return p.copy(origin).addScaledVector(dir, hi);
      }
      prevAbove = above;
    }
    return null;
  }

  // ---------------------------------------------------------------- settings & lifecycle

  setQuality(setting: QualitySetting): void {
    this.qualitySetting = setting;
    this.applyPreset(resolveQuality(setting, this.opts.device));
  }

  /** A lighter preset Auto may step down to, or null. */
  private lighterLevel(): QualityLevel | null {
    if (this.qualitySetting !== 'auto') return null;
    const i = QUALITY_LEVELS.indexOf(this.quality.level);
    return i > 0 ? QUALITY_LEVELS[i - 1]! : null;
  }

  private applyPreset(q: QualityPreset): void {
    this.perf.reset();
    const shadowsChanged = q.shadows !== this.quality.shadows;
    this.quality = q;
    this.env.applyQuality(q);
    this.vegetation.applyQuality(q);
    this.leaves.setCount(q.fallingLeaves);
    this.dayNight.setQuality(q);
    this.adaptive.configure(q.minPixelRatio, q.maxPixelRatio, q.pixelRatio);
    this.applyPixelRatio();
    if (shadowsChanged) {
      this.renderer.shadowMap.enabled = q.shadows;
      this.scene.traverse((o) => {
        const m = (o as Mesh).material as Material | Material[] | undefined;
        for (const mat of Array.isArray(m) ? m : m ? [m] : []) mat.needsUpdate = true;
      });
    }
  }

  private applyPixelRatio(): void {
    const device = window.devicePixelRatio || 1;
    this.renderer.setPixelRatio(Math.min(this.adaptive.value, device));
  }

  private resize(): void {
    const { clientWidth: w, clientHeight: h } = this.opts.container;
    if (w === 0 || h === 0) return;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    // Portrait phones would see too little; widen the view slightly on narrow screens.
    this.camera.fov = w / h < 1.4 ? 42 : 36;
    this.camera.updateProjectionMatrix();
  }

  private readonly onVisibility = (): void => {
    if (document.hidden) {
      this.loop.stop();
      void this.save();
    } else if (!this.contextLost) {
      this.perf.reset();
      this.loop.start();
    }
  };

  private readonly onPageHide = (): void => {
    void this.save();
  };

  /**
   * The system took the GPU away (memory pressure, a long time in the background). Mobile Safari
   * usually gives it back: pausing and calling preventDefault lets Three.js rebuild everything
   * on restore. If it hasn't come back after a few seconds, the UI offers a reload.
   */
  private readonly onContextLost = (e: Event): void => {
    e.preventDefault();
    this.contextLost = true;
    this.loop?.stop();
    void this.save();
    clearTimeout(this.contextTimer);
    this.contextTimer = setTimeout(() => {
      if (this.contextLost) this.opts.onContextLost?.();
    }, 4000);
  };

  private readonly onContextRestored = (): void => {
    this.contextLost = false;
    clearTimeout(this.contextTimer);
    // Three.js re-creates its GL state itself; resources upload again on the next frame.
    this.renderer.shadowMap.needsUpdate = true;
    this.applyPixelRatio();
    this.perf.reset();
    if (!document.hidden && !this.disposed) this.loop?.start();
    this.opts.onContextRestored?.();
  };

  /** For automated tests and the debug overlay. */
  get debug() {
    // eslint-disable-next-line @typescript-eslint/no-this-alias
    const self = this;
    return {
      player: this.player,
      rig: this.rig,
      collision: this.collision,
      renderer: this.renderer,
      gathering: this.gathering,
      farming: this.farming,
      fishing: this.fishing,
      building: this.building,
      animals: this.animals,
      progression: this.progression,
      hotbar: this.hotbar,
      dayNight: this.dayNight,
      scene: this.scene,
      camera: this.camera,
      model: this.model,
      loop: this.loop,
      save: () => this.save(),
      get playTime() {
        return self.playTime;
      },
      setPlayTime: (t: number) => {
        this.playTime = t;
      },
      teleport: (x: number, z: number) => {
        this.player.x = this.player.prevX = x;
        this.player.z = this.player.prevZ = z;
        this.player.y = this.player.prevY = this.collision.groundHeight(x, z);
      },
    };
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    if (
      this.gathering &&
      this.farming &&
      this.fishing &&
      this.building &&
      this.animals &&
      this.progression &&
      this.hotbar &&
      this.saves
    )
      void this.save();
    this.loop?.stop();
    for (const t of this.sleepTimers) clearTimeout(t);
    clearTimeout(this.contextTimer);
    document.removeEventListener('visibilitychange', this.onVisibility);
    window.removeEventListener('pagehide', this.onPageHide);
    this.building?.dispose();
    this.animals?.dispose();
    this.progression?.dispose();
    this.dayNight?.dispose();
    this.fishing?.dispose();
    this.farming?.dispose();
    this.gathering?.dispose();
    this.audio?.dispose();
    this.resizeObserver?.disconnect();
    this.input?.dispose();
    this.vegetation?.dispose();
    this.props?.dispose();
    this.smoke?.dispose();
    this.leaves?.dispose();
    this.model?.dispose();
    this.env?.dispose();
    this.scene.traverse((o) => {
      const mesh = o as Mesh;
      if (mesh.isMesh) {
        mesh.geometry.dispose();
        const m = mesh.material;
        for (const mat of Array.isArray(m) ? m : [m]) mat.dispose();
      }
    });
    if (this.renderer) {
      this.renderer.domElement.removeEventListener('webglcontextlost', this.onContextLost);
      this.renderer.domElement.removeEventListener('webglcontextrestored', this.onContextRestored);
      this.renderer.dispose();
      this.renderer.domElement.remove();
    }
  }
}

const wrap = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));
