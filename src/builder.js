import * as THREE from 'three';
import { getMaterial, emissiveMaterial } from './materials.js?v=2026-12-10l';
import { getTexture } from './textures.js?v=2026-12-10l';
import { clamp } from './util.js?v=2026-12-10l';
import { dressProp } from './furniture.js?v=2026-12-10l';

const WALL_T = 0.17;
const DOOR_H = 2.06;

const matCache = new Map();

// small deterministic hash so every surface gets its own UV offset, rotation
// and texture variant instead of the same patch repeating down the wall
function hseed(...v) {
  let h = 2166136261;
  for (const n of v) { h ^= Math.round(n * 97); h = Math.imul(h, 16777619); }
  return Math.abs(h);
}
function lcg(seed) { let s = seed || 1; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }

function mat(name, rx, ry, tint, seed) {
  const sd = seed === undefined ? 0 : seed;
  const key = name + '|' + rx.toFixed(1) + '|' + ry.toFixed(1) + '|' + (tint || '') + '|' + sd;
  if (matCache.has(key)) return matCache.get(key);
  const variant = sd ? sd % 3 : 0;
  const base = getMaterial(name, tint, variant);
  const m = base.clone();
  const rnd = lcg(sd || 1);
  // only isotropic textures may be turned: grout lines and drips are
  // directional, and rotating them reads as a rendering artifact
  const iso = name === 'concrete' || name === 'ceiling';
  const rot = (sd && iso) ? (Math.floor(rnd() * 4) * Math.PI) / 2 : 0;
  const ox = sd ? rnd() : 0, oy = sd ? rnd() : 0;
  const sc = sd ? 0.92 + rnd() * 0.16 : 1;
  const quarter = rot === Math.PI / 2 || rot === (3 * Math.PI) / 2;
  const setup = (t) => {
    t = t.clone();
    t.needsUpdate = true;
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    // a quarter turn swaps the tiling axes, so swap the repeat to match
    if (quarter) t.repeat.set(ry * sc, rx * sc); else t.repeat.set(rx * sc, ry * sc);
    t.center.set(0.5, 0.5);
    t.rotation = rot;
    t.offset.set(ox, oy);
    return t;
  };
  if (m.map) m.map = setup(m.map);
  if (m.bumpMap) m.bumpMap = setup(m.bumpMap);
  matCache.set(key, m);
  return m;
}

function box(w, h, d, material, x = 0, y = 0, z = 0, shadow = true) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
  m.position.set(x, y, z);
  m.castShadow = shadow; m.receiveShadow = true;
  return m;
}
function plane(w, h, material) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), material);
  m.receiveShadow = true;
  return m;
}

