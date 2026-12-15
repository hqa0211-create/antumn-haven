import { describe, expect, it } from 'vitest';
import { ANIMALS, CHICKENS_PER_COOP, MAX_FRIENDSHIP } from '@/data/animals';
import { deserializeAnimals, serializeAnimals } from '@/gameplay/animals/animals.save';
import {
  actionFor,
  addAnimal,
  advanceProduction,
  collect,
  coopWithRoom,
  createAnimalsState,
  feed,
  pet,
  rehomeChickens,
} from '@/gameplay/animals/animals.system';
import { createInventory } from '@/gameplay/inventory/inventory.state';
import { addItem, countItem } from '@/gameplay/inventory/inventory.system';

describe('farm animals', () => {
  it('produces on a timer and offers the product first', () => {
    const s = createAnimalsState();
    const cow = addAnimal(s, 'cow', 'pasture', 0, 0);
    expect(actionFor(cow, 1, false)).toBe('pet');
    expect(advanceProduction(s, ANIMALS.cow.produceSeconds - 1)).toHaveLength(0);
    const done = advanceProduction(s, 2);
    expect(done).toEqual([cow]);
    expect(actionFor(cow, 1, false)).toBe('collect');
  });

  it('collects into the bag, and refuses when the bag is full', () => {
    const s = createAnimalsState();
    const hen = addAnimal(s, 'chicken', 'pasture', 0, 0, true);
    hen.egg = { x: 1, z: 1 };
    const inv = createInventory(1);
    addItem(inv, 'stone', 99);
    expect(collect(s, hen.id, inv, 0.5)).toEqual({ ok: false, reason: 'bag-full' });
    const roomy = createInventory(4);
    const res = collect(s, hen.id, roomy, 0.5);
    expect(res).toEqual({ ok: true, item: 'egg', qty: 1, bonus: false });
    expect(hen.ready).toBe(false);
    expect(hen.egg).toBeNull();
    expect(collect(s, hen.id, roomy, 0.5)).toEqual({ ok: false, reason: 'not-ready' });
  });

  it('gives a bonus product to well-loved animals', () => {
    const s = createAnimalsState();
    const sheep = addAnimal(s, 'sheep', 'pasture', 0, 0, true);
    sheep.friendship = MAX_FRIENDSHIP;
    const inv = createInventory(4);
    const res = collect(s, sheep.id, inv, 0.1);
    expect(res.ok && res.bonus).toBe(true);
    expect(countItem(inv, 'wool')).toBe(2);
  });

  it('can be petted and fed once a day; feeding takes wheat and speeds things up', () => {
    const s = createAnimalsState();
    const cow = addAnimal(s, 'cow', 'pasture', 0, 0);
    expect(pet(s, cow.id, 1)).toBe(true);
    expect(pet(s, cow.id, 1)).toBe(false);
    expect(cow.friendship).toBe(0.5);
    const inv = createInventory(4);
    expect(feed(s, cow.id, 1, inv)).toBe(false);
    addItem(inv, 'wheat', 2);
    expect(actionFor(cow, 1, true)).toBe('feed');
    expect(feed(s, cow.id, 1, inv)).toBe(true);
    expect(countItem(inv, 'wheat')).toBe(1);
    expect(cow.produce).toBeCloseTo(ANIMALS.cow.produceSeconds / 2, 5);
    expect(feed(s, cow.id, 1, inv)).toBe(false);
    expect(actionFor(cow, 1, true)).toBeNull();
    expect(pet(s, cow.id, 2)).toBe(true);
  });

  it('houses hens in coops with room and sends them home when a coop is removed', () => {
    const s = createAnimalsState();
    for (let i = 0; i < CHICKENS_PER_COOP; i++) addAnimal(s, 'chicken', 'pasture', 0, 0);
    expect(coopWithRoom(s, [])).toBeNull();
    expect(coopWithRoom(s, [7])).toBe('coop:7');
    const hen = addAnimal(s, 'chicken', 'coop:7', 0, 0);
    expect(rehomeChickens(s, [7])).toHaveLength(0);
    expect(rehomeChickens(s, [])).toEqual([hen]);
    expect(hen.home).toBe('pasture');
  });

  it('names animals and round-trips through the save', () => {
    const s = createAnimalsState();
    const a = addAnimal(s, 'duck', 'lake', 3, 4, true);
    a.egg = { x: 5, z: 6 };
    a.friendship = 2.5;
    a.pettedDay = 4;
    addAnimal(s, 'duck', 'lake', 1, 1);
    s.stockedCoops = 12;
    expect(a.name).toBe(ANIMALS.duck.names[0]);
    const back = deserializeAnimals(JSON.parse(JSON.stringify(serializeAnimals(s))))!;
    expect(back.animals.size).toBe(2);
    expect(back.nextId).toBe(s.nextId);
    expect(back.stockedCoops).toBe(12);
    const b = back.animals.get(a.id)!;
    expect(b).toMatchObject({
      kind: 'duck',
      name: a.name,
      ready: true,
      friendship: 2.5,
      pettedDay: 4,
    });
    expect(b.egg).toEqual({ x: 5, z: 6 });
    expect(deserializeAnimals(null)).toBeNull();
    expect(
      deserializeAnimals({ animals: [[1, 'dragon', 'x', 'pasture', 0, 0]] })!.animals.size,
    ).toBe(0);
  });
});
