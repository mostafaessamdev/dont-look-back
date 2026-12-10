import * as THREE from 'three';
import { clamp, mulberry32 } from './util.js?v=2026-12-10j';


// ---------------------------------------------------------------- normal map
function heightCanvas(size, seed) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d');
  const rand = mulberry32(seed);
  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, size, size);
  // pores and grain
  for (let i = 0; i < 5000; i++) {
    const x = rand() * size, y = rand() * size, r = 0.6 + rand() * 2.2;
    ctx.fillStyle = rand() > 0.5 ? 'rgba(255,255,255,0.16)' : 'rgba(0,0,0,0.16)';
    ctx.beginPath(); ctx.arc(x, y, r, 0, 6.2832); ctx.fill();
  }
  // soft creases
  for (let i = 0; i < 60; i++) {
    let x = rand() * size, y = rand() * size;
    ctx.strokeStyle = `rgba(0,0,0,${0.08 + rand() * 0.10})`;
    ctx.lineWidth = 0.8 + rand() * 1.4;
    ctx.beginPath(); ctx.moveTo(x, y);
    for (let s = 0; s < 5; s++) { x += (rand() - 0.5) * size * 0.08; y += (rand() - 0.4) * size * 0.06; ctx.lineTo(x, y); }
    ctx.stroke();
  }
  return c;
}

function normalTexture(heightCanvas) {
  const size = heightCanvas.width;
  const src = heightCanvas.getContext('2d').getImageData(0, 0, size, size).data;
  const out = document.createElement('canvas');
  out.width = out.height = size;
  const octx = out.getContext('2d');
  const img = octx.createImageData(size, size);
  const H = (x, y) => src[((((y % size) + size) % size) * size + (((x % size) + size) % size)) * 4] / 255;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = (H(x + 1, y) - H(x - 1, y)) * 2.4;
      const dy = (H(x, y + 1) - H(x, y - 1)) * 2.4;
      let nx = -dx, ny = -dy, nz = 1;
      const l = Math.hypot(nx, ny, nz) || 1;
      nx /= l; ny /= l; nz /= l;
      const i = (y * size + x) * 4;
      img.data[i] = (nx * 0.5 + 0.5) * 255;
      img.data[i + 1] = (ny * 0.5 + 0.5) * 255;
      img.data[i + 2] = (nz * 0.5 + 0.5) * 255;
      img.data[i + 3] = 255;
    }
  }
  octx.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(out);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

