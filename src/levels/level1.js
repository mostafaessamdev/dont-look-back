// Level 1 — The Abandoned Apartment.  Data only: rooms, doors, props, lights, items.
// Coordinates are metres on the XZ plane, y up.  side codes: z0 = lower z edge, z1 = upper z edge, x0, x1.

export function buildLevel1() {
  const rooms = [], doors = [], props = [], lights = [], items = [], gaps = [], triggers = [], hides = [], decals = [];

  const R = (o) => { rooms.push(o); return o; };
  const D = (o) => { doors.push(o); return o; };
  const P = (type, x, z, rot = 0, extra = {}) => { props.push({ type, x, z, rot, ...extra }); return props[props.length - 1]; };
  const L = (o) => { lights.push(o); };
  const I = (o) => { items.push(o); return items[items.length - 1]; };

  // ---------------------------------------------------------------- corridor
  const COR = { x0: -26, x1: 26, z0: -1.7, z1: 1.7 };
  R({ id: 'corridor', ...COR, h: 3.05, wall: 'concrete', floor: 'tile', ceil: 'ceiling', ceilH: 3.05, corridor: true });

  // ---------------------------------------------------------------- apartments, north side
  function aptN(id, x0, w, opt = {}) {
    const x1 = x0 + w, split = -6.4;
    const doorX = x0 + w * 0.52;
    const bedGapX = x0 + w * 0.26;
    const bathGapX = x0 + w * 0.84;
    R({
      id: id + '-living', x0, x1, z0: -9.7, z1: -1.7, h: 2.72, wall: opt.wall || 'plaster',
      floor: opt.floor || 'floor', ceil: 'ceiling',
      doors: [{ side: 'z1', at: doorX, w: 1.02 }, { side: 'z0', at: bedGapX, w: 0.95 }, { side: 'z0', at: bathGapX, w: 0.78 }],
    });
    R({
      id: id + '-bed', x0, z0: -9.7, x1: x0 + w * 0.62, z1: split, h: 2.72, wall: 'wallpaper',
      floor: opt.floor || 'carpet', ceil: 'ceiling',
      doors: [{ side: 'z1', at: bedGapX, w: 0.95 }],
    });
    R({
      id: id + '-bath', x0: x0 + w * 0.62, z0: -9.7, x1, z1: split, h: 2.5, wall: 'tile',
      floor: 'tile', ceil: 'ceiling',
      doors: [{ side: 'z1', at: bathGapX, w: 0.78 }],
    });
    D({ id: id + '-door', x: doorX, z: COR.z0, axis: 'x', w: 1.02, type: 'wood', room: id + '-living', label: 'Apartment ' + id.slice(1), hint: id === 'a101' ? 'The maintenance key is on the nightstand in the back room.' : (id === 'a103' ? 'Key 404 is on the nightstand in the back room.' : undefined) });
    return { x0, x1, doorX, bedGapX, bathGapX };
  }

  const A101 = aptN('a101', -25.6, 10.2);
  const A102 = aptN('a102', -14.6, 9.4, { floor: 'carpet' });
  const A103 = aptN('a103', -4.4, 9.2);
  const A104 = aptN('a104', 5.6, 8.6, { floor: 'carpet' });

  // ---------------------------------------------------------------- Room 404 (single large room, north-east)
  const R404X0 = 15.0, R404X1 = 25.6;
  R({
    id: 'r404', x0: R404X0, z0: -9.7, x1: R404X1, z1: -1.7, h: 2.72, wall: 'wallpaper', floor: 'carpet', ceil: 'ceiling',
    doors: [{ side: 'z1', at: 20.3, w: 1.05 }],
  });
  D({ id: 'r404-door', x: 20.3, z: COR.z0, axis: 'x', w: 1.05, type: 'wood', locked: 'key404', room: 'r404', label: 'Room 404', number: '404' });

  // ---------------------------------------------------------------- apartments, south side
  function aptS(id, x0, w, opt = {}) {
    const x1 = x0 + w, split = 6.4;
    const doorX = x0 + w * 0.5;
    const bedGapX = x0 + w * 0.28;
    const bathGapX = x0 + w * 0.84;
    R({
      id: id + '-living', x0, x1, z0: 1.7, z1: 9.7, h: 2.72, wall: opt.wall || 'plaster',
      floor: opt.floor || 'floor', ceil: 'ceiling',
      doors: [{ side: 'z0', at: doorX, w: 1.02 }, { side: 'z1', at: bedGapX, w: 0.95 }, { side: 'z1', at: bathGapX, w: 0.78 }],
    });
    R({
      id: id + '-bed', x0, z0: split, x1: x0 + w * 0.62, z1: 9.7, h: 2.72, wall: 'wallpaper',
      floor: opt.floor || 'carpet', ceil: 'ceiling',
      doors: [{ side: 'z0', at: bedGapX, w: 0.95 }],
    });
    R({
      id: id + '-bath', x0: x0 + w * 0.62, z0: split, x1, z1: 9.7, h: 2.5, wall: 'tile',
      floor: 'tile', ceil: 'ceiling',
      doors: [{ side: 'z0', at: bathGapX, w: 0.78 }],
    });
    D({ id: id + '-door', x: doorX, z: COR.z1, axis: 'x', w: 1.02, type: 'wood', room: id + '-living', label: 'Apartment ' + id.slice(1), hint: id === 'a101' ? 'The maintenance key is on the nightstand in the back room.' : (id === 'a103' ? 'Key 404 is on the nightstand in the back room.' : undefined) });
    return { x0, x1, doorX, bedGapX, bathGapX };
  }

  const A201 = aptS('a201', -25.6, 9.0);
  const A202 = aptS('a202', -15.8, 9.0, { floor: 'carpet' });

  // ---------------------------------------------------------------- maintenance room (south, centre)
  R({
    id: 'maint', x0: -6.0, z0: 1.7, x1: 1.4, z1: 8.4, h: 2.6, wall: 'concrete', floor: 'tile', ceil: 'ceiling',
    doors: [{ side: 'z0', at: -2.2, w: 1.0 }],
  });
  D({ id: 'maint-door', x: -2.2, z: COR.z1, axis: 'x', w: 1.0, type: 'metal', locked: 'maintKey', room: 'maint', label: 'Maintenance' });

  // ---------------------------------------------------------------- apartment 203 (south)
  const A203 = aptS('a203', 2.2, 7.4);

  // ---------------------------------------------------------------- lobby + stairwell (south-east)
  R({
    id: 'lobby', x0: 10.4, z0: 1.7, x1: 25.6, z1: 9.7, h: 3.0, wall: 'concrete', floor: 'tile', ceil: 'ceiling',
    doors: [{ side: 'z0', at: 12.6, w: 1.6 }],
  });

  // ================================================================ props
  // corridor
  P('radiator', -23.0, -1.45, 0);
  P('bench', -17.5, 1.35, 0);
  P('boxes', 8.0, -1.2, 0.2);
  P('trash', 14.2, 1.2, 0);
  P('bulletin', -8.0, -1.68, 0);       // notice board with papers
  P('plant', -12.0, -1.3, 0);
  P('radiator', 3.2, 1.45, 0);
  P('firehose', 16.4, -1.68, 0);

  // 101 — living (kitchenette + sofa)
  P('kitchenCounter', A101.x0 + 2.4, -9.15, 0);
  P('fridge', A101.x0 + 4.9, -9.05, 0);
  P('table', A101.x0 + 5.6, -5.0, 0.1);
  P('chair', A101.x0 + 5.6, -4.0, Math.PI);
  P('sofa', A101.x0 + 8.6, -3.4, Math.PI / 2);
  P('tv', A101.x0 + 8.9, -6.0, -Math.PI / 2);
  P('lamp', A101.x0 + 1.0, -3.0, 0);
  P('rug', A101.x0 + 6.2, -4.9, 0);
  P('document', A101.x0 + 2.4, -9.0, 0, { item: 'doc-notice', y: 0.92 });
  // 101 — bedroom
  P('bed', A101.x0 + 1.3, -8.6, 0);
  P('nightstand', A101.x0 + 2.6, -8.9, 0);
  P('wardrobe', A101.x0 + 0.45, -7.3, Math.PI / 2, { hide: 'h101' });
  P('window', A101.x0 + 3.4, -9.66, 0);
  P('mirror', A101.x0 + 5.6, -9.66, 0);
  // 101 — bath
  P('toilet', A101.x1 - 0.7, -8.9, 0);
  P('sink', A101.x1 - 1.9, -9.35, 0);
  P('bathtub', A101.x1 - 0.9, -7.4, Math.PI / 2);

  // 102 — lived-in, disturbed
  P('sofa', A102.x0 + 2.0, -2.8, 0);
  P('table', A102.x0 + 4.6, -4.6, -0.15);
  P('chair', A102.x0 + 4.3, -3.6, 0.4);
  P('chair', A102.x0 + 5.2, -5.5, Math.PI + 0.2);
  P('shelf', A102.x0 + 0.4, -5.4, Math.PI / 2);
  P('boxes', A102.x0 + 7.6, -2.6, 0.3);
  P('rug', A102.x0 + 4.4, -4.2, 0);
  P('document', A102.x0 + 4.6, -4.45, 0, { item: 'doc-complaint', y: 0.76 });
  P('bed', A102.x0 + 1.4, -8.4, 0);
  P('nightstand', A102.x0 + 2.8, -8.8, 0);
  P('wardrobe', A102.x0 + 0.45, -7.2, Math.PI / 2, { hide: 'h102' });
  P('window', A102.x0 + 3.2, -9.66, 0);
  P('toilet', A102.x1 - 0.7, -8.9, 0);
  P('sink', A102.x1 - 1.9, -9.35, 0);
  I({ id: 'battery2', type: 'battery', x: A102.x1 - 1.6, z: -8.2, y: 0.9, name: 'Battery' });

  // 103 — the key apartment
  P('sofa', A103.x0 + 1.8, -3.0, 0);
  P('tv', A103.x0 + 1.8, -5.6, 0);
  P('table', A103.x0 + 4.4, -4.4, 0);
  P('chair', A103.x0 + 4.4, -3.4, Math.PI);
  P('kitchenCounter', A103.x0 + 6.6, -9.15, 0);
  P('fridge', A103.x0 + 8.2, -9.05, 0);
  P('bed', A103.x0 + 1.4, -8.4, 0);
  P('nightstand', A103.x0 + 2.9, -8.85, 0);
  P('wardrobe', A103.x0 + 0.45, -7.1, Math.PI / 2, { hide: 'h103' });
  P('window', A103.x0 + 3.6, -9.66, 0);
  P('toilet', A103.x1 - 0.7, -8.9, 0);
  P('sink', A103.x1 - 1.9, -9.35, 0);

  // 104 — mostly empty, packed boxes (someone was leaving)
  P('boxes', A104.x0 + 1.2, -3.2, 0.1);
  P('boxes', A104.x0 + 2.4, -2.8, -0.2);
  P('boxes', A104.x0 + 1.6, -4.4, 0.4);
  P('shelf', A104.x0 + 0.4, -5.6, Math.PI / 2);
  P('table', A104.x0 + 5.4, -4.4, 0);
  P('chair', A104.x0 + 5.4, -3.4, Math.PI);
  P('bed', A104.x0 + 1.3, -8.5, 0, { bare: true });
  P('window', A104.x0 + 4.0, -9.66, 0);
  P('toilet', A104.x1 - 0.7, -8.9, 0);

  // 404 — the room
  P('desk', R404X0 + 2.2, -8.9, 0);
  P('chair', R404X0 + 2.2, -7.9, Math.PI);
  P('bed', R404X0 + 1.4, -4.4, Math.PI / 2, { bare: true });
  P('wardrobe', R404X1 - 0.5, -3.4, -Math.PI / 2, { hide: 'h404' });
  P('window', R404X0 + 5.2, -9.66, 0);
  P('document', R404X0 + 1.7, -8.9, 0, { item: 'doc-404', y: 0.78 });
  P('candle', R404X1 - 2.2, -2.6, 0);
  P('boxes', R404X0 + 0.9, -2.4, 0.3);

  // 201
  P('sofa', A201.x0 + 2.0, 3.0, 0);
  P('tv', A201.x0 + 2.0, 5.4, 0);
  P('table', A201.x0 + 4.6, 4.6, 0);
  P('chair', A201.x0 + 4.6, 3.6, Math.PI);
  P('kitchenCounter', A201.x0 + 6.4, 9.2, Math.PI);
  P('fridge', A201.x0 + 7.9, 9.1, Math.PI);
  P('bed', A201.x0 + 1.4, 8.4, Math.PI);
  P('nightstand', A201.x0 + 2.9, 8.9, Math.PI);
  P('wardrobe', A201.x0 + 0.45, 7.1, Math.PI / 2, { hide: 'h201' });
  P('window', A201.x0 + 3.4, 9.66, 0);
  P('toilet', A201.x1 - 0.7, 8.9, Math.PI);
  P('sink', A201.x1 - 1.9, 9.35, Math.PI);

  // 202
  P('sofa', A202.x0 + 1.9, 3.2, 0);
  P('table', A202.x0 + 4.4, 4.8, 0.2);
  P('chair', A202.x0 + 4.4, 3.8, Math.PI);
  P('shelf', A202.x0 + 0.4, 5.2, Math.PI / 2);
  P('boxes', A202.x0 + 6.6, 2.6, 0.4);
  P('bed', A202.x0 + 1.4, 8.4, Math.PI);
  P('nightstand', A202.x0 + 2.9, 8.9, Math.PI);
  P('window', A202.x0 + 3.4, 9.66, 0);
  P('toilet', A202.x1 - 0.7, 8.9, Math.PI);
  I({ id: 'battery1', type: 'battery', x: A202.x0 + 4.4, z: 4.8, y: 0.78, name: 'Battery' });

  // maintenance room
  P('panel', -2.6, 7.9, 0);          // breaker panel
  P('pipes', -5.6, 5.0, Math.PI / 2);
  P('boxes', 0.6, 6.6, 0.2);
  P('shelf', -5.6, 3.2, Math.PI / 2);
  P('document', -3.4, 7.9, 0, { item: 'doc-maint', y: 1.2 });
  I({ id: 'battery3', type: 'battery', x: -1.0, z: 6.0, y: 0.9, name: 'Battery' });
  // one in plain sight in the corridor so nobody is ever stranded in the dark
  I({ id: 'battery4', type: 'battery', x: 12.0, z: 0.9, y: 0.9, name: 'Battery' });
  I({ id: 'battery5', type: 'battery', x: -12.0, z: -0.9, y: 0.9, name: 'Battery' });

  // 203
  P('sofa', A203.x0 + 1.8, 3.0, 0);
  P('table', A203.x0 + 4.2, 4.6, 0);
  P('chair', A203.x0 + 4.2, 3.6, Math.PI);
  P('kitchenCounter', A203.x0 + 5.4, 9.2, Math.PI);
  P('bed', A203.x0 + 1.4, 8.4, Math.PI);
  P('nightstand', A203.x0 + 2.9, 8.9, Math.PI);
  P('window', A203.x0 + 3.2, 9.66, 0);
  P('toilet', A203.x1 - 0.7, 8.9, Math.PI);

  // lobby
  P('elevator', 25.5, 5.2, Math.PI / 2, { label: 'Call the elevator' });    // doors face west, into the lobby
  P('stairdoor', 24.4, 9.5, Math.PI);        // chained metal door
  P('bench', 12.6, 8.6, 0);
  P('plant', 20.0, 8.8, 0);
  P('boxes', 11.4, 3.0, 0.1);
  P('plant', 11.6, 9.2, 0);
  P('document', 11.2, 5.4, 0, { item: 'doc-missing', y: 1.45, wall: true });

  // ================================================================ lights
  L({ id: 'cor0', type: 'fluorescent', x: -19, z: 0, y: 3.0, power: true, flicker: 0.6 });
  L({ id: 'cor1', type: 'fluorescent', x: -7, z: 0, y: 3.0, power: true, flicker: 0.25 });
  L({ id: 'cor2', type: 'fluorescent', x: 6, z: 0, y: 3.0, power: true, flicker: 0.85 });
  L({ id: 'cor3', type: 'fluorescent', x: 19, z: 0, y: 3.0, power: true, flicker: 0.4 });
  L({ id: 'exitW', type: 'exit', x: -25.7, z: 0, y: 2.4, always: true });
  L({ id: 'exitE', type: 'exit', x: 25.7, z: 0, y: 2.4, always: true });
  L({ id: 'r404bulb', type: 'bulb', x: R404X0 + 3.4, z: -5.4, y: 2.4, always: true, intensity: 9, color: 0xffb070 });
  L({ id: 'lobbyBulb', type: 'bulb', x: 18, z: 5.0, y: 2.7, power: true, intensity: 9, color: 0xffd8a0 });
  // mounted on the wall over the lift, not floating in the room
  L({ id: 'elevSign', type: 'exit', x: 25.40, z: 5.2, y: 2.72, always: true, color: 0x66ff88 });
  // moonlight through windows (dim, no shadow)
  for (const r of rooms) {
    if (r.corridor) continue;
  }
  L({ id: 'moon1', type: 'moon', x: -19.5, z: -8.6, y: 2.0 });
  L({ id: 'moon2', type: 'moon', x: -0.6, z: -8.6, y: 2.0 });
  L({ id: 'moon3', type: 'moon', x: 20.2, z: -8.6, y: 2.0 });
  L({ id: 'moon4', type: 'moon', x: -18.6, z: 8.6, y: 2.0 });
  L({ id: 'moon5', type: 'moon', x: 5.0, z: 8.6, y: 2.0 });

  // ================================================================ items
  I({ id: 'maintKey', type: 'key', x: A101.x0 + 2.6, z: -8.85, y: 0.64, name: 'Maintenance Key', key: 'maintKey', desc: 'A brass key on a wire ring. The tag says MAINT.' });
  I({ id: 'key404', type: 'key', x: A103.x0 + 2.9, z: -8.85, y: 0.62, name: 'Key 404', key: 'key404', desc: 'A black key with a paper tag: 404.' });
  I({ id: 'elevCard', type: 'card', x: R404X0 + 2.9, z: -8.95, y: 0.78, name: 'Service Card', key: 'elevCard', desc: 'A service card for the elevator. The photo has been scratched out.' });

  // ================================================================ documents
  const documents = {
    'doc-notice': {
      title: 'Tenant Notice',
      body: [
        'BUILDING MANAGEMENT - NOTICE TO ALL RESIDENTS',
        'The power failure on floors 1 to 4 is under investigation. The maintenance room on the ground floor is sealed until further notice. Do not attempt to reset the breaker yourself.',
        'Residents of apartment 404 have not responded to three separate visits. If you see anyone entering or leaving 404, report it to the office immediately. Do not knock.',
      ],
      sig: 'Signed, Building Office - 11 March',
    },
    'doc-complaint': {
      title: 'Resident Complaint Form',
      body: [
        'Apartment: 102. Complaint: repeated noise from the corridor between 02:00 and 04:00. Not footsteps. Something being dragged.',
        'Second complaint, same resident: the hall light outside my door turns on by itself. The building has no power. I have checked.',
        'Office note, handwritten: nothing found. Resident advised to stop leaving notes under the door.',
      ],
      sig: 'Filed 14 March',
    },
    'doc-maint': {
      title: 'Maintenance Log',
      body: [
        '9 March - replaced two ballasts, corridor floor 1. Third one keeps blowing. Wiring to the elevator is fine.',
        '12 March - main breaker tripped again. Third time this week. No fault found on the panel. Reset and left.',
        '13 March - the breaker tripped while I was standing in front of it. I was alone. I am not going back down there after dark.',
      ],
      sig: 'J. Farid, maintenance',
    },
    'doc-404': {
      title: 'Page Torn From A Notebook',
      body: [
        'It does not come into the room. That is the only thing I am certain of. It stands in the corridor and waits, and it is always facing my door.',
        'If you hear it walking behind you, do not turn around. Keep your eyes on the floor and keep walking. It only moves when you look.',
        'I counted the doors on my way out. There are five apartments on this floor. On the way back there were six. Mine was the sixth.',
        'DO NOT LOOK BACK',
      ],
      sig: 'the last page',
    },
    'doc-missing': {
      title: 'Missing Person',
      body: [
        'HAVE YOU SEEN THIS MAN?',
        'Nabil R., 34, last seen entering the building on the evening of 9 March. Wearing a grey jacket. Family has not heard from him since.',
        'Anyone with information please contact the building office. Reward offered.',
      ],
      sig: 'Posted 20 March',
    },
  };

  // ================================================================ gaps -> navigation graph
  for (const r of rooms) {
    for (const d of (r.doors || [])) {
      const g = { room: r.id, side: d.side, at: d.at, w: d.w };
      if (d.side === 'z0' || d.side === 'z1') { g.x = d.at; g.z = d.side === 'z0' ? r.z0 : r.z1; g.dir = 'x'; }
      else { g.z = d.at; g.x = d.side === 'x0' ? r.x0 : r.x1; g.dir = 'z'; }
      gaps.push(g);
    }
  }

  // hide spots (wardrobes)
  for (const p of props) if (p.hide) hides.push({ id: p.hide, x: p.x, z: p.z, rot: p.rot });

  // ================================================================ triggers
  triggers.push({ id: 'tg-hall-figure', x0: 6.0, z0: -1.7, x1: 20.0, z1: 1.7, event: 'hallwayFigure', once: true });
  triggers.push({ id: 'tg-404-return', x0: 15.0, z0: -9.7, x1: 25.6, z1: -1.7, event: 'room404Return', once: false });
  triggers.push({ id: 'tg-corridor-mid', x0: -4.0, z0: -1.7, x1: 4.0, z1: 1.7, event: 'firstWhisper', once: true });

  return {
    id: 'level1',
    // permanent floor of light: the level never goes black, torch or not
    ambient: { color: 0x6f88b4, intensity: 1.45, sky: 0x7f96bd, ground: 0x232a36, hemi: 1.25, strip: { color: 0x9fb6d8, intensity: 30, gap: 13 } },
    title: 'The Abandoned Apartment',
    name: 'The Abandoned Apartment',
    next: 'level2',
    start: { x: 6.5, z: 0.4, yaw: -Math.PI / 2 },
    rooms, doors, props, lights, items, documents, gaps, triggers, hides, decals,
    corridor: COR,
    exit: { x: 25.0, z: 5.2, yaw: -Math.PI / 2 },
    objectives: {
      start: 'Find a way out of the building.',
      power: 'Restore the power in the maintenance room.',
      card: 'The elevator needs a service card. Room 404 is locked.',
      elev: 'Reach the elevator.',
    },
  };
}