// ------------------------------------------------------------------ props
function propMesh(type, p, level) {
  const g = new THREE.Group();
  const colliders = [];
  let mount = 0;
  const add = (x0, z0, x1, z1) => colliders.push({ x0, z0, x1, z1, enabled: true });
  const wood = () => mat('wood', 1.2, 1.2);
  const fabric = () => mat('fabric', 1.4, 1.4);
  const metal = () => mat('metal', 1, 1);
  const paper = () => mat('paper', 1, 1);

  switch (type) {
    case 'bed': {
      const w = 1.36, d = 1.98, h = 0.52;
      g.add(box(w, 0.26, d, wood(), 0, 0.24, 0));
      g.add(box(w - 0.1, 0.2, d - 0.16, fabric(), 0, h - 0.06, 0.02));
      g.add(box(w, 0.9, 0.09, wood(), 0, 0.45, -d / 2 + 0.02));
      if (!p.bare) g.add(box(w - 0.3, 0.14, 0.42, mat('fabric', 1, 1, 0xd8d2c4), 0, h + 0.04, -d / 2 + 0.3));
      add(-w / 2, -d / 2, w / 2, d / 2);
      break;
    }
    case 'wardrobe': {
      const w = 1.16, d = 0.58, h = 2.06;
      g.add(box(w, h, d, wood(), 0, h / 2, 0));
      g.add(box(0.02, h - 0.12, 0.02, metal(), w * 0.24, h / 2, d / 2 + 0.01));
      add(-w / 2, -d / 2, w / 2, d / 2);
      break;
    }
    case 'table': {
      const w = 1.5, d = 0.92, h = 0.75;
      g.add(box(w, 0.06, d, wood(), 0, h, 0));
      for (const sx of [-1, 1]) for (const sz of [-1, 1])
        g.add(box(0.07, h, 0.07, wood(), sx * (w / 2 - 0.08), h / 2, sz * (d / 2 - 0.08)));
      add(-w / 2, -d / 2, w / 2, d / 2);
      break;
    }
    case 'desk': {
      const w = 1.7, d = 0.8, h = 0.76;
      g.add(box(w, 0.05, d, wood(), 0, h, 0));
      g.add(box(0.6, 0.5, d - 0.1, wood(), -w / 2 + 0.34, h - 0.3, 0));
      for (const sx of [-1, 1]) g.add(box(0.06, h, 0.06, wood(), sx * (w / 2 - 0.05), h / 2, d / 2 - 0.06));
      add(-w / 2, -d / 2, w / 2, d / 2);
      break;
    }
    case 'chair': {
      const w = 0.46, d = 0.46;
      g.add(box(w, 0.05, d, wood(), 0, 0.45, 0));
      g.add(box(w, 0.5, 0.05, wood(), 0, 0.7, -d / 2 + 0.02));
      for (const sx of [-1, 1]) for (const sz of [-1, 1])
        g.add(box(0.05, 0.45, 0.05, wood(), sx * (w / 2 - 0.04), 0.22, sz * (d / 2 - 0.04)));
      add(-w / 2, -d / 2, w / 2, d / 2);
      break;
    }
    case 'sofa': {
      const w = 1.95, d = 0.88, h = 0.44;
      g.add(box(w, 0.32, d, fabric(), 0, 0.26, 0));
      g.add(box(w, 0.5, 0.2, fabric(), 0, 0.52, -d / 2 + 0.1));
      for (const sx of [-1, 1]) g.add(box(0.18, 0.28, d, fabric(), sx * (w / 2 - 0.09), 0.5, 0));
      g.add(box(w - 0.2, 0.12, d - 0.16, fabric(), 0, h, 0.02));
      add(-w / 2, -d / 2, w / 2, d / 2);
      break;
    }
    case 'fridge': {
      const w = 0.7, d = 0.66, h = 1.78;
      g.add(box(w, h, d, metal(), 0, h / 2, 0));
      g.add(box(0.03, 0.5, 0.03, metal(), w / 2 - 0.06, h * 0.62, d / 2 + 0.02));
      add(-w / 2, -d / 2, w / 2, d / 2);
      break;
    }
    case 'kitchenCounter': {
      const w = 2.2, d = 0.64, h = 0.9;
      g.add(box(w, h, d, mat('wood', 1.4, 1), 0, h / 2, 0));
      g.add(box(w + 0.04, 0.05, d + 0.03, mat('tile', 2, 1), 0, h + 0.02, 0));
      g.add(box(0.5, 0.03, 0.4, metal(), -w / 2 + 0.4, h + 0.05, 0));
      add(-w / 2, -d / 2, w / 2, d / 2);
      break;
    }
    case 'toilet': {
      g.add(box(0.38, 0.4, 0.6, mat('tile', 0.6, 0.6, 0xe8e6e0), 0, 0.2, 0.05));
      g.add(box(0.42, 0.22, 0.16, mat('tile', 0.6, 0.6, 0xe8e6e0), 0, 0.5, -0.24));
      add(-0.21, -0.3, 0.21, 0.36);
      break;
    }
    case 'sink': {
      g.add(box(0.72, 0.14, 0.46, mat('tile', 0.7, 0.5, 0xece9e2), 0, 0.86, 0));
      g.add(box(0.08, 0.16, 0.08, metal(), 0, 1.0, -0.14));
      add(-0.36, -0.23, 0.36, 0.23);
      break;
    }
    case 'bathtub': {
      const w = 1.68, d = 0.74;
      g.add(box(w, 0.52, d, mat('tile', 1.6, 0.8, 0xe4e1da), 0, 0.26, 0));
      g.add(box(w - 0.14, 0.06, d - 0.14, mat('tile', 1.4, 0.7, 0xcfccc4), 0, 0.5, 0));
      add(-w / 2, -d / 2, w / 2, d / 2);
      break;
    }
    case 'shelf': {
      const w = 0.92, d = 0.34, h = 1.92;
      for (let i = 0; i < 4; i++) g.add(box(w, 0.04, d, wood(), 0, 0.35 + i * 0.5, 0));
      for (const sx of [-1, 1]) g.add(box(0.05, h, d, wood(), sx * (w / 2 - 0.02), h / 2, 0));
      g.add(box(w, h, 0.03, wood(), 0, h / 2, -d / 2 + 0.02));
      add(-w / 2, -d / 2, w / 2, d / 2);
      break;
    }
    case 'boxes': {
      const s = 0.62 + (p.rot ? 0.1 : 0);
      g.add(box(s, s * 0.9, s, mat('paper', 1, 1, 0xa89a80), 0, s * 0.45, 0));
      g.add(box(s * 0.7, s * 0.6, s * 0.7, mat('paper', 1, 1, 0x9a8c74), s * 0.55, s * 0.3, s * 0.2));
      add(-s / 2, -s / 2, s + s * 0.5, s / 2 + s * 0.4);
      break;
    }
    case 'radiator': {
      g.add(box(1.0, 0.5, 0.12, mat('rust', 1, 0.6), 0, 0.55, 0));
      add(-0.5, -0.1, 0.5, 0.1);
      break;
    }
    case 'bench': {
      g.add(box(1.7, 0.08, 0.42, wood(), 0, 0.44, 0));
      for (const sx of [-1, 1]) g.add(box(0.08, 0.44, 0.36, metal(), sx * 0.72, 0.22, 0));
      add(-0.85, -0.21, 0.85, 0.21);
      break;
    }
    case 'plant': {
      g.add(box(0.34, 0.36, 0.34, mat('tile', 0.4, 0.4, 0x6a5a4a), 0, 0.18, 0));
      const leaf = new THREE.Mesh(new THREE.IcosahedronGeometry(0.28, 0), mat('fabric', 1, 1, 0x2f3a28));
      leaf.position.y = 0.62; leaf.castShadow = true; g.add(leaf);
      add(-0.2, -0.2, 0.2, 0.2);
      break;
    }
    case 'rug': {
      const m = plane(2.4, 1.7, mat('carpet', 1.6, 1.2, 0x6a4a42));
      m.rotation.x = -Math.PI / 2; m.position.y = 0.012; g.add(m);
      break;
    }
    case 'tv': {
      g.add(box(0.9, 0.56, 0.07, mat('metal', 1, 1, 0x1a1a1e), 0, 0.9, 0));
      g.add(box(0.7, 0.06, 0.4, wood(), 0, 0.6, 0.1));
      add(-0.45, -0.2, 0.45, 0.3);
      break;
    }
    case 'lamp': {
      g.add(box(0.3, 0.03, 0.3, metal(), 0, 0.02, 0));
      g.add(box(0.04, 1.5, 0.04, metal(), 0, 0.76, 0));
      const shade = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.24, 0.24, 12, 1, true), mat('fabric', 1, 1, 0xbfb49c));
      shade.position.y = 1.52; g.add(shade);
      add(-0.16, -0.16, 0.16, 0.16);
      break;
    }
    case 'nightstand': {
      const w = 0.5, d = 0.44, h = 0.6;
      g.add(box(w, h, d, wood(), 0, h / 2, 0));
      g.add(box(w - 0.08, 0.02, 0.02, metal(), 0, h * 0.7, d / 2));
      add(-w / 2, -d / 2, w / 2, d / 2);
      break;
    }
    case 'window': {
      const w = 1.5, h = 1.35; mount = 1.45;
      const frame = box(w + 0.14, h + 0.14, 0.1, mat('wood', 1.4, 1.4, 0x3a3228), 0, 0, 0, false);
      g.add(frame);
      const glass = new THREE.Mesh(new THREE.PlaneGeometry(w, h),
        new THREE.MeshStandardMaterial({ color: 0x16202c, emissive: 0x0e1826, emissiveIntensity: 0.9, roughness: 0.15, metalness: 0.2 }));
      glass.position.z = 0.04; g.add(glass);
      const bars = new THREE.Group();
      bars.add(box(0.03, h, 0.03, mat('metal', 1, 1), 0, 0, 0.05, false));
      bars.add(box(w, 0.03, 0.03, mat('metal', 1, 1), 0, 0, 0.05, false));
      g.add(bars);
      break;
    }
    case 'mirror': {
      mount = 1.6;
      // a near-mirror metal with no environment map turns the torch into a
      // hard white band with specular stripes; a dull dirty glass reads better
      const m = new THREE.Mesh(new THREE.PlaneGeometry(0.7, 1.1),
        new THREE.MeshStandardMaterial({ color: 0x3d4448, roughness: 0.52, metalness: 0.22 }));
      g.add(m);
      g.add(box(0.78, 1.18, 0.05, mat('wood', 1, 1, 0x2e2820), 0, 0, -0.03, false));
      break;
    }
    case 'bulletin': {
      mount = 1.55;
      g.add(box(1.1, 0.8, 0.05, mat('wood', 1, 1, 0x4a3a28), 0, 0, 0, false));
      for (let i = 0; i < 5; i++) {
        const p2 = plane(0.22, 0.3, paper());
        p2.position.set(-0.38 + (i % 3) * 0.36, 0.16 - Math.floor(i / 3) * 0.34, 0.03);
        p2.rotation.z = (Math.random() - 0.5) * 0.2;
        g.add(p2);
      }
      break;
    }
    case 'firehose': {
      mount = 1.3;
      g.add(box(0.5, 0.7, 0.22, mat('metal', 1, 1, 0x8a2a22), 0, 0, 0, false));
      break;
    }
    case 'pipes': {
      for (let i = 0; i < 3; i++) {
        const c = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 3.2, 8), mat('rust', 1, 3));
        c.position.set(0, 1.7, -0.2 + i * 0.2);
        c.rotation.z = Math.PI / 2; c.castShadow = true;
        g.add(c);
      }
      break;
    }
    case 'panel': {
      mount = 1.45;
      g.add(box(0.72, 0.9, 0.16, mat('metal', 1, 1, 0x5a5f58), 0, 0, 0, false));
      const glow = box(0.1, 0.03, 0.02, emissiveMaterial(0xff3322, 0.4), -0.22, 0.3, 0.1, false);
      g.add(glow);
      for (let i = 0; i < 6; i++) g.add(box(0.08, 0.14, 0.05, mat('metal', 1, 1, 0x2a2a2a), -0.22 + (i % 3) * 0.2, 0.1 - Math.floor(i / 3) * 0.2, 0.09, false));
      if (p && p.valve) {
        const wheel = new THREE.Mesh(new THREE.TorusGeometry(0.19, 0.022, 6, 18), mat('rust', 1, 1));
        wheel.position.set(0.02, -0.06, 0.12);
        g.add(wheel);
        for (let i = 0; i < 4; i++) {
          const spoke = box(0.36, 0.022, 0.022, mat('rust', 1, 1), 0.02, -0.06, 0.12, false);
          spoke.rotation.z = i * Math.PI / 4;
          g.add(spoke);
        }
        g.add(box(0.05, 0.05, 0.14, mat('metal', 1, 1), 0.02, -0.06, 0.06, false));
        g.add(box(0.26, 0.12, 0.02, emissiveMaterial(0x66ff88, 0.3), 0.02, 0.26, 0.1, false));
      }
      break;
    }
    case 'elevator': {
      // A lift has to read as a lift from the far side of the lobby: two
      // brushed leaves with a centre seam, a steel surround, a lit call
      // button and a floor indicator. The model faces -Z, so the prop's rot
      // turns the doors towards the room.
      const DW = 1.14, DH = 2.10;           // door opening
      // Two levels end at something that is not a lift: level 3 at a floor
      // hatch, level 5 at a bolted roof door. Give them their own faces, or
      // the player is told to use a hatch and shown a lift.
      if (p && (p.hatch || p.roofDoor)) {
        const vSteel = mat('metal', 1, 1, 0x565b60);
        const vDark = mat('metal', 1, 1, 0x14161a);
        const vEdge = mat('metal', 1, 1, 0x3c4045);
        const lampMat = new THREE.MeshStandardMaterial({ color: 0xffb347, emissive: 0xffa53a, emissiveIntensity: 1.3, roughness: 0.5, metalness: 0.1 });
        if (p.hatch) {
          // a floor hatch: steel plate, raised rim, handle socket, one lamp
          g.add(box(1.16, 0.05, 1.16, vSteel, 0, 0.025, 0, false));
          g.add(box(1.26, 0.08, 0.09, vEdge, 0, 0.04, 0.62, false));
          g.add(box(1.26, 0.08, 0.09, vEdge, 0, 0.04, -0.62, false));
          g.add(box(0.09, 0.08, 1.26, vEdge, 0.62, 0.04, 0, false));
          g.add(box(0.09, 0.08, 1.26, vEdge, -0.62, 0.04, 0, false));
          // hinge line and the empty socket where a handle used to be
          g.add(box(0.90, 0.014, 0.022, vDark, 0, 0.052, -0.40, false));
          g.add(box(0.20, 0.035, 0.12, vDark, 0.20, 0.056, 0.34, false));
          g.add(box(0.03, 0.022, 0.03, lampMat, -0.24, 0.062, 0.34, false));
          const hl = new THREE.PointLight(0xffa53a, 0.45, 1.6, 2); hl.position.set(0, 0.32, 0); g.add(hl);
        } else {
          // a steel door with a lever handle and a keyed lock
          g.add(box(1.10, 2.10, 0.06, vSteel, 0, 1.05, -0.03, false));
          g.add(box(0.09, 2.20, 0.16, vEdge, -0.60, 1.10, -0.04, false));
          g.add(box(0.09, 2.20, 0.16, vEdge, 0.60, 1.10, -0.04, false));
          g.add(box(1.30, 0.16, 0.16, vEdge, 0, 2.16, -0.04, false));
          g.add(box(0.22, 0.05, 0.05, mat('metal', 1, 1, 0x9aa0a6), 0.40, 1.02, -0.09, false));
          g.add(box(0.05, 0.10, 0.05, mat('metal', 1, 1, 0x9aa0a6), 0.31, 1.02, -0.07, false));
          g.add(box(0.11, 0.15, 0.04, vDark, 0.40, 0.86, -0.07, false));
          g.add(box(0.03, 0.03, 0.02, lampMat, 0.40, 0.86, -0.095, false));
          const dl = new THREE.PointLight(0xffa53a, 0.35, 1.7, 2); dl.position.set(0.3, 1.0, -0.3); g.add(dl);
          add(-0.70, -0.14, 0.70, 0.02);
        }
        let vFlash = null;
        if (p) p._api = {
          open() { lampMat.color.setHex(0x8dffb0); lampMat.emissive.setHex(0x8dffb0); },
          refuse() {
            if (vFlash) clearTimeout(vFlash);
            let n = 0;
            const blink = () => {
              n++;
              const red = n % 2 === 1;
              lampMat.color.setHex(red ? 0xff2a1a : 0x3a1410);
              lampMat.emissive.setHex(red ? 0xff2a1a : 0x3a1410);
              if (n < 6) vFlash = setTimeout(blink, 130);
              else vFlash = setTimeout(() => {
                lampMat.color.setHex(0xffb347); lampMat.emissive.setHex(0xffa53a); vFlash = null;
              }, 260);
            };
            blink();
          },
        };
        break;
      }

      const brushed = mat('metal', 1, 2.8, 0x8f959c);
      const steel = mat('metal', 1, 1, 0x565b60);
      const steelEdge = mat('metal', 1, 1, 0x2b2e31);
      const dark = mat('metal', 1, 1, 0x14161a);

      // the car behind the doors: a dark recess, so an opening reads as depth
      g.add(box(DW + 0.02, DH + 0.02, 0.05, dark, 0, DH / 2, 0.04, false));
      // jambs and header, proud of the wall
      for (const s of [-1, 1]) {
        g.add(box(0.10, DH + 0.20, 0.16, steel, s * (DW / 2 + 0.07), (DH + 0.20) / 2, -0.03, false));
      }
      g.add(box(DW + 0.26, 0.16, 0.16, steel, 0, DH + 0.10, -0.03, false));
      // a steel sill so the doors do not float on the tile
      g.add(box(DW + 0.16, 0.035, 0.20, steelEdge, 0, 0.017, -0.04, false));

      // two leaves. The centre seam is a real gap between them, not a strip
      // laid on top: a coplanar strip z-fights and shimmers while you walk.
      const leaves = [];
      const LEAF_W = DW / 2 - 0.014;
      for (const s of [-1, 1]) {
        const leaf = new THREE.Group();
        leaf.position.set(s * DW / 4, 0, -0.055);
        leaf.add(box(LEAF_W, DH, 0.045, brushed, 0, DH / 2, 0, false));
        // kick plate at the bottom, worn bright
        leaf.add(box(LEAF_W - 0.03, 0.20, 0.051, mat('metal', 1, 1, 0x7b828a), 0, 0.12, -0.003, false));
        g.add(leaf);
        leaves.push({ grp: leaf, s });
      }
      // a shadow line under the doors
      g.add(box(DW - 0.02, 0.012, 0.055, dark, 0, 0.014, -0.058, false));

      // floor indicator above the header
      const indCanvas = document.createElement('canvas');
      indCanvas.width = 128; indCanvas.height = 64;
      const indTex = new THREE.CanvasTexture(indCanvas);
      indTex.colorSpace = THREE.SRGBColorSpace;
      const drawIndicator = (n, hue) => {
        const c = indCanvas.getContext('2d');
        c.fillStyle = '#080a0b'; c.fillRect(0, 0, 128, 64);
        c.strokeStyle = 'rgba(160,170,180,0.22)'; c.lineWidth = 3;
        c.strokeRect(2, 2, 124, 60);
        c.fillStyle = hue;
        // a seven-segment-ish digit, big enough to read from across the lobby
        c.font = 'bold 54px Arial'; c.textAlign = 'center'; c.textBaseline = 'middle';
        c.fillText(String(n), 54, 36);
        // direction arrow to the right of the digit
        c.beginPath(); c.moveTo(88, 40); c.lineTo(110, 40); c.lineTo(99, 22); c.closePath(); c.fill();
        indTex.needsUpdate = true;
      };
      drawIndicator(1, '#ffb257');
      // a recessed housing, with the lit panel sunk into it
      g.add(box(0.44, 0.26, 0.07, dark, 0, DH + 0.34, -0.045, false));
      const indPanel = new THREE.Mesh(new THREE.PlaneGeometry(0.38, 0.20),
        new THREE.MeshBasicMaterial({ map: indTex }));
      indPanel.position.set(0, DH + 0.34, -0.0835);
      indPanel.rotation.y = Math.PI;   // face the room, not the wall
      g.add(indPanel);
      // the lift has to read as a lift from the far side of a dark lobby, so
      // the indicator throws enough light to catch the doors and the surround
      const indLight = new THREE.PointLight(0xffb257, 1.15, 5.2, 2);
      indLight.position.set(0, DH + 0.22, -0.55);
      g.add(indLight);

      // call button beside the doors
      const plateX = DW / 2 + 0.30;
      g.add(box(0.14, 0.30, 0.045, steel, plateX, 1.12, -0.05, false));
      g.add(box(0.11, 0.27, 0.05, steelEdge, plateX, 1.12, -0.055, false));
      const btnMat = new THREE.MeshStandardMaterial({
        color: 0xffb347, emissive: 0xffa53a, emissiveIntensity: 1.4, roughness: 0.45, metalness: 0.1,
      });
      const btn = new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.034, 0.022, 16), btnMat);
      btn.rotation.x = Math.PI / 2;
      btn.position.set(plateX, 1.15, -0.078);
      g.add(btn);
      const btnRing = new THREE.Mesh(new THREE.TorusGeometry(0.045, 0.008, 6, 16),
        mat('metal', 1, 1, 0x9aa0a6));
      btnRing.position.set(plateX, 1.15, -0.072);
      g.add(btnRing);
      // a small engraved arrow under the button, so the plate reads as a lift call
      g.add(box(0.05, 0.012, 0.02, mat('metal', 1, 1, 0xb8bec4), plateX, 1.02, -0.082, false));
      const btnLight = new THREE.PointLight(0xffa53a, 0.9, 2.6, 2);
      btnLight.position.set(plateX, 1.15, -0.22);
      g.add(btnLight);

      add(-(DW / 2 + 0.13), -0.14, DW / 2 + 0.44, 0.02);

      // what the game calls on the way in and out of this prop
      let flashTimer = null;
      const setLamp = (hex) => {
        btnMat.color.setHex(hex); btnMat.emissive.setHex(hex);
        btnLight.color.setHex(hex); indLight.color.setHex(hex);
      };
      if (p) p._api = {
        // the card was accepted: the leaves part and the car lights come up
        open() {
          drawIndicator(1, '#7dffa8');
          setLamp(0x8dffb0);
          const t0 = performance.now();
          const step = () => {
            const k = Math.min(1, (performance.now() - t0) / 850);
            const e = 1 - Math.pow(1 - k, 3);
            for (const l of leaves) l.grp.position.x = l.s * (DW / 4 + e * (DW / 2 + 0.10));
            if (k < 1) requestAnimationFrame(step);
          };
          requestAnimationFrame(step);
        },
        // no card: the reader refuses, red, three short flashes
        refuse() {
          if (flashTimer) clearTimeout(flashTimer);
          let n = 0;
          const blink = () => {
            n++;
            const red = n % 2 === 1;
            setLamp(red ? 0xff2a1a : 0x3a1410);
            drawIndicator(1, red ? '#ff3a28' : '#5a1410');
            if (n < 6) flashTimer = setTimeout(blink, 130);
            else {
              flashTimer = setTimeout(() => {
                setLamp(0xffb347); drawIndicator(1, '#ffb257'); flashTimer = null;
              }, 260);
            }
          };
          blink();
        },
        reset() {
          if (flashTimer) clearTimeout(flashTimer);
          setLamp(0xffb347); drawIndicator(1, '#ffb257');
          for (const l of leaves) l.grp.position.x = l.s * DW / 4;
        },
      };
      break;
    }
    case 'stairdoor': {
      g.add(box(0.1, 2.1, 1.1, mat('door', 1, 1.8, 0x4a4a42), 0, 1.05, 0, false));
      for (let i = 0; i < 6; i++) {
        const link = new THREE.Mesh(new THREE.TorusGeometry(0.06, 0.015, 6, 10), mat('rust', 1, 1));
        link.position.set(0.08, 1.1 - i * 0.13, 0.0);
        link.rotation.y = Math.PI / 2;
        link.rotation.x = i % 2 ? 0.6 : -0.6;
        g.add(link);
      }
      break;
    }
    case 'candle': {
      const c = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.045, 0.16, 8), mat('paper', 1, 1, 0xd8cfb8));
      c.position.y = 0.08; g.add(c);
      const f = new THREE.Mesh(new THREE.SphereGeometry(0.03, 6, 6), emissiveMaterial(0xffa040, 3));
      f.position.y = 0.2; g.add(f);
      const li = new THREE.PointLight(0xffa040, 1.4, 4.5, 2);
      li.position.y = 0.24; g.add(li);
      break;
    }
    case 'document': {
      const pp = plane(0.21, 0.29, paper());
      pp.rotation.x = -Math.PI / 2; pp.rotation.z = (Math.random() - 0.5) * 0.5;
      g.add(pp);
      break;
    }
    case 'ivstand': {
      g.add(box(0.03, 1.55, 0.03, metal(), 0, 0.78, 0));
      for (let i = 0; i < 4; i++) {
        const leg = box(0.02, 0.02, 0.34, metal(), 0, 0.05, 0);
        leg.rotation.y = i * Math.PI / 2;
        leg.position.set(Math.sin(i * Math.PI / 2) * 0.17, 0.05, Math.cos(i * Math.PI / 2) * 0.17);
        g.add(leg);
      }
      // dull, grubby fluid pouch instead of a bright white block
      g.add(box(0.15, 0.24, 0.09, mat('fabric', 1, 1, 0x7e8f86), 0, 1.50, 0));
      g.add(box(0.16, 0.03, 0.10, mat('metal', 1, 1, 0x3a3f42), 0, 1.63, 0));
      g.add(box(0.16, 0.03, 0.10, mat('metal', 1, 1, 0x3a3f42), 0, 1.37, 0));
      g.add(box(0.02, 0.10, 0.02, mat('metal', 1, 1), 0, 1.68, 0));
      add(-0.2, -0.2, 0.2, 0.2);
      break;
    }
    case 'curtain': {
      const cw = (p && p.w) || 1.6;
      const cl = new THREE.Mesh(new THREE.PlaneGeometry(cw, 2.1, 12, 1), mat('fabric', 1.4, 1.2, 0x6f7a84));
      cl.position.set(0, 1.32, 0);
      cl.material.side = THREE.DoubleSide;
      const pos = cl.geometry.attributes.position;
      for (let i = 0; i < pos.count; i++) pos.setZ(i, Math.sin(pos.getX(i) * 5.5) * 0.05);
      cl.geometry.computeVertexNormals();
      g.add(cl);
      g.add(box(cw + 0.1, 0.04, 0.04, metal(), 0, 2.42, 0));
      break;
    }
    case 'bin': {
      g.add(new THREE.Mesh(new THREE.CylinderGeometry(0.20, 0.17, 0.52, 12, 1, true), mat('metal', 1, 1)));
      g.children[0].position.y = 0.26;
      g.children[0].castShadow = true;
      add(-0.2, -0.2, 0.2, 0.2);
      break;
    }
    case 'wheelchair': {
      const ch = mat('metal', 1, 1);
      g.add(box(0.46, 0.05, 0.44, ch, 0, 0.46, 0));
      g.add(box(0.46, 0.48, 0.05, ch, 0, 0.72, -0.22));
      for (const sx of [-1, 1]) {
        const wheel = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.022, 6, 16), ch);
        wheel.position.set(sx * 0.25, 0.28, -0.04);
        g.add(wheel);
        g.add(box(0.05, 0.42, 0.05, ch, sx * 0.2, 0.24, 0.16));
      }
      add(-0.26, -0.26, 0.26, 0.26);
      break;
    }
    case 'gurney': {
      const fr = mat('metal', 1, 1);
      g.add(box(0.72, 0.08, 1.95, fr, 0, 0.62, 0));
      g.add(box(0.68, 0.10, 1.88, mat('fabric', 1, 1, 0xa8b0b8), 0, 0.70, 0));
      for (const sx of [-1, 1]) for (const sz of [-1, 1])
        g.add(box(0.05, 0.58, 0.05, fr, sx * 0.3, 0.3, sz * 0.86));
      for (const sx of [-1, 1]) {
        const rail = box(0.03, 0.03, 1.6, fr, sx * 0.35, 0.95, 0);
        g.add(rail);
        g.add(box(0.03, 0.3, 0.03, fr, sx * 0.35, 0.82, -0.7));
      }
      add(-0.36, -1.0, 0.36, 1.0);
      break;
    }
    case 'receptiondesk': {
      const w = 2.6, d = 0.8, h = 1.08;
      g.add(box(w, h, d, mat('wood', 1.6, 1, 0x5a4430), 0, h / 2, 0));
      g.add(box(w + 0.1, 0.06, d + 0.1, mat('tile', 1, 1, 0x2e2a26), 0, h + 0.02, 0));
      g.add(box(w - 0.3, 0.5, 0.04, mat('tile', 1, 1, 0x6c7a86), 0, h - 0.55, -d / 2 - 0.01));
      add(-w / 2, -d / 2, w / 2, d / 2);
      break;
    }
    case 'filingcabinet': {
      const w = 0.5, d = 0.62, h = 1.35;
      g.add(box(w, h, d, mat('metal', 1, 1), 0, h / 2, 0));
      for (let i = 0; i < 4; i++) {
        g.add(box(w - 0.08, 0.28, 0.02, mat('metal', 1, 1), 0, 0.18 + i * 0.31, d / 2 + 0.01));
        g.add(box(0.12, 0.03, 0.03, mat('metal', 1, 1), 0, 0.18 + i * 0.31, d / 2 + 0.04));
      }
      add(-w / 2, -d / 2, w / 2, d / 2);
      break;
    }
    case 'boiler': {
      const shell = new THREE.Mesh(new THREE.CylinderGeometry(1.05, 1.05, 2.6, 14, 1), mat('rust', 2, 1.4));
      shell.position.y = 1.3; shell.castShadow = true; g.add(shell);
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(1.12, 1.12, 0.18, 14, 1), mat('metal', 1, 1, 0x3a3a36));
      cap.position.y = 2.62; g.add(cap);
      for (let i = 0; i < 3; i++) {
        const band = new THREE.Mesh(new THREE.TorusGeometry(1.06, 0.03, 5, 16), mat('metal', 1, 1, 0x2e2e2a));
        band.rotation.x = Math.PI / 2; band.position.y = 0.5 + i * 0.8; g.add(band);
      }
      // furnace door with a dull ember behind it
      g.add(box(0.62, 0.5, 0.1, mat('metal', 1, 1, 0x332f2a), 0, 0.72, 1.03, false));
      g.add(box(0.5, 0.34, 0.04, emissiveMaterial(0x8a2a08, 0.35), 0, 0.72, 1.09, false));
      const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 2.2, 8), mat('metal', 1, 1, 0x33342e));
      pipe.position.set(0, 2.4, -0.9); pipe.rotation.x = Math.PI / 2.6; g.add(pipe);
      add(-1.1, -1.1, 1.1, 1.1);
      break;
    }
    case 'coalpile': {
      const rock = new THREE.Mesh(new THREE.IcosahedronGeometry(0.9, 1), mat('concrete', 1.4, 1.4, 0x2a2b2c));
      rock.scale.set(1.25, 0.42, 1.15);
      rock.position.y = 0.16;
      const pos = rock.geometry.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        const j = 0.82 + ((i * 37) % 11) / 34;
        pos.setX(i, pos.getX(i) * j); pos.setZ(i, pos.getZ(i) * j);
      }
      rock.geometry.computeVertexNormals();
      g.add(rock);
      for (let i = 0; i < 7; i++) {
        const chunk = new THREE.Mesh(new THREE.IcosahedronGeometry(0.1 + (i % 3) * 0.04, 0), mat('concrete', 1, 1, 0x1e2021));
        chunk.position.set(Math.sin(i * 2.1) * 0.85, 0.07, Math.cos(i * 1.7) * 0.8);
        chunk.rotation.set(i, i * 2, i * 3);
        g.add(chunk);
      }
      add(-0.85, -0.7, 0.85, 0.7);
      break;
    }
    case 'morguedrawer': {
      const w = 0.78, h = 0.62, d = 0.10;
      g.add(box(w, h, d, mat('metal', 1, 1, 0x8f98a0), 0, 0.95, 0));
      g.add(box(w - 0.1, 0.05, 0.05, mat('metal', 1, 1), 0, 0.95, 0.07));
      g.add(box(0.16, 0.10, 0.02, mat('paper', 1, 1), w * 0.28, 0.95, 0.06));
      add(-w / 2, -0.05, w / 2, 0.05);
      break;
    }
    default: break;
  }
  for (const extra of dressProp(type, p, mat)) g.add(extra);
  g.position.set(p.x, 0, p.z);
  g.rotation.y = p.rot || 0;
  g.position.y = p.y !== undefined ? p.y : mount;
  // world-space colliders
  const cos = Math.cos(p.rot || 0), sin = Math.sin(p.rot || 0);
  const world = colliders.map((c) => {
    const pts = [[c.x0, c.z0], [c.x1, c.z0], [c.x0, c.z1], [c.x1, c.z1]].map(([x, z]) => [x * cos + z * sin + p.x, -x * sin + z * cos + p.z]);
    const xs = pts.map((q) => q[0]), zs = pts.map((q) => q[1]);
    return { x0: Math.min(...xs), z0: Math.min(...zs), x1: Math.max(...xs), z1: Math.max(...zs), enabled: true, solid: true };
  });
  return { group: g, colliders: world };
}

