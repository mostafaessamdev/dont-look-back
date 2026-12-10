// Level 5 — The Roof.
// Mechanic: this one is drawn to light. Keep the torch off and it loses you;
// switch it on and it comes straight down the beam. The last stretch is the
// roof itself, where you have nowhere to hide but the dark.

export function buildLevel5() {
  const rooms = [], doors = [], props = [], lights = [], items = [], documents = [], gaps = [], triggers = [], hides = [], decals = [];

  const R = (o) => { rooms.push(o); return o; };
  const D = (o) => { doors.push(o); return o; };
  const P = (type, x, z, rot = 0, extra = {}) => { props.push({ type, x, z, rot, ...extra }); return props[props.length - 1]; };
  const L = (o) => { lights.push(o); };
  const I = (o) => { items.push(o); return items[items.length - 1]; };
  const DOC = (o) => { documents.push(o); return documents[documents.length - 1]; };

  // ---------------------------------------------------------------- lift head
  R({ id: 'lift-head', x0: -30, x1: -21, z0: -6, z1: 6, h: 3.0, wall: 'concrete', floor: 'concrete', ceil: 'ceiling',
      doors: [{ side: 'x1', at: 0, w: 1.2 }] });
  P('bench', -28.6, 3.4, Math.PI / 2);
  P('boxes', -28.4, -4.2, 0.4);
  P('bin', -22.0, 5.2, 0);
  L({ id: 'lh-l1', type: 'bulb', x: -25.5, z: 0, y: 2.6, always: true, intensity: 2.8, color: 0xffc890, flicker: 0.4 });
  DOC({ title: 'Roof access note', body: 'Roof access, night shift.\n\nKeep the torch off on the roof level. I know how that sounds.\n\nThere is one of them on the roof and it comes to the light. I watched it cross forty metres of gravel because I turned my lamp on to check the winch.\n\nThe winch power is in the plant room. Kill it, take the roof key off the hook by the winch, and go up. Do not stop on the roof to look at the view.' });

  // ---------------------------------------------------------------- service corridor
  R({ id: 'service', x0: -20, x1: 12, z0: -2.4, z1: 2.4, h: 2.8, wall: 'concrete', floor: 'concrete', ceil: 'ceiling', corridor: true });
  for (let x = -18; x <= 10; x += 7) {
    L({ id: 'svc' + x, type: 'fluorescent', x, z: 0, y: 2.6, power: false, color: 0xbfd6ff, intensity: 2.6, flicker: 0.7 });
  }
  P('pipes', -19.0, -2.2, 0);
  P('pipes', 4.0, 2.2, Math.PI);
  P('boxes', -8.0, 2.0, 0.3);
  P('firehose', 11.6, -2.0, Math.PI);
  P('wheelchair', -14.0, -1.6, 0.8);

  // ---------------------------------------------------------------- plant room
  R({ id: 'plant', x0: -14, x1: -3, z0: 2.4, z1: 11, h: 3.2, wall: 'concrete', floor: 'concrete', ceil: 'ceiling',
      doors: [{ side: 'z0', at: -9, w: 1.2 }] });
  P('boiler', -12.6, 8.6, 0);
  P('pipes', -4.2, 6.0, Math.PI);
  P('boxes', -6.0, 9.6, 0.2);
  P('panel', -9.0, 10.6, 0, { label: 'Winch breaker', event: 'winchCut', sets: 'roof', once: true,
    toast: 'The winch dies. Somewhere above you, the roof door goes slack.', needText: '' });
  P('bulletin', -3.4, 4.0, Math.PI / 2);
  L({ id: 'plant-l1', type: 'bulb', x: -9, z: 7, y: 2.9, power: true, intensity: 3.2, color: 0xffa050, flicker: 0.6 });

  // ---------------------------------------------------------------- stair head to the roof
  R({ id: 'stair-head', x0: 14, x1: 22, z0: -5, z1: 5, h: 3.4, wall: 'concrete', floor: 'concrete', ceil: 'ceiling',
      doors: [{ side: 'x0', at: 0, w: 1.2 }] });
  P('elevator', 21.7, 0, Math.PI / 2, { roofDoor: true, label: 'Open the roof door', needs: 'roofKey', toast: 'The roof door swings open onto cold air.', needText: 'The roof door is bolted. A key hangs by the winch.' });
  P('pipes', 14.4, 4.2, 0);
  L({ id: 'sh-l1', type: 'bulb', x: 18, z: 0, y: 3.0, always: true, intensity: 2.2, color: 0x8fd0ff, flicker: 0.5 });

  // ---------------------------------------------------------------- the roof
  // low parapet walls and a very high dark ceiling stand in for open sky
  R({ id: 'roof', x0: 24, x1: 46, z0: -15, z1: 15, h: 1.1, ceilH: 17, wall: 'concrete', floor: 'concrete', floorRep: [9, 12], ceil: 'night',
      doors: [{ side: 'x0', at: 0, w: 1.4 }] });
  P('pipes', 26.0, -13.6, 0);
  P('pipes', 44.0, 13.6, Math.PI);
  P('boxes', 40.0, -10.0, 0.4);
  P('boxes', 33.0, 11.0, 0.2);
  P('radiator', 45.4, 4.0, -Math.PI / 2);
  P('bench', 30.0, -12.0, 0);
  // cold moonlight spread across the roof so the parapet and the vents read
  for (const [mx, mz] of [[30, -8], [40, 6], [44, -11]]) {
    L({ id: 'roof-m' + mx, type: 'moon', x: mx, z: mz, y: 6.0, always: true, intensity: 34, dist: 34, color: 0x7f96c8 });
  }
  // roof clutter: vents, AC housings, a water tank base
  P('pipes', 28.0, -6.0, 0);
  P('pipes', 38.0, 8.0, Math.PI);
  P('boxes', 35.0, -8.0, 0.1);
  P('boxes', 36.4, -8.6, 0.6);
  P('boxes', 42.0, 8.0, 0.2);
  P('shelf', 44.4, -12.0, -Math.PI / 2);
  P('plant', 25.6, 13.6, 0);

  // ---------------------------------------------------------------- items
  I({ id: 'roof-key', type: 'key', name: 'Roof key', key: 'roofKey', x: -11.0, z: 9.4, y: 1.0 });
  I({ id: 'bat-r1', name: 'Battery', key: 'battery', x: -24.0, z: -5.0, y: 0.9 });
  I({ id: 'bat-r2', name: 'Battery', key: 'battery', x: 2.0, z: -1.6, y: 0.9 });
  I({ id: 'bat-r3', name: 'Battery', key: 'battery', x: 38.0, z: 6.0, y: 0.9 });

  // ---------------------------------------------------------------- triggers
  triggers.push({ id: 'tg-roof-step', x0: 24, z0: -15, x1: 46, z1: 15, event: 'roofArrival', once: true });
  triggers.push({ id: 'tg-lift-head', x0: -30, z0: -6, x1: -24, z1: 6, event: 'roofLevelStart', once: true });

  return {
    id: 'level5',
    // permanent floor of light: the level never goes black, torch or not
    ambient: { color: 0x63809f, intensity: 1.75, sky: 0x7f97c0, ground: 0x232b3a, hemi: 1.45, strip: { color: 0x8fa8c8, intensity: 22, gap: 16 } },
    title: 'The Roof',
    name: 'The Roof',
    next: null,
    start: { x: -28.6, z: 0.0, yaw: -Math.PI / 2 },
    rooms, doors, props, lights, items, documents, gaps, triggers, hides, decals,
    corridor: { x0: -30, x1: 46, z0: -2.4, z1: 2.4 },
    enemyMode: 'moth',
    fogScale: 0.34,
    skyLight: 1.45,
    fogColor: 0x0d1626,
    exit: { x: 21.4, z: 0, yaw: -Math.PI / 2 },
    ambience: 'roof',
    objectives: {
      start: 'Kill the winch in the plant room and take the roof key. Keep the torch off up here.',
      roof: 'The roof door is open. Go.',
    },
  };
}
