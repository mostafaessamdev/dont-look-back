// Level 3 — The Flooded Sublevel.
// Mechanic: standing water. Wading is slow and loud, and the deep section is
// impassable until the sump pump is running. The pump needs the valve wrench
// from the flooded office; the hatch handle is in the dry side of storage.

export function buildLevel3() {
  const rooms = [], doors = [], props = [], lights = [], items = [], documents = [], gaps = [], triggers = [], hides = [], decals = [];

  const R = (o) => { rooms.push(o); return o; };
  const D = (o) => { doors.push(o); return o; };
  const P = (type, x, z, rot = 0, extra = {}) => { props.push({ type, x, z, rot, ...extra }); return props[props.length - 1]; };
  const L = (o) => { lights.push(o); };
  const I = (o) => { items.push(o); return items[items.length - 1]; };
  const DOC = (o) => { documents.push(o); return documents[documents.length - 1]; };

  const COR = { x0: 6, x1: 46, z0: -3.2, z1: 3.2 };

  // ---------------------------------------------------------------- landing (dry)
  R({ id: 'landing', x0: -2, x1: 6, z0: -5, z1: 5, h: 2.9, wall: 'concrete', floor: 'concrete', ceil: 'ceiling',
      doors: [{ side: 'x1', at: 0, w: 1.2 }] });
  P('bench', 1.2, 3.6, Math.PI);
  P('boxes', 4.2, -3.8, 0.4);
  L({ id: 'land-l1', type: 'bulb', x: 2.0, z: 0, y: 2.5, always: true, intensity: 4.0, color: 0xffd2a0, flicker: 0.2 });
  DOC({ title: 'Sublevel notice', body: 'SUBLEVEL 2 — CLOSED\n\nStanding water past the pump house. Do not enter alone.\n\nThe sump pump needs the valve wrench from the duty office. The wrench is on the desk. The hatch handle goes back on the pump house wall after use.\n\nIf the water reaches the light fittings, get out.' });

  // ---------------------------------------------------------------- flooded corridor
  R({ id: 'flood-corridor', ...COR, h: 2.8, wall: 'concrete', floor: 'concrete', ceil: 'ceiling', corridor: true });
  for (let x = 8; x <= 44; x += 6) {
    L({ id: 'fc' + x, type: 'fluorescent', x, z: 0, y: 2.65, power: false, color: 0x7fd8c8, intensity: 3.0, flicker: 0.6 });
  }
  P('pipes', 7.0, -2.8, 0);
  P('pipes', 30.0, 2.8, Math.PI);
  P('boxes', 12.5, 2.4, 0.3);
  P('boxes', 20.5, -2.5, -0.2);
  P('bin', 9.6, -2.6, 0);
  P('wardrobe', 16.2, -3.0, 0);
  P('wheelchair', 33.0, -1.6, 1.1);

  // duty office (wrench)
  R({ id: 'office', x0: 24, x1: 33, z0: -11, z1: -3.2, h: 2.7, wall: 'plaster', floor: 'concrete', ceil: 'ceiling',
      doors: [{ side: 'z1', at: 28.5, w: 1.1 }] });
  P('table', 28.5, -8.6, 0);
  P('chair', 27.4, -8.6, Math.PI / 2);
  P('filingcabinet', 25.0, -10.2, 0);
  P('document', 28.5, -8.6, 0.1, { doc: 1 });
  L({ id: 'off-l1', type: 'bulb', x: 28.5, z: -7.5, y: 2.4, power: true, intensity: 3.4, color: 0xbfd0ff, flicker: 0.5 });

  // pump house
  R({ id: 'pump-house', x0: 14, x1: 22, z0: 3.2, z1: 10.5, h: 2.7, wall: 'concrete', floor: 'concrete', ceil: 'ceiling',
      doors: [{ side: 'z0', at: 18, w: 1.2 }] });
  P('pipes', 15.0, 4.6, 0);
  P('pipes', 21.0, 9.4, Math.PI);
  P('boxes', 20.2, 5.0, 0.2);
  P('panel', 18.0, 10.1, 0, { valve: true, needs: 'valveWrench', consume: false, event: 'pumpStart', sets: 'hatch', once: true,
    toast: 'The pump bites, coughs, and starts pulling. The water begins to drop.', needText: 'The valve wheel is seized. A wrench would turn it.' });
  L({ id: 'pump-l1', type: 'bulb', x: 18, z: 8.4, y: 2.35, power: true, intensity: 2.6, color: 0xff9a5a, flicker: 0.7 });

  // storage (behind the deep water)
  R({ id: 'storage', x0: 36, x1: 46, z0: 3.2, z1: 11, h: 2.9, wall: 'concrete', floor: 'concrete', ceil: 'ceiling',
      doors: [{ side: 'z0', at: 41, w: 1.2 }] });
  P('shelf', 37.0, 9.4, 0);
  P('shelf', 44.6, 9.4, 0);
  P('boxes', 40.0, 5.2, 0.3);
  P('boxes', 43.0, 6.0, -0.4);
  P('morguedrawer', 45.4, 7.4, Math.PI / 2);
  L({ id: 'sto-l1', type: 'bulb', x: 41, z: 7.6, y: 2.5, power: true, intensity: 2.2, color: 0x9fe0d0, flicker: 0.9 });

  // hatch room (exit)
  R({ id: 'hatch-room', x0: 46, x1: 54, z0: -4, z1: 4, h: 3.0, wall: 'concrete', floor: 'concrete', ceil: 'ceiling',
      doors: [{ side: 'x0', at: 0, w: 1.2 }] });
  P('elevator', 53.6, 0, Math.PI / 2, { hatch: true, label: 'Open the hatch', needs: 'hatchHandle', toast: 'The hatch lifts onto the stairwell above.', needText: 'The hatch has no handle. It was taken off.' });
  P('pipes', 47.2, -3.4, 0);
  L({ id: 'hat-l1', type: 'bulb', x: 50, z: 0, y: 2.7, power: true, intensity: 3.2, color: 0x8ad8ff, flicker: 0.4 });

  // ---------------------------------------------------------------- items
  I({ id: 'valve-wrench', type: 'key', name: 'Valve wrench', key: 'valveWrench', x: 28.5, z: -8.6, y: 1.0, sets: 'pump' });
  I({ id: 'hatch-handle', type: 'key', name: 'Hatch handle', key: 'hatchHandle', x: 38.2, z: 4.6, y: 1.0 });
  I({ id: 'bat-f1', name: 'Battery', key: 'battery', x: 10.4, z: 2.2, y: 0.9 });
  I({ id: 'bat-f2', name: 'Battery', key: 'battery', x: 34.0, z: -1.6, y: 0.9 });
  I({ id: 'bat-f3', name: 'Battery', key: 'battery', x: 47.4, z: 3.0, y: 0.9 });

  // ---------------------------------------------------------------- water
  // rects are {x0,x1,z0,z1, level (m of water when full), drained (m when pumped)}
  const water = [
    { x0: 6, x1: 34, z0: -3.2, z1: 3.2, level: 0.5, drained: 0.12 },
    { x0: 34, x1: 46, z0: -3.2, z1: 3.2, level: 1.75, drained: 0.35, deep: true },
    { x0: 36, x1: 46, z0: 3.2, z1: 11, level: 0.6, drained: 0.2 },
    { x0: 46, x1: 54, z0: -4, z1: 4, level: 0.7, drained: 0.15 },
    { x0: 24, x1: 33, z0: -11, z1: -3.2, level: 0.35, drained: 0.1 },
  ];

  // ---------------------------------------------------------------- triggers
  triggers.push({ id: 'tg-wade', x0: 6, z0: -3.2, x1: 10, z1: 3.2, event: 'firstWade', once: true });
  triggers.push({ id: 'tg-deep', x0: 33, z0: -3.2, x1: 35, z1: 3.2, event: 'deepWater', once: true });
  triggers.push({ id: 'tg-body', x0: 36, z0: 3.2, x1: 46, z1: 11, event: 'submergedBody', once: true });

  return {
    id: 'level3',
    // permanent floor of light: the level never goes black, torch or not
    ambient: { color: 0x5f9aa4, intensity: 1.90, sky: 0x6fa9b2, ground: 0x1b2426, hemi: 1.60, strip: { color: 0x62a9b0, intensity: 34, gap: 12 } },
    title: 'The Flooded Sublevel',
    name: 'The Flooded Sublevel',
    next: 'level4',
    start: { x: 0.4, z: 0.0, yaw: -Math.PI / 2 },
    rooms, doors, props, lights, items, documents, gaps, triggers, hides, decals, water,
    corridor: COR,
    exit: { x: 53.2, z: 0, yaw: -Math.PI / 2 },
    ambience: 'flood',
    objectives: {
      start: 'Get to the pump house. The water is rising.',
      pump: 'Turn the valve. The wrench is in the duty office.',
      hatch: 'The hatch handle is in storage. Get it and climb out.',
    },
  };
}
