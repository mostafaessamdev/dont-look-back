import * as THREE from 'three';
import { clamp, dist, segBox, angleLerp, rnd } from './util.js';

const SIGHT = 15.5;
const FOV = Math.PI * 0.62;
const CATCH = 1.12;

export class Stalker {
  constructor(scene, world, level, audio) {
    this.world = world;
    this.level = level;
    this.audio = audio;
    this.group = new THREE.Group();
    this.state = 'dormant';
    this.stateT = 0;
    this.pos = new THREE.Vector3(0, 0, 0);
    this.facing = 0;
    this.path = [];
    this.pathI = 0;
    this.lastKnown = null;
    this.target = null;
    this.walkPhase = 0;
    this.stuck = 0;
    this.lastPos = new THREE.Vector3();
    this.doorCb = null;
    this.onCatch = null;
    this.onSpot = null;
    this.spottedOnce = false;
    this.los = false;
    this.noise = 0;
    this.build();
    scene.add(this.group);
    this.buildGraph();
    this.group.visible = false;
  }

  build() {
    const dark = new THREE.MeshStandardMaterial({ color: 0x0b0c0e, roughness: 0.96, metalness: 0.0 });
    const dark2 = new THREE.MeshStandardMaterial({ color: 0x060708, roughness: 1.0, metalness: 0.0 });
    const mk = (w, h, d, m, x, y, z) => {
      const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
      b.position.set(x, y, z); b.castShadow = true; b.receiveShadow = true;
      return b;
    };
    const body = new THREE.Group();
    // torso, slightly hunched
    const torso = mk(0.44, 0.86, 0.26, dark, 0, 1.32, 0);
    torso.rotation.x = 0.12;
    body.add(torso);
    const hips = mk(0.36, 0.22, 0.24, dark, 0, 0.86, 0);
    body.add(hips);
    // long neck + head
    const neck = mk(0.11, 0.18, 0.11, dark2, 0, 1.82, 0.02);
    body.add(neck);
    const head = mk(0.2, 0.28, 0.23, dark2, 0, 2.0, 0.02);
    head.rotation.x = 0.18;
    body.add(head);
    // arms (upper + lower), hanging too long
    const arm = (side) => {
      const g = new THREE.Group();
      const up = mk(0.09, 0.52, 0.09, dark, 0, -0.26, 0);
      const lo = mk(0.08, 0.56, 0.08, dark, 0, -0.78, 0);
      const hand = mk(0.1, 0.16, 0.07, dark2, 0, -1.08, 0);
      g.add(up); g.add(lo); g.add(hand);
      g.position.set(side * 0.27, 1.66, 0);
      return g;
    };
    this.armL = arm(-1); this.armR = arm(1);
    body.add(this.armL); body.add(this.armR);
    const leg = (side) => {
      const g = new THREE.Group();
      const up = mk(0.13, 0.5, 0.13, dark, 0, -0.25, 0);
      const lo = mk(0.11, 0.46, 0.11, dark, 0, -0.72, 0);
      const foot = mk(0.12, 0.08, 0.26, dark2, 0, -0.96, 0.06);
      g.add(up); g.add(lo); g.add(foot);
      g.position.set(side * 0.12, 0.82, 0);
      return g;
    };
    this.legL = leg(-1); this.legR = leg(1);
    body.add(this.legL); body.add(this.legR);
    // faint eyes so it reads as a face when the torch hits it
    const eyeMat = new THREE.MeshBasicMaterial({ color: 0x2a0d08 });
    for (const s of [-1, 1]) {
      const e = new THREE.Mesh(new THREE.SphereGeometry(0.022, 6, 6), eyeMat);
      e.position.set(s * 0.055, 2.01, 0.13);
      body.add(e);
    }
    this.body = body;
    this.group.add(body);
    this.group.scale.set(1, 1.04, 1);
  }

  // ------------------------------------------------------------------ nav
  buildGraph() {
    const L = this.level;
    const nodes = [];
    const add = (x, z) => { nodes.push({ x, z, i: nodes.length, links: [] }); return nodes[nodes.length - 1]; };
    for (const r of L.rooms) add((r.x0 + r.x1) / 2, (r.z0 + r.z1) / 2);
    for (let x = -24; x <= 24; x += 4) add(x, 0);
    for (const g of L.gaps) {
      if (g.dir === 'x') { add(g.x, g.z - 0.95); add(g.x, g.z + 0.95); }
      else { add(g.x - 0.95, g.z); add(g.x + 0.95, g.z); }
    }
    const walls = this.world.colliders.filter((c) => c.wall);
    const los = (a, b) => {
      for (const w of walls) if (segBox(a.x, a.z, b.x, b.z, w)) return false;
      return true;
    };
    for (let i = 0; i < nodes.length; i++) {
      for (let j = i + 1; j < nodes.length; j++) {
        const a = nodes[i], b = nodes[j];
        const d = Math.hypot(a.x - b.x, a.z - b.z);
        if (d > 9.5) continue;
        if (los(a, b)) { a.links.push(b); b.links.push(a); }
      }
    }
    this.nodes = nodes;
    this.losFn = los;
  }

