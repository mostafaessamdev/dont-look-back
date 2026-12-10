import * as THREE from 'three';
import { clamp, angleLerp } from './util.js?v=2026-12-10k';

const EYE_STAND = 1.66, EYE_CROUCH = 1.02, RADIUS = 0.31;

export class Player {
  constructor(camera, world) {
    this.camera = camera;
    this.world = world;
    this.pos = new THREE.Vector3(0, 0, 0);
    this.vel = new THREE.Vector2(0, 0);
    this.yaw = 0; this.pitch = 0;
    this.height = EYE_STAND; this.crouch = 0;
    this.stamina = 1; this.sprinting = false;
    this.bob = 0; this.bobAmt = 0;
    this.walkSpeed = 2.35; this.runSpeed = 4.35; this.crouchSpeed = 1.25;
    this.keys = {};
    this.stepPhase = 0;
    this.battery = 1; this.torchOn = true;
    this.hidden = null; this.hideT = 0;
    this.dead = false;
    this.surface = 'tile';
    this.lastStepSide = 0;
    this.ray = new THREE.Raycaster();
    this.ray.far = 2.9;
    this.target = null;

    // flashlight
    const spot = new THREE.SpotLight(0xffeed6, 0, 40, 0.55, 0.90, 0.80);
    spot.position.set(0.16, -0.08, 0);
    spot.target.position.set(0.06, -0.06, -1);
    camera.add(spot); camera.add(spot.target);
    this.torch = spot;
    // wide, dim spill so the beam edge is not a hard circle
    const spill = new THREE.SpotLight(0xffe2bc, 0, 22, 1.18, 1.0, 0.85);
    spill.position.set(0.16, -0.08, 0);
    spill.target.position.set(0.06, -0.06, -1);
    camera.add(spill); camera.add(spill.target);
    this.spill = spill;
    // tiny fill so the world is not pitch black right at your feet
    const fill = new THREE.PointLight(0x9fb4d8, 0.35, 5.5, 2);
    camera.add(fill);
    this.fill = fill;
  }

  reset(start) {
    this.pos.set(start.x, 0, start.z);
    this.yaw = start.yaw || 0; this.pitch = 0;
    this.vel.set(0, 0); this.stamina = 1; this.battery = 1; this.torchOn = true;
    this.dead = false; this.hidden = null; this.crouch = 0; this.height = EYE_STAND;
  }

  get eyeY() { return this.height; }

  // ---------------------------------------------------------------- collision
  collide(nx, nz) {
    const cols = this.world.colliders;
    let x = nx, z = nz;
    for (let pass = 0; pass < 2; pass++) {
      for (const c of cols) {
        if (c.enabled === false) continue;
        const cx = clamp(x, c.x0, c.x1), cz = clamp(z, c.z0, c.z1);
        const dx = x - cx, dz = z - cz;
        const d2 = dx * dx + dz * dz;
        if (d2 < RADIUS * RADIUS) {
          const d = Math.sqrt(d2) || 0.0001;
          if (d2 > 1e-8) { x = cx + (dx / d) * RADIUS; z = cz + (dz / d) * RADIUS; }
          else {
            // centre inside the box: push out along the shortest axis
            const dl = x - c.x0, dr = c.x1 - x, db = z - c.z0, dt = c.z1 - z;
            const m = Math.min(dl, dr, db, dt);
            if (m === dl) x = c.x0 - RADIUS; else if (m === dr) x = c.x1 + RADIUS;
            else if (m === db) z = c.z0 - RADIUS; else z = c.z1 + RADIUS;
          }
        }
      }
    }
    return [x, z];
  }

