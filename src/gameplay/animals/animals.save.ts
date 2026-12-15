import { ANIMALS, isAnimalKind, MAX_FRIENDSHIP } from '../../data/animals';
import {
  type AnimalHome,
  type AnimalsState,
  type AnimalState,
  createAnimalsState,
} from './animals.system';

/**
 * Saved form: one compact record per animal.
 * [id, kind, name, home, x, z, friendship, produce, ready, eggX|null, eggZ|null, pettedDay, fedDay]
 */
export type AnimalRecord = [
  number,
  string,
  string,
  string,
  number,
  number,
  number,
  number,
  boolean,
  number | null,
  number | null,
  number,
  number,
];

export interface AnimalsSave {
  readonly animals: AnimalRecord[];
  readonly nextId: number;
  /** Built coops up to this structure id already got their hens. */
  readonly stockedCoops: number;
}

const r2 = (v: number) => Math.round(v * 100) / 100;

export function serializeAnimals(state: AnimalsState): AnimalsSave {
  return {
    nextId: state.nextId,
    stockedCoops: state.stockedCoops,
    animals: [...state.animals.values()].map((a) => [
      a.id,
      a.kind,
      a.name,
      a.home,
      r2(a.x),
      r2(a.z),
      a.friendship,
      r2(a.produce),
      a.ready,
      a.egg ? r2(a.egg.x) : null,
      a.egg ? r2(a.egg.z) : null,
      a.pettedDay,
      a.fedDay,
    ]),
  };
}

const isHome = (v: unknown): v is AnimalHome =>
  v === 'pasture' || v === 'lake' || (typeof v === 'string' && /^coop:\d+$/.test(v));
const finite = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

/** Rebuilds the animals from a save, dropping anything malformed. Null = never saved. */
export function deserializeAnimals(data: unknown): AnimalsState | null {
  if (!data || typeof data !== 'object') return null;
  const { animals, nextId, stockedCoops } = data as {
    animals?: unknown;
    nextId?: unknown;
    stockedCoops?: unknown;
  };
  if (!Array.isArray(animals)) return null;
  const state = createAnimalsState();
  for (const raw of animals) {
    if (!Array.isArray(raw)) continue;
    const [id, kind, name, home, x, z, friendship, produce, ready, ex, ez, petted, fed] =
      raw as unknown[];
    if (!finite(id) || !isAnimalKind(kind) || !isHome(home) || !finite(x) || !finite(z)) continue;
    if (state.animals.has(id)) continue;
    const a: AnimalState = {
      id,
      kind,
      name: typeof name === 'string' && name ? name.slice(0, 24) : ANIMALS[kind].name,
      home,
      x,
      z,
      yaw: 0,
      friendship: finite(friendship) ? Math.min(Math.max(friendship, 0), MAX_FRIENDSHIP) : 0,
      produce: finite(produce) ? Math.max(produce, 0) : 0,
      ready: ready === true,
      egg: finite(ex) && finite(ez) ? { x: ex, z: ez } : null,
      pettedDay: finite(petted) ? petted : 0,
      fedDay: finite(fed) ? fed : 0,
    };
    state.animals.set(id, a);
  }
  const maxId = Math.max(0, ...state.animals.keys());
  state.nextId = finite(nextId) && nextId > maxId ? nextId : maxId + 1;
  state.stockedCoops = finite(stockedCoops) ? Math.max(0, stockedCoops) : 0;
  return state;
}