  nearestNode(x, z) {
    let best = null, bd = Infinity;
    for (const n of this.nodes) {
      const d = (n.x - x) ** 2 + (n.z - z) ** 2;
      if (d < bd) { bd = d; best = n; }
    }
    return best;
  }

  findPath(fromX, fromZ, toX, toZ) {
    const start = this.nearestNode(fromX, fromZ);
    const goal = this.nearestNode(toX, toZ);
    if (!start || !goal) return [{ x: toX, z: toZ }];
    if (start === goal) return [{ x: toX, z: toZ }];
    const prev = new Map();
    const q = [start];
    const seen = new Set([start.i]);
    while (q.length) {
      const cur = q.shift();
      if (cur === goal) break;
      for (const n of cur.links) if (!seen.has(n.i)) { seen.add(n.i); prev.set(n.i, cur); q.push(n); }
    }
    if (!prev.has(goal.i)) return [{ x: toX, z: toZ }];
    const out = [];
    let cur = goal;
    while (cur && cur !== start) { out.unshift({ x: cur.x, z: cur.z }); cur = prev.get(cur.i); }
    out.push({ x: toX, z: toZ });
    return out;
  }

  // ------------------------------------------------------------------ senses
  canSee(player) {
    if (player.hidden) return false;
    const d = dist(this.pos.x, this.pos.z, player.pos.x, player.pos.z);
    const crouchK = 1 - player.crouch * 0.35;
    const range = SIGHT * crouchK;
    if (d > range) return false;
    const toX = player.pos.x - this.pos.x, toZ = player.pos.z - this.pos.z;
    const ang = Math.atan2(-toX, -toZ);
    let diff = Math.abs(((ang - this.facing + Math.PI * 3) % (Math.PI * 2)) - Math.PI);
    if (diff > FOV / 2 && d > 3.2) return false;
    for (const w of this.world.colliders) {
      if (!w.wall && !w.doorBlock) continue;
      if (segBox(this.pos.x, this.pos.z, player.pos.x, player.pos.z, w)) return false;
    }
    return true;
  }

  hearNoise(x, z, loudness) {
    if (this.state === 'dormant' || this.state === 'chase') return;
    const d = dist(this.pos.x, this.pos.z, x, z);
    if (d > loudness) return;
    this.lastKnown = { x, z };
    if (this.state !== 'investigate') this.setState('investigate');
  }

  setState(s) {
    if (this.state === s) return;
    this.state = s;
    this.stateT = 0;
    if (s === 'chase' && !this.spottedOnce) { this.spottedOnce = true; if (this.onSpot) this.onSpot(); }
    if (s === 'patrol' || s === 'investigate' || s === 'search') {
      const t = this.targetPos();
      if (t) this.path = this.findPath(this.pos.x, this.pos.z, t.x, t.z);
      this.pathI = 0;
    }
  }

  targetPos() {
    if (this.state === 'investigate' || this.state === 'search') {
      if (this.lastKnown) {
        const j = this.state === 'search' ? 2.4 : 0.4;
        return { x: this.lastKnown.x + rnd(-j, j), z: this.lastKnown.z + rnd(-j, j) };
      }
    }
    const n = this.nodes[(Math.random() * this.nodes.length) | 0];
    return { x: n.x, z: n.z };
  }