  // ---------------------------------------------------------------- update
  update(dt, input, audio, ui) {
    if (this.dead) return;
    if (this.hidden) { this.updateHidden(dt, input); return; }

    const fwd = (input.forward ? 1 : 0) - (input.back ? 1 : 0);
    const strafe = (input.right ? 1 : 0) - (input.left ? 1 : 0);
    const wantCrouch = input.crouch;
    const moving = fwd !== 0 || strafe !== 0;

    this.crouch = clamp(this.crouch + (wantCrouch ? dt * 6 : -dt * 6), 0, 1);
    this.height = EYE_STAND + (EYE_CROUCH - EYE_STAND) * this.crouch;

    const canRun = input.run && this.stamina > 0.04 && !wantCrouch && fwd > 0;
    this.sprinting = canRun && moving;
    if (this.sprinting) this.stamina = clamp(this.stamina - dt * 0.19, 0, 1);
    else this.stamina = clamp(this.stamina + dt * (wantCrouch ? 0.28 : 0.14), 0, 1);

    let speed = this.walkSpeed;
    if (this.sprinting) speed = this.runSpeed;
    if (wantCrouch) speed = this.crouchSpeed;
    if (this.battery <= 0) speed *= 0.94;
    speed *= (this.speedScale === undefined ? 1 : this.speedScale);

    const sin = Math.sin(this.yaw), cos = Math.cos(this.yaw);
    let vx = 0, vz = 0;
    if (moving) {
      const len = Math.hypot(fwd, strafe) || 1;
      const f = fwd / len, s = strafe / len;
      vx = (-sin * f + cos * s) * speed;
      vz = (-cos * f - sin * s) * speed;
    }
    // accelerate/decelerate
    const accel = moving ? 13 : 11;
    this.vel.x += (vx - this.vel.x) * Math.min(1, accel * dt);
    this.vel.y += (vz - this.vel.y) * Math.min(1, accel * dt);

    const nx = this.pos.x + this.vel.x * dt;
    const nz = this.pos.z + this.vel.y * dt;
    const [cx, cz] = this.collide(nx, nz);
    const realDist = Math.hypot(cx - this.pos.x, cz - this.pos.z);
    this.pos.x = cx; this.pos.z = cz;

    // footsteps
    const sp = Math.hypot(this.vel.x, this.vel.y);
    if (sp > 0.4) {
      this.stepPhase += sp * dt * (this.sprinting ? 1.25 : 1.45);
      if (this.stepPhase > 1) {
        this.stepPhase = 0;
        this.lastStepSide = -this.lastStepSide;
        if (audio) audio.footstep(this.surface, this.sprinting, this.crouch > 0.5, this.lastStepSide);
      }
    }

    // head bob
    const bobTarget = sp > 0.4 ? Math.min(1, sp / this.runSpeed) : 0;
    this.bobAmt += (bobTarget - this.bobAmt) * Math.min(1, dt * 8);
    this.bob += dt * (this.sprinting ? 11.5 : 8.2) * (this.bobAmt > 0.02 ? 1 : 0);
    const bobY = Math.sin(this.bob) * 0.028 * this.bobAmt;
    const bobX = Math.cos(this.bob * 0.5) * 0.022 * this.bobAmt;

    this.camera.position.set(this.pos.x + bobX * Math.cos(this.yaw), this.height + bobY, this.pos.z - bobX * Math.sin(this.yaw));
    this.camera.rotation.set(this.pitch, this.yaw, 0, 'YXZ');
    // slight roll from strafing
    this.camera.rotation.z = -strafe * 0.012 - Math.sin(this.bob * 0.5) * 0.004 * this.bobAmt;

    // flashlight battery
    if (this.torchOn && this.battery > 0) {
      this.battery = clamp(this.battery - dt * 0.0036, 0, 1);
      if (this.battery === 0) { this.torchOn = false; if (audio) audio.click(); }
    }
    const flick = this.battery < 0.18 ? (0.55 + 0.45 * Math.sin(performance.now() * 0.02)) : 1;
    const target = this.torchOn && this.battery > 0 ? 7 * flick : 0;
    this.torch.intensity += (target - this.torch.intensity) * Math.min(1, dt * 14);
    const spillTarget = target * 0.30;
    this.spill.intensity += (spillTarget - this.spill.intensity) * Math.min(1, dt * 14);
    this.fill.intensity = this.torchOn ? 0.35 : 0.12;

    this.updateTarget(input);
  }

  updateHidden(dt, input) {
    this.hideT += dt;
    const h = this.hidden;
    // slide the camera into the wardrobe
    const tx = h.x, tz = h.z;
    this.pos.x += (tx - this.pos.x) * Math.min(1, dt * 3.4);
    this.pos.z += (tz - this.pos.z) * Math.min(1, dt * 3.4);
    this.camera.position.set(this.pos.x, 1.28, this.pos.z);
    this.camera.rotation.set(this.pitch, this.yaw, 0, 'YXZ');
    this.torch.intensity *= 0.9;
    this.spill.intensity *= 0.9;
  }

  updateTarget(input) {
    const cam = this.camera;
    const dir = new THREE.Vector3(0, 0, -1).applyQuaternion(cam.quaternion);
    this.ray.set(cam.position.clone(), dir);
    this.ray.far = 3.3;
    const objs = this.world.interactables.map((i) => i.object);
    const hits = this.ray.intersectObjects(objs, true);
    let found = null;
    if (hits.length) {
      let o = hits[0].object;
      while (o && !this.world.interactables.some((i) => i.object === o)) o = o.parent;
      found = this.world.interactables.find((i) => i.object === o);
      const reach = found && found.kind === 'elevator' ? 3.1 : 2.6;
      if (found && hits[0].distance > reach) found = null;
    }
    // a ray has to land exactly on a small object, which on a phone is a coin
    // toss; for the lift and for small pickups, take whatever is nearest and
    // roughly in front of the player instead
    if (!found) found = this.nearestInView(dir);
    this.target = found || null;
  }

  nearestInView(dir) {
    const cam = this.camera.position;
    const fl = Math.hypot(dir.x, dir.z) || 1;
    const fx = dir.x / fl, fz = dir.z / fl;
    const wp = new THREE.Vector3();
    let best = null, bestScore = -1;
    for (const i of this.world.interactables) {
      if (!i.object || i.object.visible === false) continue;
      // doors, wardrobes and panels are big and easy to aim at; only the lift
      // and the small things on tables get the forgiving path
      const kind = i.kind;
      if (kind !== 'elevator' && kind !== 'item' && kind !== 'document') continue;
      const reach = kind === 'elevator' ? 3.1 : 2.0;
      i.object.getWorldPosition(wp);
      const dx = wp.x - cam.x, dz = wp.z - cam.z;
      const hd = Math.hypot(dx, dz);
      if (hd > reach) continue;
      const dy = wp.y - cam.y;
      if (dy > 2.4 || dy < -2.1) continue;
      const dot = (dx * fx + dz * fz) / (hd || 1);
      if (dot < (kind === 'elevator' ? 0.55 : 0.8)) continue;
      const score = dot - hd * 0.06;
      if (score > bestScore) { bestScore = score; best = i; }
    }
    return best;
  }

  toggleTorch(audio) {
    if (this.battery <= 0) { if (audio) audio.deny(); return; }
    this.torchOn = !this.torchOn;
    if (audio) audio.click();
  }

  addBattery() { this.battery = 1; }
}