// ---------------------------------------------------------------- materials
function skinCanvas(size, seed, base) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d');
  const rand = mulberry32(seed);
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, size, size);
  for (let i = 0; i < 300; i++) {
    const x = rand() * size, y = rand() * size;
    const r = 4 + rand() * size * 0.09;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    const dark = rand() > 0.45;
    g.addColorStop(0, dark ? 'rgba(74,66,60,0.34)' : 'rgba(198,190,178,0.18)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(x, y, r, 0, 6.2832); ctx.fill();
  }
  ctx.lineWidth = 1.2;
  for (let i = 0; i < 90; i++) {
    let x = rand() * size, y = rand() * size;
    ctx.strokeStyle = `rgba(58,48,52,${0.12 + rand() * 0.2})`;
    ctx.beginPath(); ctx.moveTo(x, y);
    for (let s = 0; s < 7; s++) {
      x += (rand() - 0.5) * size * 0.10;
      y += (rand() - 0.3) * size * 0.07;
      ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
  const gg = ctx.createLinearGradient(0, size * 0.5, 0, size);
  gg.addColorStop(0, 'rgba(0,0,0,0)');
  gg.addColorStop(1, 'rgba(30,25,22,0.6)');
  ctx.fillStyle = gg; ctx.fillRect(0, size * 0.5, size, size * 0.5);
  const img = ctx.getImageData(0, 0, size, size);
  for (let i = 0; i < img.data.length; i += 4) {
    const n = (rand() - 0.5) * 20;
    img.data[i] += n; img.data[i + 1] += n; img.data[i + 2] += n;
  }
  ctx.putImageData(img, 0, 0);
  return c;
}

function makeSkin(seed, base, flat) {
  const size = 256;
  const c = skinCanvas(size, seed, base);
  const color = new THREE.CanvasTexture(c);
  color.wrapS = color.wrapT = THREE.RepeatWrapping;
  color.colorSpace = THREE.SRGBColorSpace;
  const b = document.createElement('canvas');
  b.width = b.height = size;
  b.getContext('2d').drawImage(c, 0, 0);
  const bump = new THREE.CanvasTexture(b);
  bump.wrapS = bump.wrapT = THREE.RepeatWrapping;
  const nrm = normalTexture(heightCanvas(256, seed + 11));
  nrm.repeat.set(3, 3);
  return new THREE.MeshStandardMaterial({
    map: color, bumpMap: bump, bumpScale: 0.012, normalMap: nrm,
    normalScale: new THREE.Vector2(0.85, 0.85),
    color: 0xc2bdb2, roughness: 0.97, metalness: 0.0,
    flatShading: !!flat,
  });
}

function limb(rTop, rBot, len, mat) {
  const g = new THREE.Group();
  const geo = new THREE.CylinderGeometry(rTop, rBot, len, 8, 1, false);
  const m = new THREE.Mesh(geo, mat);
  m.position.y = -len / 2;
  m.castShadow = true; m.receiveShadow = true;
  g.add(m);
  return g;
}
function joint(r, mat) {
  const m = new THREE.Mesh(new THREE.IcosahedronGeometry(r, 0), mat);
  m.castShadow = true;
  return m;
}

// ---------------------------------------------------------------- head
// One continuous mesh: cranium, brow, cheeks, jaw and chin sculpted into a
// single smooth form. No glued-on blocks, no flat shading.
function headGeometry() {
  const g = new THREE.SphereGeometry(0.124, 40, 30);
  const pos = g.attributes.position;
  const v = new THREE.Vector3();
  const gauss = (x, c, w) => Math.exp(-((x - c) / w) * ((x - c) / w));
  const SOCKET = [{ x: -0.048, y: 0.030, z: 0.088 }, { x: 0.048, y: 0.030, z: 0.088 }];
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    const nx = v.x / 0.124, ny = v.y / 0.124, nz = v.z / 0.124;
    const front = Math.max(0, nz);
    let r = 1;
    // cranium: a little narrower at the top
    r *= 1 - 0.06 * Math.max(0, ny);
    // brow shelf
    r += 0.085 * gauss(ny, 0.24, 0.13) * front;
    // cheekbones
    r += 0.055 * gauss(Math.abs(nx), 0.55, 0.20) * gauss(ny, -0.06, 0.20) * front;
    // temple hollow
    r -= 0.075 * gauss(Math.abs(nx), 0.88, 0.16) * gauss(ny, 0.20, 0.22);
    // jaw taper toward the chin, and a squared chin
    if (ny < 0) r *= 1 - 0.30 * ny * ny;
    r += 0.040 * gauss(ny, -0.62, 0.16) * front;
    // flat occiput
    if (nz < -0.35) r *= 0.94;
    v.multiplyScalar(r);
    // eye sockets: carve real hollows into the surface
    for (const sc of SOCKET) {
      const dx = v.x - sc.x, dy = v.y - sc.y, dz = v.z - sc.z;
      const d2 = dx * dx + dy * dy + dz * dz;
      const k = Math.exp(-d2 / 0.0016);
      if (v.z > 0.03) {
        v.z -= 0.052 * k;
        v.x += Math.sign(sc.x) * 0.010 * k;
      }
    }
    // a touch of asymmetry, so it is not a mannequin
    v.x *= 0.96 + 0.02 * Math.sin(ny * 5.0);
    pos.setXYZ(i, v.x, v.y, v.z);
  }
  g.computeVertexNormals();
  return g;
}

// ---------------------------------------------------------------- creature
export function buildCreature() {
  const skin = makeSkin(1337, '#8d877d', false);
  const cloth = new THREE.MeshStandardMaterial({ color: 0x0b0b0d, roughness: 1.0, metalness: 0 });
  const dark = new THREE.MeshBasicMaterial({ color: 0x000000 });
  const glintMat = new THREE.MeshBasicMaterial({ color: 0x521806 });

  const root = new THREE.Group();
  root.rotation.y = Math.PI;               // modelled facing +Z, AI forward is -Z
  const body = new THREE.Group();
  root.add(body);

  // ---- pelvis -------------------------------------------------------------
  const pelvis = new THREE.Group();
  pelvis.position.y = 1.04;
  body.add(pelvis);
  const pelvisMesh = new THREE.Mesh(new THREE.IcosahedronGeometry(0.15, 0), skin);
  pelvisMesh.scale.set(1.02, 0.76, 0.70);
  pelvisMesh.castShadow = true;
  pelvis.add(pelvisMesh);

  // ---- torso: long, hunched, wide across the shoulders --------------------
  const spine = new THREE.Group();
  spine.position.y = 0.02;
  pelvis.add(spine);
  const profile = [];
  for (const [r, y] of [
    [0.115, 0.00], [0.132, 0.10], [0.158, 0.24], [0.182, 0.38],
    [0.205, 0.50], [0.208, 0.58], [0.155, 0.64],
  ]) profile.push(new THREE.Vector2(r, y));
  const torso = new THREE.Mesh(new THREE.LatheGeometry(profile, 12), skin);
  torso.scale.z = 0.60;
  torso.castShadow = true; torso.receiveShadow = true;
  spine.add(torso);

  // sternum + rib ridges, sunk under the skin
  const sternum = new THREE.Mesh(new THREE.CapsuleGeometry(0.014, 0.22, 2, 6), skin);
  sternum.position.set(0, 0.36, 0.085);
  sternum.scale.z = 0.6;
  spine.add(sternum);
  for (let i = 0; i < 4; i++) {
    const rib = new THREE.Mesh(new THREE.CapsuleGeometry(0.010, 0.175 - i * 0.026, 2, 6), skin);
    rib.rotation.z = Math.PI / 2;
    rib.position.set(0, 0.395 - i * 0.062, 0.062 - i * 0.004);
    rib.scale.z = 0.45;
    spine.add(rib);
  }
  // clavicle line
  for (const s of [-1, 1]) {
    const clav = new THREE.Mesh(new THREE.CapsuleGeometry(0.013, 0.14, 2, 6), skin);
    clav.rotation.z = Math.PI / 2 - s * 0.20;
    clav.position.set(s * 0.095, 0.585, 0.055);
    clav.castShadow = true;
    spine.add(clav);
  }
  // the rag it wears
  const rag = new THREE.Mesh(new THREE.CylinderGeometry(0.155, 0.185, 0.24, 8, 1, true), cloth);
  rag.position.y = -0.06;
  spine.add(rag);

  // ---- neck: thicker, with tendons, head pushed forward -------------------
  const neckPivot = new THREE.Group();
  neckPivot.position.set(0, 0.60, 0.015);
  spine.add(neckPivot);
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.070, 0.16, 10), skin);
  neck.position.y = 0.075;
  neck.castShadow = true;
  neckPivot.add(neck);
  for (const s of [-1, 1]) {
    const tendon = new THREE.Mesh(new THREE.CapsuleGeometry(0.012, 0.13, 2, 5), skin);
    tendon.position.set(s * 0.032, 0.075, 0.028);
    tendon.rotation.x = 0.10;
    neckPivot.add(tendon);
  }

  const headPivot = new THREE.Group();
  headPivot.position.set(0, 0.165, 0.030);   // looms forward of the spine
  neckPivot.add(headPivot);

  const skull = new THREE.Mesh(headGeometry(), skin);
  skull.position.y = 0.055;
  skull.scale.set(1.07, 1.10, 1.07);
  skull.castShadow = true; skull.receiveShadow = true;
  headPivot.add(skull);

  // eye voids: absolute darkness set inside the sculpted hollows, with a
  // glint that only shows when it is hunting
  const glints = [];
  for (const sc of [-1, 1]) {
    const void_ = new THREE.Mesh(new THREE.SphereGeometry(0.032, 12, 10), dark);
    void_.position.set(sc * 0.048, 0.030, 0.074);
    void_.scale.set(1, 0.92, 0.8);
    headPivot.add(void_);
    const glint = new THREE.Mesh(new THREE.SphereGeometry(0.0075, 6, 6), glintMat);
    glint.position.set(sc * 0.048, 0.028, 0.090);
    glint.visible = false;
    headPivot.add(glint);
    glints.push(glint);
  }

  // ---- shoulders: a deltoid mass, not a ball ------------------------------
  const makeArm = (side) => {
    const shoulder = new THREE.Group();
    shoulder.position.set(side * 0.188, 0.545 - (side > 0 ? 0.020 : 0), 0.005);
    spine.add(shoulder);
    const delt = new THREE.Mesh(new THREE.IcosahedronGeometry(0.078, 0), skin);
    delt.scale.set(0.92, 1.05, 0.86);
    delt.castShadow = true;
    shoulder.add(delt);

    const upper = limb(0.050, 0.040, 0.46, skin);
    shoulder.add(upper);

    const elbow = new THREE.Group();
    elbow.position.y = -0.46;
    shoulder.add(elbow);
    elbow.add(joint(0.042, skin));

    const fore = limb(0.040, 0.028, 0.44, skin);
    elbow.add(fore);

    const wrist = new THREE.Group();
    wrist.position.y = -0.44;
    elbow.add(wrist);
    const palm = new THREE.Mesh(new THREE.BoxGeometry(0.058, 0.10, 0.026), skin);
    palm.position.y = -0.05;
    palm.castShadow = true;
    wrist.add(palm);

    // fingers: too long, and one joint too many
    for (let f = 0; f < 4; f++) {
      const base = new THREE.Group();
      base.position.set(-0.021 + f * 0.014, -0.10, 0);
      const l1 = 0.075 + (f === 1 ? 0.012 : 0) + (f === 2 ? 0.006 : 0);
      const s1 = limb(0.0072, 0.0062, l1, skin);
      s1.rotation.x = 0.14;
      base.add(s1);
      const mid = new THREE.Group();
      mid.position.y = -l1;
      s1.add(mid);
      const s2 = limb(0.0062, 0.0050, l1 * 0.82, skin);
      s2.rotation.x = 0.22;
      mid.add(s2);
      const tip = new THREE.Group();
      tip.position.y = -l1 * 0.82;
      s2.add(tip);
      const s3 = limb(0.0050, 0.0028, l1 * 0.6, skin);
      s3.rotation.x = 0.26;
      tip.add(s3);
      wrist.add(base);
    }
    const thumb = new THREE.Mesh(new THREE.CapsuleGeometry(0.008, 0.075, 2, 5), skin);
    thumb.position.set(side * -0.036, -0.085, 0.012);
    thumb.rotation.z = side * 0.7;
    wrist.add(thumb);
    return { shoulder, elbow, wrist, delt };
  };
  const armL = makeArm(-1);
  const armR = makeArm(1);

  // ---- legs ---------------------------------------------------------------
  const makeLeg = (side) => {
    const hip = new THREE.Group();
    hip.position.set(side * 0.092, -0.03, 0);
    pelvis.add(hip);
    hip.add(joint(0.070, skin));
    const thigh = limb(0.072, 0.052, 0.50, skin);
    hip.add(thigh);
    const knee = new THREE.Group();
    knee.position.y = -0.50;
    hip.add(knee);
    knee.add(joint(0.052, skin));
    const shin = limb(0.050, 0.034, 0.46, skin);
    knee.add(shin);
    const ankle = new THREE.Group();
    ankle.position.y = -0.46;
    knee.add(ankle);
    const foot = new THREE.Mesh(new THREE.BoxGeometry(0.082, 0.052, 0.215), skin);
    foot.position.set(0, -0.026, 0.050);
    foot.castShadow = true;
    ankle.add(foot);
    return { hip, knee, ankle };
  };
  const legL = makeLeg(-1);
  const legR = makeLeg(1);

  // ---- animation ----------------------------------------------------------
  const st = {
    phase: 0, lean: 0, headYaw: 0, headYawT: 0, headPitch: 0, headPitchT: 0,
    breathe: 0, twitch: 0, twitchT: 2.2, limp: 0.18, t: 0, hunting: false,
  };
  const rand = mulberry32(4242);

  function update(dt, o = {}) {
    const speed = o.speed || 0;
    const moving = !!o.moving;
    const chase = !!o.chase;
    st.t += dt;
    st.hunting = chase;

    // deliberately uneven gait: the two legs run at different rates and one
    // drags, so the steps never settle into a clean rhythm
    const strideRate = moving ? clamp(speed * 2.4, 1.6, 6.2) : 0;
    st.phase += dt * strideRate;
    const p = st.phase;
    const pL = p;
    const pR = p + Math.PI + Math.sin(p * 0.37) * 0.24;
    const amp = chase ? 0.95 : moving ? 0.58 : 0.0;

    const legPose = (leg, ph, side) => {
      const swing = Math.sin(ph) * amp;
      const lift = Math.max(0, Math.sin(ph + 0.6));
      leg.hip.rotation.x = -swing;
      leg.knee.rotation.x = lift * (0.78 + (side > 0 ? st.limp : 0)) + (moving ? 0.06 : 0.02);
      leg.ankle.rotation.x = -lift * 0.45 + 0.08;
      leg.hip.rotation.z = side * (0.03 + (moving ? Math.sin(ph) * 0.02 : 0));
    };
    legPose(legL, pL, -1);
    legPose(legR, pR, 1);

    const armAmp = amp * (chase ? 1.25 : 0.70);
    armL.shoulder.rotation.x = -Math.sin(p + 0.9) * armAmp;
    armR.shoulder.rotation.x = Math.sin(pR + 0.9) * armAmp;
    armL.shoulder.rotation.z = 0.07 + (chase ? 0.16 : 0.03);
    armR.shoulder.rotation.z = -0.07 - (chase ? 0.16 : 0.03);
    armL.elbow.rotation.x = -0.18 - Math.max(0, Math.sin(p + 0.9)) * 0.30 - (chase ? 0.55 : 0);
    armR.elbow.rotation.x = -0.18 - Math.max(0, Math.sin(pR + 0.9)) * 0.30 - (chase ? 0.55 : 0);
    armL.wrist.rotation.x = 0.28 + Math.sin(p * 1.3) * 0.10;
    armR.wrist.rotation.x = 0.28 + Math.sin(pR * 1.3) * 0.10;

    // permanent hunch
    const targetLean = chase ? 0.40 : moving ? 0.24 : 0.20;
    st.lean += (targetLean - st.lean) * Math.min(1, dt * 3);
    spine.rotation.x = st.lean;
    spine.rotation.z = Math.sin(p) * (moving ? 0.05 : 0.008);
    spine.rotation.y = Math.sin(p * 0.5) * (moving ? 0.05 : 0.01);
    st.breathe += dt * (moving ? 3.2 : 1.1);
    const br = Math.sin(st.breathe) * (moving ? 0.006 : 0.013);
    torso.scale.set(1 + br * 0.4, 1 + br, 0.60 + br * 0.3);

    body.position.y = moving ? Math.abs(Math.sin(p)) * 0.038 - 0.012 : Math.sin(st.t * 0.9) * 0.009;
    body.rotation.z = Math.sin(p) * (moving ? 0.026 : 0.0);

    // head: turns toward what it heard, with a slow wrong twitch
    st.twitchT -= dt;
    if (st.twitchT <= 0) {
      st.twitchT = 1.3 + rand() * 3.4;
      st.twitch = (rand() - 0.5) * 0.36;
      st.headPitchT = (rand() - 0.5) * 0.22;
    }
    if (o.lookLocal) {
      const lx = o.lookLocal.x, ly = o.lookLocal.y, lz = o.lookLocal.z;
      st.headYawT = clamp(Math.atan2(lx, lz), -1.10, 1.10);
      st.headPitchT = clamp(-Math.atan2(ly - 0.02, Math.max(0.2, Math.hypot(lx, lz))), -0.45, 0.30);
    } else {
      st.headYawT *= 0.98;
    }
    const lookK = Math.min(1, dt * (chase ? 6.5 : 2.6));
    st.headYaw += (st.headYawT - st.headYaw) * lookK;
    st.headPitch += (st.headPitchT - st.headPitch) * lookK;
    neckPivot.rotation.y = st.headYaw * 0.45 + st.twitch * 0.4;
    headPivot.rotation.y = st.headYaw * 0.55 + st.twitch * 0.6;
    headPivot.rotation.x = st.headPitch * 0.6;
    neckPivot.rotation.x = -0.10 + st.headPitch * 0.4;
    headPivot.rotation.z = 0.055 + Math.sin(st.t * 0.7) * 0.05 + st.twitch * 0.3;

    for (const g of glints) g.visible = chase;
  }

  return { root, body, spine, headPivot, neckPivot, armL, armR, legL, legR, update, state: st };
}
