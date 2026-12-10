import * as THREE from 'three';
import { clamp, dist, segBox, angleLerp, rnd } from './util.js?v=2026-12-10k';
import { buildCreature } from './creature.js?v=2026-12-10k';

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
    this.rig = buildCreature();
    this.body = this.rig.body;
    this.group.add(this.rig.root);
    this.group.scale.set(1, 1.02, 1);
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
    // the boiler house type is blind: torchlight means nothing to it
    if (this.level && this.level.enemyMode === 'blind') return false;
    // the roof type is drawn to light instead: a lit torch is what it follows
    if (this.level && this.level.enemyMode === 'moth') {
      return !!player.torchOn && dist(this.pos.x, this.pos.z, player.pos.x, player.pos.z) < 24;
    }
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
    if (this.level && this.level.enemyMode === 'blind') loudness *= 1.8;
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


  lookLocalTo(target) {
    this.group.position.set(this.pos.x, 0, this.pos.z);
    this.group.rotation.y = this.facing;
    this.group.updateMatrixWorld();
    if (!target) return null;
    this._tmpV = this._tmpV || new THREE.Vector3();
    this._tmpV.set(target.x, target.y, target.z);
    this.group.worldToLocal(this._tmpV);
    // the rig root is turned 180 degrees inside the group, so flip x/z back
    return { x: -this._tmpV.x, y: this._tmpV.y - 1.68, z: -this._tmpV.z };
  }

  // debug/capture only: hold the pose and stop the AI (no movement, no catch)
  freeze(dt, player) {
    const t = { x: player.pos.x, y: 1.5, z: player.pos.z };
    this.rig.update(dt, { speed: 0, moving: false, chase: this.state === 'chase', lookLocal: this.lookLocalTo(t) });
  }

  // ------------------------------------------------------------------ update
  update(dt, player, callbacks) {
    if (this.state === 'dormant') return;
    if (this.debugFreeze) { this.freeze(dt, player); return; }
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
    const lookTarget = sees && !player.dead
      ? { x: player.pos.x, y: player.head ? player.head.y : 1.55, z: player.pos.z }
      : (this.lastKnown ? { x: this.lastKnown.x, y: 1.2, z: this.lastKnown.z } : null);
    const lookLocal = this.lookLocalTo(lookTarget);
    this.rig.update(dt, {
      speed,
      moving,
      chase: this.state === 'chase',
      lookLocal,
    });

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
