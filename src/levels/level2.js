// Level 2 — St. Aldric's Hospital (night wing).
// Mechanic: the ward is running on emergency power. You need the night nurse's
// keyring to restart the backup generator, and the elevator card is down in the
// morgue. The creature patrols the ward corridor, and the gurneys move.

export function buildLevel2() {
  const rooms = [], doors = [], props = [], lights = [], items = [], documents = [], gaps = [], triggers = [], hides = [], decals = [];

  const R = (o) => { rooms.push(o); return o; };
  const D = (o) => { doors.push(o); return o; };
  const P = (type, x, z, rot = 0, extra = {}) => { props.push({ type, x, z, rot, ...extra }); return props[props.length - 1]; };
  const L = (o) => { lights.push(o); };
  const I = (o) => { items.push(o); return items[items.length - 1]; };
  const DOC = (o) => { documents.push(o); return documents[documents.length - 1]; };

  const COR = { x0: -30, x1: 30, z0: -2.2, z1: 2.2 };

  // ---------------------------------------------------------------- corridor
  R({ id: 'ward-corridor', ...COR, h: 3.2, wall: 'hospitalwall', floor: 'hospitalfloor', ceil: 'ceiling', ceilH: 3.2, corridor: true });

  // ---------------------------------------------------------------- wards
  const ward = (id, x0, w, side) => {
    const x1 = x0 + w;
    const z0 = side === 'n' ? -11.0 : 2.2;
    const z1 = side === 'n' ? -2.2 : 11.0;
    const doorZ = side === 'n' ? -2.2 : 2.2;
    R({
      id: id + '-ward', x0, x1, z0, z1, h: 3.0, wall: 'hospitalwall', floor: 'hospitalfloor', ceil: 'ceiling',
      doors: [{ side: side === 'n' ? 'z1' : 'z0', at: x0 + w * 0.5, w: 1.1 }],
    });
    R({
      id: id + '-side', x0, x1: x0 + w * 0.44, z0: side === 'n' ? z0 : z1 - 4.2, z1: side === 'n' ? z0 + 4.2 : z1,
      h: 2.9, wall: 'hospitalwall', floor: 'hospitalfloor', ceil: 'ceiling',
      doors: [{ side: 'x1', at: (z0 + z1) / 2, w: 0.95 }],
    });
    return { x0, x1, z0, z1, doorZ };
  };

  const w1 = ward('a', -28, 9, 'n');
  const w2 = ward('b', -16, 9, 'n');
  const w3 = ward('c', -4, 9, 'n');
  const w4 = ward('d', 8, 9, 's');
  const w5 = ward('e', 20, 8, 's');

  // ---------------------------------------------------------------- reception
  R({
    id: 'reception', x0: 8, x1: 20, z0: -11.0, z1: -2.2, h: 3.2, wall: 'plaster', floor: 'floor', ceil: 'ceiling',
    doors: [{ side: 'z1', at: 14, w: 1.2 }, { side: 'x0', at: -6.6, w: 1.0 }],
  });

  // ---------------------------------------------------------------- morgue
  R({
    id: 'morgue', x0: 20, x1: 29, z0: -11.0, z1: -2.2, h: 2.8, wall: 'tile', floor: 'tile', ceil: 'ceiling',
    doors: [{ side: 'z1', at: 24.5, w: 1.1 }],
  });

  // ---------------------------------------------------------------- elevator lobby
  R({
    id: 'lift-lobby', x0: 22, x1: 30, z0: 2.2, z1: 10.0, h: 3.2, wall: 'concrete', floor: 'hospitalfloor', ceil: 'ceiling',
    doors: [{ side: 'z0', at: 26, w: 1.2 }],
  });

  // ---------------------------------------------------------------- doors
  D({ x: 26, z: 2.2, w: 1.2, type: 'metal', label: 'Lift lobby' });
  for (const w of [w1, w2, w3]) D({ x: w.x0 + (w.x1 - w.x0) * 0.5, z: -2.2, w: 1.1, type: 'wood', label: 'Ward' });
  D({ x: 14, z: -2.2, w: 1.2, type: 'wood', label: 'Reception' });
  D({ x: 24.5, z: -2.2, w: 1.1, type: 'metal', label: 'Morgue', locked: 'nurseKeys', lockText: 'Locked. The night nurse carries the keys.' });
  D({ x: 12.5, z: 2.2, w: 1.1, type: 'wood', label: 'Ward' });

  // ---------------------------------------------------------------- ward dressing
  const wardProps = (w, id) => {
    const cx = (w.x0 + w.x1) / 2;
    const cz = (w.z0 + w.z1) / 2;
    // ward E shares its footprint with the lift lobby (ward E is 20..28 by
    // 2.2..11, the lobby is 22..30 by 2.2..10), so its ward furniture stood in
    // the middle of the lobby and made the exit read as another ward. The room
    // stays; the dressing that lands inside the lobby does not.
    const inLobby = (x, z) => id === 'e' && x > 21.9 && x < 30.1 && z > 2.1 && z < 10.1;
    const P2 = (type, x, z, rot, o) => { if (!inLobby(x, z)) P(type, x, z, rot, o); };
    // beds in two rows with curtains between them
    if (id !== 'e') for (let i = 0; i < 3; i++) {
      const bx = w.x0 + 1.6 + i * 2.6;
      P2('bed', bx, cz - 1.6, 0, { bare: i === 1 });
      P2('bed', bx, cz + 1.6, Math.PI, { bare: i === 2 });
      P2('ivstand', bx + 0.7, cz - 1.2, 0);
      P2('curtain', bx + 1.0, cz - 1.6, Math.PI / 2, { w: 1.7 });
      P2('curtain', bx + 1.0, cz + 1.6, Math.PI / 2, { w: 1.7 });
    }
    P2('nightstand', cx - 2.2, cz - 3.4, 0);
    P2('nightstand', cx + 2.0, cz + 3.2, 0);
    P2('radiator', w.x0 + 0.6, cz, Math.PI / 2);
    P2('mirror', cx, w.z0 + 0.12, 0);
    P2('bin', w.x1 - 0.8, w.z0 + 0.8, 0);
    if (id === 'b') {
      P('wheelchair', cx + 1.2, cz + 0.4, 0.6);
      P('document', cx - 1.0, cz - 2.0, 0.3, { doc: 0 });
    }
    if (id === 'c') {
      P('gurney', cx, cz + 0.2, 0.1);
      P('boxes', cx - 2.6, cz + 2.4, 0.2);
    }
    if (id === 'd') {
      P('gurney', cx - 1.4, cz - 0.4, 1.2);
      P('document', cx + 1.6, cz + 1.2, -0.4, { doc: 1 });
    }
    if (id === 'e') P2('wheelchair', cx - 1.0, cz - 1.0, -0.8);
    L({ id: id + '-l1', type: 'fluorescent', x: cx, z: cz, y: 2.9, power: true, flicker: 0.7, color: 0xdfe8ff });
  };
  wardProps(w1, 'a'); wardProps(w2, 'b'); wardProps(w3, 'c'); wardProps(w4, 'd'); wardProps(w5, 'e');

  // ---------------------------------------------------------------- reception
  P('receptiondesk', 14, -7.4, 0);
  P('filingcabinet', 9.2, -10.2, 0);
  P('filingcabinet', 10.0, -10.2, 0);
  P('chair', 14.0, -9.2, Math.PI);
  P('shelf', 19.2, -5.0, -Math.PI / 2);
  P('plant', 8.8, -3.4, 0);
  P('bulletin', 17.5, -10.85, 0);
  L({ id: 'rec-l1', type: 'fluorescent', x: 14, z: -6.6, y: 2.9, power: true, flicker: 0.3, color: 0xfff0d8 });

  // ---------------------------------------------------------------- morgue
  for (let i = 0; i < 4; i++) {
    P('morguedrawer', 22.0, -9.4 + i * 1.5, Math.PI / 2, { level: i });
    P('morguedrawer', 27.0, -9.4 + i * 1.5, -Math.PI / 2, { level: i });
  }
  P('gurney', 24.6, -5.0, 0.2);
  P('table', 24.5, -8.0, 0);
  P('sink', 21.0, -3.2, Math.PI);
  P('document', 24.5, -8.0, 0.2, { doc: 2 });
  L({ id: 'morgue-l1', type: 'bulb', x: 24.5, z: -6.6, y: 2.5, always: true, intensity: 4.2, color: 0xbfd0ff });

  // ---------------------------------------------------------------- lift lobby
  P('elevator', 29.75, 6.0, Math.PI / 2, { label: 'Call the lift', needs: 'liftCard', toast: 'The lift grinds open onto the flooded stairwell.', needText: 'Card reader. A lift card is required.' });
  P('panel', 22.6, 3.0, Math.PI / 2, { needs: 'nurseKeys', consume: false, event: 'generatorStart', sets: 'escape', once: true, toast: 'The backup generator catches. The corridor lights stutter on.', needText: 'The panel is padlocked. The night nurse carries that key.' });
  P('bench', 28.6, 8.6, -Math.PI / 2);
  P('plant', 22.8, 9.2, 0);
  P('pipes', 29.6, 9.3, 0);
  L({ id: 'lobby-l1', type: 'bulb', x: 26, z: 6.0, y: 2.9, power: true, intensity: 7, color: 0xffd8a0 });

  // corridor lights, dead until the generator is up
  for (let x = -27; x <= 27; x += 9) {
    L({ id: 'cor' + x, type: 'fluorescent', x, z: 0, y: 3.05, power: true, flicker: 0.5 + Math.random() * 0.4, color: 0xdfe8ff });
  }
  L({ id: 'exit-w', type: 'exit', x: -29.6, z: 0, y: 2.5, always: true, color: 0x66ff88 });
  L({ id: 'exit-e', type: 'exit', x: 29.6, z: 0, y: 2.5, always: true, color: 0x66ff88 });
  // moonlight through the ward windows
  for (const r of rooms) {
    if (!r.window) continue;
    L({ id: 'moon-' + r.id, type: 'moon', x: (r.x0 + r.x1) / 2, z: (r.z0 + r.z1) / 2, y: 2.4, always: true, intensity: 0.5, color: 0x3a5580 });
  }

  // ---------------------------------------------------------------- items
  I({ id: 'nurse-keys', type: 'key', name: 'Night nurse keyring', key: 'nurseKeys', x: 14.4, z: -7.3, y: 1.24, sets: 'generator' });
  I({ id: 'lift-card', type: 'card', name: 'Elevator card', key: 'liftCard', x: 25.4, z: -6.2, y: 0.9, sets: 'escape' });
  I({ id: 'bat-h1', name: 'Battery', key: 'battery', x: -20.0, z: -6.0, y: 0.9 });
  I({ id: 'bat-h2', name: 'Battery', key: 'battery', x: 4.0, z: 6.0, y: 0.9 });

  // ---------------------------------------------------------------- documents
  DOC({
    title: 'Ward log — 11 March',
    body: '02:10  Patient in bed 6 complaining of a figure standing at the foot of the bed.\n02:40  Same patient, no figure found. Sedated.\n03:05  Night nurse left the ward to check the morgue door. Did not return.\n03:20  Backup generator failed. Emergency lighting only.\n03:44  Something is walking the corridor. I am not going out there.',
  });
  DOC({
    title: 'Incident report — east ward',
    body: 'Staff are reminded that the east ward is closed until further notice.\n\nTwo gurneys were found at the far end of the corridor, both still strapped. Neither was moved by staff. The corridor camera shows them moving on their own at 03:12, against the floor slope.\n\nDo not investigate alone.',
  });
  DOC({
    title: 'Morgue intake sheet',
    body: 'Drawer 3 — unidentified, admitted 09 March, no next of kin.\nDrawer 4 — unidentified, admitted 09 March, no next of kin.\nDrawer 5 — EMPTY. Tag reads: "It walks".\n\nNote from the night porter: I am not opening drawer 5 again. The card for the lift is on the table; take it and go.',
  });

  // ---------------------------------------------------------------- triggers
  triggers.push({ id: 'tg-ward-figure', x0: -20, z0: -2.2, x1: -6, z1: 2.2, event: 'hospitalFigure', once: true });
  triggers.push({ id: 'tg-gurney', x0: 8, z0: -11, x1: 17, z1: -2.2, event: 'gurneyRoll', once: true });
  triggers.push({ id: 'tg-morgue-cold', x0: 20, z0: -11, x1: 29, z1: -2.2, event: 'morgueCold', once: true });

  // ---------------------------------------------------------------- derived
  for (const r of rooms) {
    for (const d of (r.doors || [])) {
      const g = { room: r.id, side: d.side, at: d.at, w: d.w };
      if (d.side === 'z0' || d.side === 'z1') { g.x = d.at; g.z = d.side === 'z0' ? r.z0 : r.z1; g.dir = 'x'; }
      else { g.z = d.at; g.x = d.side === 'x0' ? r.x0 : r.x1; g.dir = 'z'; }
      gaps.push(g);
    }
  }
  for (const p of props) if (p.hide) hides.push({ id: p.hide, x: p.x, z: p.z, rot: p.rot });

  return {
    id: 'level2',
    // permanent floor of light: the level never goes black, torch or not
    ambient: { color: 0x4f8a6e, intensity: 1.35, sky: 0x5f9c7d, ground: 0x18211c, hemi: 1.15, strip: { color: 0x49c07e, intensity: 32, gap: 11 } },
    title: "St. Aldric's Hospital",
    name: "St. Aldric's Hospital",
    next: 'level3',
    start: { x: -27.0, z: 0.0, yaw: Math.PI / 2 },
    rooms, doors, props, lights, items, documents, gaps, triggers, hides, decals,
    corridor: COR,
    exit: { x: 29.4, z: 6.0, yaw: Math.PI / 2 },
    ambience: 'hospital',
    objectives: {
      start: 'Find the night nurse. She has the keys to the morgue.',
      generator: 'Restart the backup generator in the lift lobby.',
      escape: 'The lift card is in the morgue. Get to the elevator.',
    },
  };
}
