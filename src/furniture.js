import * as THREE from 'three';

// Extra geometry that turns the base prop boxes into furniture with actual
// shape: legs, panels, handles, cushions, fins, taps, cloth.
// Every helper returns a mesh already positioned in the prop's local space
// (origin at the prop's base, front facing +Z).

const M = {
  wood: (mat) => mat('wood', 1.2, 1.2),
  darkWood: (mat) => mat('wood', 1.0, 1.0, 0x4a3826),
  fabric: (mat, tint) => mat('fabric', 1.6, 1.6, tint),
  metal: (mat) => mat('metal', 1, 1),
  rust: (mat) => mat('rust', 1, 1),
  tile: (mat, tint) => mat('tile', 1, 1, tint || 0xe6e2d8),
  paper: (mat) => mat('paper', 1, 1),
  plaster: (mat) => mat('plaster', 1, 1),
};

function b(w, h, d, m, x = 0, y = 0, z = 0) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
  mesh.position.set(x, y, z);
  mesh.castShadow = true; mesh.receiveShadow = true;
  return mesh;
}
function cyl(rt, rb, h, m, x = 0, y = 0, z = 0, seg = 10) {
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), m);
  mesh.position.set(x, y, z);
  mesh.castShadow = true; mesh.receiveShadow = true;
  return mesh;
}
function cloth(w, h, m, folds = 5, amp = 0.035) {
  // a hanging sheet with real folds, so curtains and blankets are not flat
  const g = new THREE.PlaneGeometry(w, h, 18, 4);
  const pos = g.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i);
    const f = Math.sin((x / w) * Math.PI * folds) * amp;
    const taper = 1 - (y + h / 2) / h * 0.25;
    pos.setZ(i, f * taper);
  }
  g.computeVertexNormals();
  const mesh = new THREE.Mesh(g, m);
  mesh.castShadow = true; mesh.receiveShadow = true;
  return mesh;
}

