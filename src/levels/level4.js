// Level 4 — The Boiler House.
// Mechanic: the thing down here is blind. It cannot see your torch, it only
// hears you. Sprinting or wading through coal brings it. The steam valves are
// the only weapon you have: crack one open and it goes to the noise instead.

export function buildLevel4() {
  const rooms = [], doors = [], props = [], lights = [], items = [], documents = [], gaps = [], triggers = [], hides = [], decals = [];

  const R = (o) => { rooms.push(o); return o; };
  const D = (o) => { doors.push(o); return o; };
  const P = (type, x, z, rot = 0, extra = {}) => { props.push({ type, x, z, rot, ...extra }); return props[props.length - 1]; };
  const L = (o) => { lights.push(o); };
  const I = (o) => { items.push(o); return items[items.length - 1]; };
  const DOC = (o) => { documents.push(o); return documents[documents.length - 1]; };

  // ---------------------------------------------------------------- coal bunker
  R({ id: 'bunker', x0: -30, x1: -18, z0: -7, z1: 7, h: 3.4, wall: 'concrete', floor: 'concrete', ceil: 'ceiling',
      doors: [{ side: 'x1', at: 0, w: 1.3 }] });
  P('coalpile', -27.0, -4.4, 0);
  P('coalpile', -26.2, 4.2, 1.1);
  P('boxes', -22.0, -5.6, 0.3);
  P('bench', -29.0, 5.4, Math.PI / 2);
  P('bin', -19.4, 6.2, 0);
  L({ id: 'bunk-l1', type: 'bulb', x: -24, z: 0, y: 2.9, always: true, intensity: 3.0, color: 0xffb066, flicker: 0.35 });
  DOC({ title: 'Shift note', body: 'Boiler house, night shift.\n\nWhatever is down here does not look at the torch. I put the beam right in its face and it kept walking past me, then it turned when I stepped on the coal.\n\nIt hears. That is all it does.\n\nThere is a keyring in the control room for the freight lift. The boiler will not light without it either, the ignition is keyed.\n\nIf you have to cross the hall, crack a steam valve and let it go to the noise instead of you.' });

  // ---------------------------------------------------------------- boiler hall
  R({ id: 'boiler-hall', x0: -17, x1: 1, z0: -12, z1: 12, h: 4.2, wall: 'concrete', floor: 'concrete', ceil: 'ceiling',
      doors: [{ side: 'x0', at: 0, w: 1.3 }, { side: 'x1', at: -8, w: 1.2 }, { side: 'x1', at: 8, w: 1.2 }, { side: 'z1', at: -8, w: 1.2 }] });
  P('boiler', -8.0, -9.2, 0);
  P('boiler', -8.0, 9.2, Math.PI);
  P('coalpile', -14.0, 10.4, 0.4);
  P('pipes', -16.2, 4.0, 0);
  P('pipes', -16.2, -4.0, 0);
  P('pipes', -2.0, 11.4, 0);
  P('boxes', -12.0, -10.4, 0.2);
  P('panel', 0.0, -8.0, -Math.PI / 2, { valve: true, label: 'Boiler ignition', needs: 'liftKey', consume: false, event: 'boilerStart', sets: 'escape', once: true,
    toast: 'The boiler takes the fuel and roars up. Every light in the hall comes on.', needText: 'Keyed ignition. The lift keyring from the control room should fit.' });
  // steam valves: crack one open to pull the listener away
  P('panel', -6.0, 11.3, Math.PI, { valve: true, label: 'Steam valve', event: 'steamVent', once: false, toast: 'The valve screams and the hall fills with steam.', needText: '' });
  P('panel', 0.0, 11.3, Math.PI, { valve: true, label: 'Steam valve', event: 'steamVent', once: false, toast: 'The valve screams and the hall fills with steam.', needText: '' });
  for (let x = -14; x <= -2; x += 6) {
    L({ id: 'hall' + x, type: 'bulb', x, z: 0, y: 3.8, power: true, intensity: 3.6, color: 0xff8a3c, flicker: 0.55 });
  }
  L({ id: 'hall-l2', type: 'bulb', x: -8, z: -6, y: 3.8, always: true, intensity: 1.6, color: 0xff3020 });

  // ---------------------------------------------------------------- control room
  R({ id: 'control', x0: 3, x1: 12, z0: -12, z1: -4, h: 3.0, wall: 'plaster', floor: 'concrete', ceil: 'ceiling',
      doors: [{ side: 'x0', at: -8, w: 1.2 }] });
  P('table', 7.5, -9.0, 0);
  P('chair', 6.2, -9.0, Math.PI / 2);
  P('bulletin', 11.8, -8.0, -Math.PI / 2);
  P('filingcabinet', 4.2, -11.2, 0);
  P('radiator', 11.8, -10.6, -Math.PI / 2);
  P('document', 7.5, -9.0, 0.1, { doc: 1 });
  L({ id: 'ctrl-l1', type: 'fluorescent', x: 7.5, z: -8, y: 2.7, power: true, intensity: 3.4, color: 0xcfe0ff, flicker: 0.6 });

  // ---------------------------------------------------------------- valve gallery
  R({ id: 'gallery', x0: 3, x1: 12, z0: 4, z1: 12, h: 3.0, wall: 'concrete', floor: 'concrete', ceil: 'ceiling',
      doors: [{ side: 'x0', at: 8, w: 1.2 }] });
  P('pipes', 3.4, 8.0, 0);
  P('pipes', 11.6, 6.0, Math.PI);
  P('boxes', 6.0, 10.6, 0.3);
  P('firehose', 11.8, 10.0, -Math.PI / 2);
  L({ id: 'gal-l1', type: 'bulb', x: 7.5, z: 8, y: 2.7, power: true, intensity: 2.6, color: 0x9fffd0, flicker: 0.8 });

  // ---------------------------------------------------------------- freight lift
  R({ id: 'lift', x0: 14, x1: 24, z0: -6, z1: 6, h: 4.0, wall: 'concrete', floor: 'concrete', ceil: 'ceiling',
      doors: [{ side: 'x0', at: -8, w: 1.2 }] });
  P('elevator', 23.7, 0, Math.PI / 2, { label: 'Call the freight lift', needs: 'liftKey', toast: 'The freight lift grinds up towards the roof.', needText: 'The lift is dead without the keyring.' });
  P('boxes', 16.0, -4.2, 0.2);
  P('pipes', 14.6, 4.6, 0);
  L({ id: 'lift-l1', type: 'bulb', x: 19, z: 0, y: 3.4, always: true, intensity: 2.4, color: 0xffc070, flicker: 0.5 });

  // ---------------------------------------------------------------- items
  I({ id: 'lift-keyring', type: 'key', name: 'Lift keyring', key: 'liftKey', x: 7.5, z: -9.0, y: 1.0, sets: 'boiler' });
  I({ id: 'bat-b1', name: 'Battery', key: 'battery', x: -24.0, z: -6.0, y: 0.9 });
  I({ id: 'bat-b2', name: 'Battery', key: 'battery', x: -2.0, z: 6.0, y: 0.9 });
  I({ id: 'bat-b3', name: 'Battery', key: 'battery', x: 9.0, z: 6.0, y: 0.9 });

  // ---------------------------------------------------------------- triggers
  triggers.push({ id: 'tg-coal', x0: -30, z0: -7, x1: -18, z1: 7, event: 'coalSteps', once: true });
  triggers.push({ id: 'tg-hallfirst', x0: -17, z0: -12, x1: -10, z1: 12, event: 'listenerFirst', once: true });

  return {
    id: 'level4',
    // permanent floor of light: the level never goes black, torch or not
    ambient: { color: 0x7a5f40, intensity: 1.30, sky: 0x8f7048, ground: 0x1d160e, hemi: 1.10, strip: { color: 0xb9772f, intensity: 28, gap: 12 } },
    title: 'The Boiler House',
    name: 'The Boiler House',
    next: 'level5',
    start: { x: -28.6, z: 0.0, yaw: -Math.PI / 2 },
    rooms, doors, props, lights, items, documents, gaps, triggers, hides, decals,
    corridor: { x0: -30, x1: 24, z0: -2.2, z1: 2.2 },
    enemyMode: 'blind',
    exit: { x: 23.4, z: 0, yaw: -Math.PI / 2 },
    ambience: 'boiler',
    objectives: {
      start: 'Find the lift keyring in the control room. It is blind down here, so keep quiet.',
      boiler: 'Light the boiler. The ignition is keyed.',
      escape: 'The freight lift is live. Get out.',
    },
  };
}