  // ------------------------------------------------------------------ update
  update(dt, player, callbacks) {
    if (this.state === 'dormant') return;
    this.stateT += dt;
    const d = dist(this.pos.x, this.pos.z, player.pos.x, player.pos.z);
    const sees = this.canSee(player);
    this.los = sees;

    if (sees && !player.dead) {
      if (this.state !== 'chase') {
        this.setState('chase');
        if (this.audio) this.audio.stinger({ x: this.pos.x, y: 1.6, z: this.pos.z }, true);
      }
      this.lastKnown = { x: player.pos.x, z: player.pos.z };
      this.lostT = 0;
    } else if (this.state === 'chase') {
      this.lostT = (this.lostT || 0) + dt;
      if (this.lostT > 3.4) { this.setState('search'); this.searchT = 0; }
    }

    let speed = 0.9;
    if (this.state === 'chase') speed = 2.92;
    else if (this.state === 'investigate') speed = 1.62;
    else if (this.state === 'search') speed = 1.35;

    // pick / refresh a destination
    if (this.state === 'chase') {
      const tgt = this.lastKnown || { x: player.pos.x, z: player.pos.z };
      if (sees) { this.path = [{ x: player.pos.x, z: player.pos.z }]; this.pathI = 0; }
      else if (!this.path.length) { this.path = this.findPath(this.pos.x, this.pos.z, tgt.x, tgt.z); this.pathI = 0; }
    } else if (!this.path.length || this.pathI >= this.path.length) {
      if (this.state === 'search' && this.stateT > 9) { this.setState('patrol'); }
      else if (this.stateT > (this.state === 'patrol' ? 2.5 : 1.2)) {
        const t = this.targetPos();
        if (t) { this.path = this.findPath(this.pos.x, this.pos.z, t.x, t.z); this.pathI = 0; }
        this.stateT = 0;
        if (this.state === 'investigate') this.setState('search');
      }
    }

    // follow the path
    let moving = false;
    const wp = this.path[this.pathI];
    if (wp) {
      const dx = wp.x - this.pos.x, dz = wp.z - this.pos.z;
      const wd = Math.hypot(dx, dz);
      if (wd < 0.55) { this.pathI++; }
      else {
        const want = Math.atan2(-dx, -dz);
        this.facing = angleLerp(this.facing, want, Math.min(1, dt * (this.state === 'chase' ? 6 : 3.4)));
        const step = speed * dt;
        const nx = this.pos.x - Math.sin(this.facing) * step;
        const nz = this.pos.z - Math.cos(this.facing) * step;
        const [cx, cz] = this.collide(nx, nz);
        this.pos.x = cx; this.pos.z = cz;
        moving = true;
        this.walkPhase += step * 3.1;
      }
    }

    // open doors in the way
    if (moving && this.doorCb) {
      for (const dr of this.world.doors) {
        if (dr.state !== 'closed' || dr.locked) continue;
        const dd = dist(this.pos.x, this.pos.z, dr.data.x, dr.data.z);
        if (dd < 1.7) this.doorCb(dr);
      }
    }

    // stuck detection
    const moved = dist(this.pos.x, this.pos.z, this.lastPos.x, this.lastPos.z);
    this.lastPos.copy(this.pos);
    if (moving && moved < 0.004) {
      this.stuck += dt;
      if (this.stuck > 0.7) { this.stuck = 0; this.path = []; this.pathI = 0; this.setState('patrol'); }
    } else this.stuck = 0;

    // footfalls
    if (moving) {
      this.stepAcc = (this.stepAcc || 0) + speed * dt;
      if (this.stepAcc > 1.05) {
        this.stepAcc = 0;
        if (this.audio) this.audio.step3D({ x: this.pos.x, y: 0.1, z: this.pos.z }, this.state === 'chase');
      }
    }

    // animate
    const swing = Math.sin(this.walkPhase) * (moving ? (this.state === 'chase' ? 0.9 : 0.55) : 0.06);
    this.legL.rotation.x = swing;
    this.legR.rotation.x = -swing;
    this.armL.rotation.x = -swing * 0.7;
    this.armR.rotation.x = swing * 0.7;
    this.body.position.y = Math.abs(Math.sin(this.walkPhase)) * 0.03;
    this.group.position.set(this.pos.x, 0, this.pos.z);
    this.group.rotation.y = this.facing;

    // catch
    if (d < CATCH && !player.dead && !player.hidden) {
      if (callbacks && callbacks.onCatch) callbacks.onCatch();
    }
  }

  collide(nx, nz) {
    let x = nx, z = nz;
    const R = 0.32;
    for (const c of this.world.colliders) {
      if (c.enabled === false) continue;
      if (!c.wall && !c.doorBlock && !c.solid) continue;
      const cx = clamp(x, c.x0, c.x1), cz = clamp(z, c.z0, c.z1);
      const dx = x - cx, dz = z - cz;
      const d2 = dx * dx + dz * dz;
      if (d2 < R * R) {
        const d = Math.sqrt(d2) || 0.0001;
        x = cx + (dx / d) * R; z = cz + (dz / d) * R;
      }
    }
    return [x, z];
  }

  spawnAt(x, z, state = 'patrol') {
    this.pos.set(x, 0, z);
    this.lastPos.copy(this.pos);
    this.group.position.set(x, 0, z);
    this.group.visible = true;
    this.path = []; this.pathI = 0;
    this.state = state; this.stateT = 0;
    this.setState(state);
  }

  distanceTo(p) { return dist(this.pos.x, this.pos.z, p.x, p.z); }
}