export function dressProp(type, p, mat) {
  const out = [];
  switch (type) {
    case 'bed': {
      const w = 1.36, d = 1.98, h = 0.52;
      const wd = M.wood(mat);
      // legs
      for (const sx of [-1, 1]) for (const sz of [-1, 1])
        out.push(b(0.07, 0.22, 0.07, M.darkWood(mat), sx * (w / 2 - 0.07), 0.11, sz * (d / 2 - 0.07)));
      // mattress sag + folded blanket at the foot
      const blanket = cloth(w - 0.04, 0.62, M.fabric(mat, 0x4d4750), 4, 0.03);
      blanket.rotation.x = -Math.PI / 2;
      blanket.position.set(0, h + 0.03, d * 0.22);
      out.push(blanket);
      const sheet = cloth(w - 0.12, 0.9, M.fabric(mat, 0x9c968a), 5, 0.022);
      sheet.rotation.x = -Math.PI / 2;
      sheet.position.set(0, h + 0.005, -d * 0.2);
      out.push(sheet);
      // headboard slats
      for (let i = 0; i < 5; i++)
        out.push(b(0.055, 0.72, 0.035, wd, -w / 2 + 0.12 + i * (w - 0.24) / 4, 0.62, -d / 2 + 0.03));
      break;
    }
    case 'wardrobe': {
      const w = 1.16, d = 0.58, h = 2.06;
      const wd = M.darkWood(mat);
      // two door panels with an inset frame, a shadow gap between them
      for (const s of [-1, 1]) {
        const px = s * (w / 4);
        out.push(b(w / 2 - 0.03, h - 0.16, 0.03, wd, px, h / 2, d / 2 + 0.012));
        out.push(b(w / 2 - 0.14, h - 0.44, 0.012, M.wood(mat), px, h / 2, d / 2 + 0.028));
        out.push(b(0.022, 0.14, 0.022, M.metal(mat), s * 0.045, h * 0.52, d / 2 + 0.05));
      }
      out.push(b(w + 0.06, 0.05, d + 0.05, wd, 0, h - 0.02, 0));   // cornice
      out.push(b(w + 0.04, 0.04, d + 0.04, wd, 0, 0.02, 0));       // plinth
      break;
    }
    case 'table': {
      const w = 1.1, d = 0.7, h = 0.74;
      out.push(b(w - 0.06, 0.07, d - 0.06, M.darkWood(mat), 0, h - 0.06, 0)); // apron
      for (const sx of [-1, 1]) for (const sz of [-1, 1])
        out.push(cyl(0.028, 0.022, h - 0.08, M.darkWood(mat), sx * (w / 2 - 0.07), (h - 0.08) / 2, sz * (d / 2 - 0.07), 8));
      break;
    }
    case 'desk': {
      const w = 1.3, d = 0.62, h = 0.75;
      out.push(b(w - 0.1, 0.24, d - 0.08, M.darkWood(mat), 0.06, h - 0.18, 0));
      out.push(b(0.3, 0.1, 0.02, M.metal(mat), 0.06, h - 0.2, d / 2 - 0.03)); // drawer pull
      for (const sx of [-1, 1])
        out.push(b(0.05, h - 0.05, 0.05, M.darkWood(mat), sx * (w / 2 - 0.06), (h - 0.05) / 2, -d / 2 + 0.06));
      break;
    }
    case 'chair': {
      const w = 0.46, d = 0.46;
      out.push(b(w - 0.06, 0.06, d - 0.06, M.fabric(mat, 0x3e3a40), 0, 0.48, 0)); // cushion
      for (let i = 0; i < 3; i++)
        out.push(b(w - 0.12, 0.05, 0.03, M.darkWood(mat), 0, 0.56 + i * 0.14, -d / 2 + 0.05)); // back slats
      break;
    }
    case 'sofa': {
      const w = 1.95, d = 0.88, h = 0.44;
      for (let i = -1; i <= 1; i++) {
        const c = b(w / 3 - 0.06, 0.14, d - 0.2, M.fabric(mat, 0x4a4450), i * (w / 3), h + 0.06, 0.04);
        c.rotation.x = 0.03;
        out.push(c);
        out.push(b(w / 3 - 0.08, 0.34, 0.12, M.fabric(mat, 0x403a46), i * (w / 3), h + 0.28, -d / 2 + 0.14));
      }
      out.push(b(w - 0.05, 0.16, 0.06, M.fabric(mat, 0x3c3742), 0, 0.1, d / 2 - 0.04)); // skirt
      break;
    }
    case 'sink': {
      const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.13, 0.16, 14, 1, true), M.tile(mat));
      bowl.position.set(0, 0.82, 0);
      bowl.castShadow = true;
      out.push(bowl);
      out.push(cyl(0.05, 0.07, 0.78, M.tile(mat), 0, 0.39, 0, 10)); // pedestal
      const spout = cyl(0.014, 0.014, 0.16, M.metal(mat), 0, 1.03, -0.14, 8);
      out.push(spout);
      const neck = cyl(0.014, 0.014, 0.14, M.metal(mat), 0, 1.1, -0.08, 8);
      neck.rotation.x = Math.PI / 2.4;
      out.push(neck);
      out.push(cyl(0.012, 0.012, 0.05, M.metal(mat), 0.09, 0.98, -0.14, 8)); // tap handle
      break;
    }
    case 'radiator': {
      for (let i = 0; i < 9; i++)
        out.push(b(0.06, 0.42, 0.09, M.rust(mat), -0.44 + i * 0.11, 0.56, 0));
      out.push(cyl(0.022, 0.022, 1.0, M.rust(mat), 0, 0.34, 0, 8));
      out.push(cyl(0.022, 0.022, 1.0, M.rust(mat), 0, 0.78, 0, 8));
      out.push(cyl(0.03, 0.03, 0.06, M.metal(mat), 0.52, 0.34, 0.05, 8)); // valve
      break;
    }
    case 'nightstand': {
      const w = 0.5, d = 0.44, h = 0.6;
      out.push(b(w - 0.06, 0.02, 0.02, M.metal(mat), 0, h * 0.62, d / 2 + 0.005));
      out.push(b(w - 0.04, 0.015, d - 0.04, M.darkWood(mat), 0, h + 0.008, 0));
      break;
    }
    case 'kitchenCounter': {
      const w = 2.2, d = 0.64, h = 0.9;
      for (let i = -1; i <= 1; i++) {
        out.push(b(w / 3 - 0.08, h - 0.24, 0.02, M.wood(mat), i * (w / 3), h / 2 - 0.04, d / 2 + 0.01));
        out.push(b(0.02, 0.12, 0.02, M.metal(mat), i * (w / 3) + 0.2, h / 2, d / 2 + 0.04));
      }
      out.push(b(w, 0.35, 0.02, M.tile(mat, 0xd8d4c8), 0, h + 0.2, -d / 2 + 0.02)); // splashback
      break;
    }
    case 'toilet': {
      const seat = new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.035, 8, 16), M.tile(mat));
      seat.rotation.x = Math.PI / 2;
      seat.position.set(0, 0.42, 0.05);
      out.push(seat);
      out.push(b(0.4, 0.03, 0.16, M.tile(mat), 0, 0.62, -0.24));
      break;
    }
    case 'bathtub': {
      out.push(cyl(0.02, 0.02, 0.18, M.metal(mat), -0.55, 0.62, 0, 8));
      out.push(cyl(0.016, 0.016, 0.14, M.metal(mat), -0.55, 0.7, 0.06, 8));
      out.push(cyl(0.03, 0.03, 0.01, M.metal(mat), 0.4, 0.51, 0, 10));
      break;
    }
    case 'window': {
      const w = 1.5, h = 1.35;
      out.push(b(w + 0.24, 0.07, 0.22, M.wood(mat), 0, -h / 2 - 0.06, 0.06)); // sill
      const rod = cyl(0.016, 0.016, w + 0.5, M.metal(mat), 0, h / 2 + 0.16, 0.16, 8);
      rod.rotation.z = Math.PI / 2;
      out.push(rod);
      for (const s of [-1, 1]) {
        const c = cloth(0.52, h + 0.35, M.fabric(mat, 0x2e2a30), 4, 0.05);
        c.position.set(s * (w / 2 + 0.02), h / 2 - 0.02, 0.18);
        if (s > 0) c.rotation.y = 0.12;
        out.push(c);
      }
      break;
    }
    case 'rug': {
      const r = cloth(2.2, 1.4, M.fabric(mat, 0x3a3038), 3, 0.012);
      r.rotation.x = -Math.PI / 2;
      r.position.y = 0.012;
      out.push(r);
      break;
    }
    case 'shelf': {
      const w = 0.92, d = 0.34;
      for (let i = 0; i < 3; i++) {
        out.push(b(w - 0.08, 0.02, d - 0.04, M.darkWood(mat), 0, 0.42 + i * 0.45, 0));
      }
      break;
    }
    case 'plant': {
      for (let i = 0; i < 7; i++) {
        const leaf = b(0.03, 0.42, 0.12, M.fabric(mat, 0x2c3524), (Math.random() - 0.5) * 0.18, 0.62 + Math.random() * 0.2, (Math.random() - 0.5) * 0.18);
        leaf.rotation.z = (Math.random() - 0.5) * 0.9;
        leaf.rotation.x = (Math.random() - 0.5) * 0.7;
        out.push(leaf);
      }
      break;
    }
    default: break;
  }
  return out;
}