// ------------------------------------------------------------------ doors
function buildDoor(d) {
  const grp = new THREE.Group();
  grp.position.set(d.x, 0, d.z);
  const w = d.w, h = DOOR_H;
  const leafGrp = new THREE.Group();
  const leaf = box(w - 0.06, h - 0.04, 0.055, mat(d.type === 'metal' ? 'door' : 'wood', 1, 1.8, d.type === 'metal' ? 0x54544c : 0x5a4430), (w - 0.06) / 2, h / 2, 0);
  leafGrp.add(leaf);
  const handle = new THREE.Mesh(new THREE.SphereGeometry(0.035, 8, 8), mat('metal', 1, 1, 0xb0a890));
  handle.position.set(w - 0.18, 1.02, 0.07); leafGrp.add(handle);
  // door numbers: use d.number, else pull the digits out of the label
  // ("Apartment 101" -> 101) so every numbered door actually shows its plate
  const numMatch = d.label ? String(d.label).match(/(\d{1,4})/g) : null;
  const plate = d.number || (numMatch ? numMatch[numMatch.length - 1] : null);
  if (plate) {
    const c = document.createElement('canvas'); c.width = 128; c.height = 128;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#2a2a2a'; ctx.fillRect(0, 0, 128, 128);
    ctx.fillStyle = '#c8b98a'; ctx.font = 'bold 76px Georgia'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(String(plate), 64, 66);
    const t = new THREE.CanvasTexture(c);
    const pl = new THREE.Mesh(new THREE.PlaneGeometry(0.16, 0.16), new THREE.MeshStandardMaterial({ map: t, roughness: 0.7 }));
    pl.position.set(w * 0.5, 1.55, 0.035); leafGrp.add(pl);
  }
  if (d.axis === 'x') { grp.rotation.y = 0; leafGrp.position.x = -w / 2; }
  else { grp.rotation.y = Math.PI / 2; leafGrp.position.x = -w / 2; }
  grp.add(leafGrp);
  // frame
  const fr = box(w, 0.1, 0.2, mat('wood', 1, 1, 0x2e2418), 0, h + 0.03, 0, false);
  if (d.axis !== 'x') fr.rotation.y = Math.PI / 2;
  grp.add(fr);
  return { group: grp, leafGrp, leaf, open: false, angle: 0 };
}

// ------------------------------------------------------------------ world
export function buildWorld(level, quality) {
  const root = new THREE.Group();
  const colliders = [];
  const doors = [];
  const lightObjs = [];
  const interactables = [];
  const props = [];

  // ---- walls
  const seen = new Set();
  const wallMatCache = new Map();
  const addWall = (x1, z1, x2, z2, h, name) => {
    // normalise the segment so the same wall shared by two rooms is only built
    // once: duplicate coplanar walls z-fight into striped bands on screen
    const a = [Math.round(x1 * 100) / 100, Math.round(z1 * 100) / 100];
    const b = [Math.round(x2 * 100) / 100, Math.round(z2 * 100) / 100];
    const first = (a[0] < b[0] || (a[0] === b[0] && a[1] <= b[1])) ? a : b;
    const second = first === a ? b : a;
    const key = first.concat(second).join(',');
    if (seen.has(key)) return;
    seen.add(key);
    const len = Math.hypot(x2 - x1, z2 - z1);
    if (len < 0.02) return;
    const horizontal = Math.abs(z2 - z1) < 0.001;
    const matName = name || 'plaster';
    const material = mat(matName, Math.max(1, len / 3.4), Math.max(1, h / 3.4), undefined, hseed(x1, z1, x2, z2, h) % 991);
    const mesh = box(horizontal ? len : WALL_T, h, horizontal ? WALL_T : len, material,
      (x1 + x2) / 2, h / 2, (z1 + z2) / 2);
    root.add(mesh);
    colliders.push({
      x0: Math.min(x1, x2) - WALL_T / 2, x1: Math.max(x1, x2) + WALL_T / 2,
      z0: Math.min(z1, z2) - WALL_T / 2, z1: Math.max(z1, z2) + WALL_T / 2, enabled: true, wall: true,
    });
  };
  const addLintel = (x1, z1, x2, z2, h, name) => {
    const horizontal = Math.abs(z2 - z1) < 0.001;
    const len = Math.hypot(x2 - x1, z2 - z1);
    const lh = h - DOOR_H;
    if (lh <= 0.02) return;
    const material = mat(name || 'plaster', Math.max(1, len / 2.2), Math.max(1, lh / 2.2), undefined, hseed(x1, z1, x2, z2, lh) % 991);
    const mesh = box(horizontal ? len : WALL_T, lh, horizontal ? WALL_T : len, material,
      (x1 + x2) / 2, DOOR_H + lh / 2, (z1 + z2) / 2);
    root.add(mesh);
  };

  // any door placed on a wall line cuts a real opening in that wall, no matter
  // which room the wall belongs to: a corridor wall used to run straight past
  // every apartment doorway and block it
  const doorCuts = (level.doors || []).map((d) => ({ x: d.x, z: d.z, w: d.w, axis: d.axis }));

  // an opening a room declares on a corridor wall has to be cut in the
  // corridor's own wall as well: the corridor is one long wall from end to end
  // and used to run straight past every doorway that opened onto it, so rooms
  // off a corridor were sealed. Only corridor walls get this, because outside
  // rooms sit against each other on shared lines for other reasons.
  const roomGapCuts = [];
  for (const r2 of level.rooms) {
    for (const d of (r2.doors || [])) {
      if (d.side === 'z0') roomGapCuts.push({ x: d.at, z: r2.z0, w: d.w, axis: 'x' });
      else if (d.side === 'z1') roomGapCuts.push({ x: d.at, z: r2.z1, w: d.w, axis: 'x' });
      else if (d.side === 'x0') roomGapCuts.push({ x: r2.x0, z: d.at, w: d.w, axis: 'z' });
      else if (d.side === 'x1') roomGapCuts.push({ x: r2.x1, z: d.at, w: d.w, axis: 'z' });
    }
  }

  for (const r of level.rooms) {
    const sides = [
      { side: 'z0', a: [r.x0, r.z0], b: [r.x1, r.z0] },
      { side: 'z1', a: [r.x0, r.z1], b: [r.x1, r.z1] },
      { side: 'x0', a: [r.x0, r.z0], b: [r.x0, r.z1] },
      { side: 'x1', a: [r.x1, r.z0], b: [r.x1, r.z1] },
    ];
    for (const s of sides) {
      const horiz = s.side === 'z0' || s.side === 'z1';
      const line = horiz ? s.a[1] : s.a[0];
      const start = horiz ? r.x0 : r.z0;
      const end = horiz ? r.x1 : r.z1;
      const gaps = (r.doors || []).filter((d) => d.side === s.side)
        .map((d) => ({ c: d.at, w: d.w }));
      const cuts = r.corridor ? doorCuts.concat(roomGapCuts) : doorCuts;
      for (const d of cuts) {
        const onLine = horiz ? Math.abs(d.z - line) < 0.06 : Math.abs(d.x - line) < 0.06;
        const along = horiz ? d.x : d.z;
        if (onLine && along > start - 0.2 && along < end + 0.2) gaps.push({ c: along, w: d.w });
      }
      gaps.sort((p, q) => p.c - q.c);
      // drop duplicates that land on the same opening
      for (let i = gaps.length - 1; i > 0; i--) {
        if (Math.abs(gaps[i].c - gaps[i - 1].c) < 0.05) gaps.splice(i, 1);
      }
      let cur = start;
      for (const gp of gaps) {
        const g0 = gp.c - gp.w / 2, g1 = gp.c + gp.w / 2;
        if (g0 > cur + 0.02) {
          if (s.side === 'z0' || s.side === 'z1') addWall(cur, s.a[1], g0, s.a[1], r.h + 0.25, r.wall);
          else addWall(s.a[0], cur, s.a[0], g0, r.h + 0.25, r.wall);
        }
        if (s.side === 'z0' || s.side === 'z1') addLintel(g0, s.a[1], g1, s.a[1], r.h + 0.25, r.wall);
        else addLintel(s.a[0], g0, s.a[0], g1, r.h + 0.25, r.wall);
        cur = g1;
      }
      if (cur < end - 0.02) {
        if (s.side === 'z0' || s.side === 'z1') addWall(cur, s.a[1], end, s.a[1], r.h + 0.25, r.wall);
        else addWall(s.a[0], cur, s.a[0], end, r.h + 0.25, r.wall);
      }
    }

    // floor
    const w = r.x1 - r.x0, d = r.z1 - r.z0;
    const fr = r.floorRep || [Math.max(1, w / 2.4), Math.max(1, d / 2.4)];
    const fm = mat(r.floor || 'floor', fr[0], fr[1], r.floorTint, hseed(r.x0, r.z0, r.x1, r.z1, 3) % 991);
    const floor = plane(w, d, fm);
    floor.rotation.x = -Math.PI / 2;
    floor.position.set((r.x0 + r.x1) / 2, 0, (r.z0 + r.z1) / 2);
    root.add(floor);
    // ceiling
    const cm = mat(r.ceil || 'ceiling', Math.max(1, w / 2.4), Math.max(1, d / 2.4), undefined, hseed(r.x0, r.z0, r.x1, r.z1, 7) % 991);
    const ceil = plane(w, d, cm);
    ceil.rotation.x = Math.PI / 2;
    ceil.position.set((r.x0 + r.x1) / 2, r.ceilH || r.h, (r.z0 + r.z1) / 2);
    root.add(ceil);
  }

  // ---- doors
  for (const d of level.doors) {
    const built = buildDoor(d);
    root.add(built.group);
    const w = d.w;
    const col = d.axis === 'x'
      ? { x0: d.x - w / 2, x1: d.x + w / 2, z0: d.z - 0.09, z1: d.z + 0.09, enabled: true, doorBlock: true }
      : { x0: d.x - 0.09, x1: d.x + 0.09, z0: d.z - w / 2, z1: d.z + w / 2, enabled: true, doorBlock: true };
    colliders.push(col);
    const obj = { data: d, built, collider: col, state: 'closed', locked: !!d.locked };
    doors.push(obj);
    interactables.push({
      object: built.leaf, kind: 'door', ref: obj, label: d.label || 'Door',
      getLabel: () => {
        if (obj.state === 'open') return 'Close';
        if (obj.locked) return 'Locked';
        return 'Open';
      },
    });
  }

  // ---- props
  for (const p of level.props) {
    const built = propMesh(p.type, p, level);
    root.add(built.group);
    for (const c of built.colliders) colliders.push(c);
    props.push({ data: p, built });
    if (p.hide) {
      interactables.push({ object: built.group, kind: 'hide', ref: p, label: 'Hide inside' });
    }
    if (p.type === 'panel') interactables.push({ object: built.group, kind: 'panel', ref: p, label: p.label || 'Breaker panel' });
    if (p.type === 'elevator') interactables.push({ object: built.group, kind: 'elevator', ref: p, label: 'Elevator' });
    if (p.type === 'stairdoor') interactables.push({ object: built.group, kind: 'stairdoor', ref: p, label: 'Stairwell door' });
    if (p.type === 'device') interactables.push({ object: built.group, kind: 'device', ref: p, label: p.label || 'Use' });
    if (p.type === 'document' && p.item) {
      const pick = new THREE.Mesh(new THREE.SphereGeometry(0.22, 6, 6), new THREE.MeshBasicMaterial({ visible: false }));
      pick.position.set(p.x, (p.y !== undefined ? p.y : 0.9) + 0.02, p.z);
      root.add(pick);
      interactables.push({ object: pick, kind: 'document', ref: p, label: 'Read' });
    }
  }

  // ---- items
  const glintTex = (() => {
    const c = document.createElement('canvas'); c.width = c.height = 64;
    const ctx = c.getContext('2d');
    const gr = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, 'rgba(255,236,190,0.95)');
    gr.addColorStop(0.35, 'rgba(255,206,130,0.35)');
    gr.addColorStop(1, 'rgba(255,190,110,0)');
    ctx.fillStyle = gr; ctx.fillRect(0, 0, 64, 64);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  })();
  const glintMaterial = (type) => new THREE.SpriteMaterial({
    map: glintTex, color: type === 'battery' ? 0xcfe0ff : 0xffd79a,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.85,
  });
  const itemObjs = [];
  for (const it of level.items) {
    const g = new THREE.Group();
    g.position.set(it.x, it.y || 0.4, it.z);
    let mesh;
    if (it.type === 'key') {
      // a key has to be findable in a dark room: full-size bow and shaft, plus
      // a warm glint so it reads from a few metres away
      mesh = new THREE.Mesh(new THREE.TorusGeometry(0.075, 0.02, 8, 18), mat('metal', 1, 1, 0xd8b46a));
      mesh.rotation.x = Math.PI / 2;
      const shaft = box(0.022, 0.022, 0.16, mat('metal', 1, 1, 0xd8b46a), 0, 0, 0.11);
      g.add(shaft);
      const bit = box(0.05, 0.022, 0.03, mat('metal', 1, 1, 0xd8b46a), 0.02, 0, 0.17);
      g.add(bit);
    } else if (it.type === 'card') {
      mesh = box(0.09, 0.005, 0.055, new THREE.MeshStandardMaterial({ color: 0xd8d4c8, roughness: 0.4, metalness: 0.2, emissive: 0x222018, emissiveIntensity: 0.4 }));
    } else {
      mesh = new THREE.Mesh(new THREE.CylinderGeometry(0.019, 0.019, 0.09, 10),
        new THREE.MeshStandardMaterial({ color: 0x2a2f38, roughness: 0.35, metalness: 0.7, emissive: 0x0a0c10 }));
    }
    g.add(mesh);
    // every pickup gets a soft glint and a small warm light so nothing the
    // player needs is invisible in the dark
    const glint = new THREE.Sprite(glintMaterial(it.type));
    glint.scale.set(0.42, 0.42, 1);
    g.add(glint);
    const glow = new THREE.PointLight(it.type === 'battery' ? 0xbfd4ff : 0xffc477, 1.7, 3.4, 2);
    glow.position.y = 0.05;
    g.add(glow);
    const pick = new THREE.Mesh(new THREE.SphereGeometry(0.34, 6, 6),
      new THREE.MeshBasicMaterial({ visible: false }));
    g.add(pick);
    root.add(g);
    const obj = { data: it, group: g, taken: false, pick, baseY: g.position.y, phase: Math.random() * Math.PI * 2, glint, glow };
    itemObjs.push(obj);
    interactables.push({
      object: pick, kind: 'item', ref: obj, label: it.name,
      getLabel: () => it.name,
    });
  }

  // ---- lights
  for (const L of level.lights) {
    const g = new THREE.Group();
    g.position.set(L.x, L.y || 2.8, L.z);
    let light = null;
    if (L.type === 'fluorescent') {
      const tube = box(1.15, 0.07, 0.14, emissiveMaterial(0xdfe9ff, 0.02), 0, 0, 0, false);
      const hood = box(1.3, 0.1, 0.28, mat('metal', 1, 1, 0x9a9a94), 0, 0.09, 0, false);
      g.add(tube); g.add(hood);
      light = new THREE.PointLight(0xcfdcff, 0, 12, 1.9);
      light.position.y = -0.1;
      g.add(light);
      L._tube = tube;
    } else if (L.type === 'bulb') {
      const b = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 8), emissiveMaterial(L.color || 0xffd8a0, 2.5));
      g.add(b);
      light = new THREE.PointLight(L.color || 0xffd8a0, L.intensity || 1.5, 11, 1.8);
      g.add(light);
    } else if (L.type === 'exit') {
      const c = document.createElement('canvas'); c.width = 128; c.height = 64;
      const ctx = c.getContext('2d');
      ctx.fillStyle = '#06120a'; ctx.fillRect(0, 0, 128, 64);
      ctx.fillStyle = L.color === 0x66ff88 ? '#7dffa8' : '#ff5a48';
      ctx.font = 'bold 40px Arial'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText('EXIT', 64, 34);
      const t = new THREE.CanvasTexture(c);
      const sign = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.2),
        new THREE.MeshBasicMaterial({ map: t, transparent: false }));
      sign.rotation.y = L.x > 0 ? -Math.PI / 2 : Math.PI / 2;
      g.add(sign);
      light = new THREE.PointLight(L.color === 0x66ff88 ? 0x55ff88 : 0xff2a1a, 0.55, 3.6, 2);
      g.add(light);
    } else if (L.type === 'moon') {
      light = new THREE.PointLight(L.color || 0x6b86b8, L.intensity || 2.6, L.dist || 9, 1.5);
      light.position.y = 0.4;
      g.add(light);
    }
    root.add(g);
    lightObjs.push({ data: L, group: g, light, baseIntensity: L.intensity || (L.type === 'fluorescent' ? 9 : L.type === 'bulb' ? 9 : L.type === 'exit' ? 1.6 : 1), flick: Math.random() * 10, on: !L.power, tube: L._tube });
  }

  return { root, colliders, doors, lights: lightObjs, interactables, items: itemObjs, props };
}
