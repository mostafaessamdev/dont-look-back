import * as THREE from 'three';
import { dist } from './util.js?v=2026-12-10k';

export class ScriptedEvents {
  constructor(scene, audio, level, world) {
    this.scene = scene; this.audio = audio; this.level = level; this.world = world;
    this.figure = null;
    this.figureT = 0;
    this.figureSeen = 0;
    this.room404State = 'before';
    this.made404 = false;
    this.beacons = [];
    this.steam = [];
    this.roller = null;
    if (level && level.id === 'level5') this.buildSkyline();
  }

  makeFigure() {
    const g = new THREE.Group();
    const m = new THREE.MeshStandardMaterial({ color: 0x040507, roughness: 1, metalness: 0 });
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.42, 1.7, 0.24), m);
    body.position.y = 1.55; g.add(body);
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.26, 0.2), m);
    head.position.y = 2.52; g.add(head);
    for (const s of [-1, 1]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.12, 1.1, 0.12), m);
      leg.position.set(s * 0.1, 0.55, 0); g.add(leg);
      const arm = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.0, 0.08), m);
      arm.position.set(s * 0.26, 1.6, 0); g.add(arm);
    }
    return g;
  }

  hallwayFigure(player, camera, enemy, onVanished) {
    if (this.figure) return;
    // place it at the far end of the corridor, beyond the player
    const px = player.pos.x;
    const dir = px > 0 ? -1 : 1;
    const fx = dir > 0 ? Math.max(px + 9, 22) : Math.min(px - 9, -22);
    const g = this.makeFigure();
    g.position.set(fx, 0, 0);
    g.lookAt(player.pos.x, 0, player.pos.z);
    g.rotation.y += Math.PI; // faces the player
    this.scene.add(g);
    this.figure = g;
    this.figureT = 0;
    this.figureSeen = 0;
    this.figurePos = { x: fx, y: 1.8, z: 0 };
    this.onVanished = onVanished;
    if (this.audio) this.audio.whisper({ x: fx, y: 1.8, z: 0 });
    this.enemy = enemy;
  }

  // named scripted beats, called from the level data (devices, triggers)
  fire(name, ctx = {}) {
    const g = this.game;
    const ui = ctx.ui || (g && g.ui);
    const player = ctx.player || (g && g.player);
    const enemy = (g && g.enemy) || ctx.enemy;
    const p = ctx.point || (player ? { x: player.pos.x, z: player.pos.z } : { x: 0, z: 0 });
    const hint = (t, ms) => { if (ui) ui.hint(t, ms || 4200); };
    const toast = (t, ms) => { if (ui) ui.toast(t, ms || 2400); };
    const at = { x: p.x, y: 1.6, z: p.z };

    if (name === 'hallwayFigure') {
      if (player) this.hallwayFigure(player, g && g.camera, enemy, null);
      return;
    }
    if (name === 'room404Return') { this.room404Changed(); return; }
    if (name === 'firstWhisper') {
      if (this.audio) this.audio.whisper(at);
      hint('Someone said your name. From the corridor.', 4200);
      return;
    }
    if (name === 'hospitalFigure') {
      // a figure at the far end of the ward, gone the moment you look straight at it
      if (this.figure) return;
      const fg = this.makeFigure();
      const fx = (player ? player.pos.x : 0) + 7.5;
      const fz = (player ? player.pos.z : 0) + 1.5;
      fg.position.set(fx, 0, fz);
      fg.lookAt(player ? player.pos.x : 0, 0, player ? player.pos.z : 0);
      fg.rotation.y += Math.PI;
      this.scene.add(fg);
      this.figure = fg; this.figureT = 0; this.figureSeen = 0;
      this.figurePos = { x: fx, y: 1.8, z: fz };
      this.onVanished = null;
      this.enemy = enemy;
      if (this.audio) this.audio.whisper(this.figurePos);
      hint('There is someone standing at the end of the ward.', 4200);
      return;
    }
    if (name === 'gurneyRoll') {
      // a gurney rolls across the corridor on its own
      const grp = new THREE.Group();
      const steel = new THREE.MeshLambertMaterial({ color: 0x8a8f96 });
      const sheet = new THREE.MeshLambertMaterial({ color: 0xb9b3a6 });
      const bed = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.1, 1.9), steel);
      bed.position.y = 0.78; grp.add(bed);
      const body = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.26, 1.6), sheet);
      body.position.y = 0.96; grp.add(body);
      for (const sx of [-0.3, 0.3]) for (const sz of [-0.75, 0.75]) {
        const w = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.05, 8), steel);
        w.rotation.z = Math.PI / 2; w.position.set(sx, 0.09, sz); grp.add(w);
      }
      const dir = player && player.pos.x > 0 ? -1 : 1;
      grp.position.set(p.x - dir * 5, 0, p.z);
      grp.rotation.y = dir > 0 ? Math.PI / 2 : -Math.PI / 2;
      this.scene.add(grp);
      this.roller = { g: grp, t: 0, dur: 3.6, from: { x: p.x - dir * 5, z: p.z }, to: { x: p.x + dir * 9, z: p.z } };
      if (this.audio) this.audio.creak({ x: p.x, y: 0.9, z: p.z }, false);
      if (enemy && enemy.state !== 'dormant') enemy.hearNoise(p.x + dir * 6, p.z, 40);
      return;
    }
    if (name === 'morgueCold') {
      if (this.audio) this.audio.pipe(at);
      if (this.scene && this.scene.fog) this.scene.fog.density *= 1.25;
      hint('The cold comes off the drawers. Something inside shifts its weight.', 4600);
      return;
    }
    if (name === 'generatorStart' || name === 'boilerStart') {
      if (this.audio && this.audio.setPower) this.audio.setPower(true);
      for (const l of (this.world && this.world.lights) || []) if (l.data && l.data.power) l.on = true;
      if (g) {
        g.boilerOn = true;
        if (g.enemy && g.enemy.state === 'dormant') g.activateEnemy(true);
      }
      if (name === 'boilerStart') toast('The boiler takes the fuel and roars up.');
      return;
    }
    if (name === 'pumpStart') {
      if (this.audio) this.audio.pipe(at);
      if (g && g.setWaterDrained) g.setWaterDrained(true);
      hint('The pump catches. The water starts to drop.', 4200);
      return;
    }
    if (name === 'firstWade') {
      if (this.audio) this.audio.footstep('water', false, false, 0);
      hint('Ankle deep. Every step you take, it hears.', 4000);
      return;
    }
    if (name === 'deepWater') {
      if (this.audio) this.audio.duck(0.5, 0.4);
      if (player && player.speedScale !== undefined) player.speedScale = 0.4;
      hint('Waist deep. You are not moving fast in this.', 4000);
      return;
    }
    if (name === 'submergedBody') {
      if (this.audio) this.audio.stinger(at, false);
      hint('Something turns over under the surface, a metre from your legs.', 4600);
      if (enemy && enemy.state !== 'dormant') enemy.hearNoise(p.x, p.z, 30);
      return;
    }
    if (name === 'steamVent') {
      const mesh = new THREE.Mesh(new THREE.SphereGeometry(1.5, 8, 8),
        new THREE.MeshBasicMaterial({ color: 0xdfe4ea, transparent: true, opacity: 0.22, depthWrite: false }));
      mesh.position.set(p.x, 1.5, p.z);
      this.scene.add(mesh);
      this.steam.push({ mesh, t: 0, dur: 4.2 });
      if (this.audio) this.audio.pipe(at);
      if (enemy && enemy.state !== 'dormant') enemy.hearNoise(p.x, p.z, 30);
      return;
    }
    if (name === 'coalSteps') {
      if (this.audio) this.audio.footstep('gravel', false, false, 0);
      if (enemy && enemy.state !== 'dormant') enemy.hearNoise(p.x, p.z, 34);
      return;
    }
    if (name === 'listenerFirst') {
      hint('It stopped. It is listening.', 3800);
      if (g && g.enemy && g.enemy.state === 'dormant') g.activateEnemy(true);
      return;
    }
    if (name === 'winchCut') {
      if (this.audio && this.audio.setPower) this.audio.setPower(false);
      if (this.audio) this.audio.power();
      return;
    }
    if (name === 'roofArrival') {
      hint('Open sky. Nothing to put your back against. Kill the torch.', 4200);
      if (g && g.enemy && g.enemy.state === 'dormant') g.activateEnemy(true);
      return;
    }
    if (name === 'roofLevelStart') {
      hint('The lift opens on the plant level. It follows light now.', 4200);
      return;
    }
  }

  buildSkyline() {
    const g = new THREE.Group();
    let seed = 20261;
    const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
    const winCols = [0x6a5230, 0x46587a, 0x554739, 0x33485c];
    let bcount = 0;
    for (let ring = 0; ring < 3; ring++) {
      // three depth rings: near towers, mid blocks, far haze
      const near = ring === 0;
      const n = near ? 12 : ring === 1 ? 16 : 18;
      for (let i = 0; i < n; i++) {
        const tall = near && rnd() < 0.35;
        const w = tall ? 7 + rnd() * 8 : 6 + rnd() * 16;
        const h = tall ? 38 + rnd() * 44 : 7 + rnd() * 26;
        const d = 6 + rnd() * 14;
        const dist = 46 + ring * 34 + rnd() * (ring === 2 ? 60 : 26);
        const spread = 30 + ring * 40;
        // unlit boxes so the skyline reads as a silhouette instead of
        // vanishing into the moonlight; fog still fades the far rings
        const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d),
          new THREE.MeshBasicMaterial({ color: ring === 2 ? 0x121a26 : ring === 1 ? 0x18202e : 0x222c3e }));
        b.position.set(dist, h / 2 - 9 - rnd() * 10, (rnd() - 0.5) * 2 * spread);
        b.rotation.y = (rnd() - 0.5) * 0.5;
        g.add(b);
        bcount++;
        // windows on the face that looks back at the roof, in loose rows
        if (rnd() < (ring === 2 ? 0.35 : 0.75)) {
          const cols = Math.max(1, Math.round(w / 2.6));
          const rows = Math.max(1, Math.round(h / 3.4));
          const lit = [];
          for (let cx = 0; cx < cols; cx++) {
            for (let ry = 0; ry < rows; ry++) {
              if (rnd() > 0.13) continue;
              lit.push([cx, ry]);
              if (lit.length > 14) break;
            }
          }
          for (const [cx, ry] of lit) {
            const q = new THREE.Mesh(new THREE.PlaneGeometry(0.55 + rnd() * 0.5, 0.7 + rnd() * 0.5),
              new THREE.MeshBasicMaterial({ color: winCols[Math.floor(rnd() * winCols.length)] }));
            q.position.set(b.position.x - (w / 2 + 0.12),
              -9 + (ry + 0.5) * (h / rows),
              b.position.z + (cx - (cols - 1) / 2) * (w / cols));
            q.rotation.y = -Math.PI / 2;
            g.add(q);
          }
        }
        if (tall && rnd() < 0.7) {
          const bm = new THREE.Mesh(new THREE.SphereGeometry(0.7, 6, 6), new THREE.MeshBasicMaterial({ color: 0xff2a18 }));
          bm.position.set(b.position.x, b.position.y + h / 2 + 0.8, b.position.z);
          g.add(bm);
          this.beacons.push({ mesh: bm, t: rnd() * 2 });
        }
      }
    }
    this.scene.add(g);
    this.skyline = g;
    // the roof deck itself: wet patches and gravel drifts so the floor plane
    // does not read as one repeating sheet
    const deck = new THREE.Group();
    const puddle = new THREE.MeshStandardMaterial({ color: 0x0a1420, roughness: 0.06, metalness: 0.6, transparent: true, opacity: 0.6, depthWrite: false });
    const gravel = new THREE.MeshLambertMaterial({ color: 0x3c444f, transparent: true, opacity: 0.5, depthWrite: false });
    for (let i = 0; i < 26; i++) {
      const rad = 0.7 + rnd() * 2.0;
      const m = new THREE.Mesh(new THREE.CircleGeometry(rad, 9), rnd() < 0.6 ? puddle : gravel);
      m.rotation.x = -Math.PI / 2;
      m.rotation.z = rnd() * Math.PI;
      m.scale.set(1, 0.6 + rnd() * 0.8, 1);
      m.position.set(25 + rnd() * 20, 0.012 + rnd() * 0.008, -14 + rnd() * 28);
      deck.add(m);
    }
    // a couple of long drains and cable runs across the deck
    for (const z of [-6.5, 5.5]) {
      const run = new THREE.Mesh(new THREE.BoxGeometry(20, 0.06, 0.34), new THREE.MeshLambertMaterial({ color: 0x1a1e25 }));
      run.position.set(35, 0.03, z);
      deck.add(run);
    }
    for (const z of [-11.5, 10.5]) {
      const cable = new THREE.Mesh(new THREE.BoxGeometry(21, 0.05, 0.12), new THREE.MeshLambertMaterial({ color: 0x101318 }));
      cable.position.set(35.5, 0.04, z);
      deck.add(cable);
    }
    this.scene.add(deck);
    this.deck = deck;
  }

  room404Changed() {
    if (this.made404) return;
    this.made404 = true;
    // the chair is now in the middle of the room, facing the door
    for (const p of this.world.props) {
      if (p.data.type === 'chair' && p.data.x > 15 && p.data.z < -1.7) {
        p.built.group.position.set(20.3, 0, -5.2);
        p.built.group.rotation.y = Math.PI;
        for (const c of p.built.colliders) { c.x0 += 20.3 - p.data.x; c.x1 += 20.3 - p.data.x; c.z0 += -5.2 - p.data.z; c.z1 += -5.2 - p.data.z; }
      }
    }
    // words on the wall
    const c = document.createElement('canvas'); c.width = 512; c.height = 256;
    const ctx = c.getContext('2d');
    ctx.fillStyle = 'rgba(0,0,0,0)'; ctx.fillRect(0, 0, 512, 256);
    ctx.fillStyle = 'rgba(58,10,8,0.92)';
    ctx.font = 'bold 54px Georgia'; ctx.textAlign = 'center';
    ctx.fillText("DON'T", 256, 100);
    ctx.fillText('LOOK BACK', 256, 170);
    const t = new THREE.CanvasTexture(c);
    const plane = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 1.2),
      new THREE.MeshStandardMaterial({ map: t, transparent: true, roughness: 0.9 }));
    plane.position.set(20.3, 1.75, -9.6);
    this.scene.add(plane);
  }

  update(dt, player, camera) {
    if (this.beacons && this.beacons.length) {
      for (const b of this.beacons) {
        b.t += dt;
        const on = (b.t % 3.4) < 0.55;
        b.mesh.visible = on;
        if (on) b.mesh.material.opacity = 1;
      }
    }
    if (this.steam && this.steam.length) {
      for (let i = this.steam.length - 1; i >= 0; i--) {
        const s = this.steam[i];
        s.t += dt;
        s.mesh.position.y = 1.5 + s.t * 0.25;
        s.mesh.scale.setScalar(1 + s.t * 0.28);
        s.mesh.material.opacity = Math.max(0, 0.22 * (1 - s.t / s.dur));
        if (s.t >= s.dur) { this.scene.remove(s.mesh); s.mesh.geometry.dispose(); s.mesh.material.dispose(); this.steam.splice(i, 1); }
      }
    }
    if (this.roller) {
      const r = this.roller;
      r.t += dt;
      const k = Math.min(1, r.t / r.dur);
      const e = k * k * (3 - 2 * k);
      r.g.position.x = r.from.x + (r.to.x - r.from.x) * e;
      r.g.position.z = r.from.z + (r.to.z - r.from.z) * e;
      r.g.rotation.z = Math.sin(r.t * 9) * 0.012 * (1 - k);
      if (k >= 1) {
        this.scene.remove(r.g);
        r.g.traverse((o) => { if (o.geometry) o.geometry.dispose(); });
        this.roller = null;
      }
    }
    if (!this.figure) return;
    this.figureT += dt;
    // is the player looking at it?
    const dir = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion);
    const to = new THREE.Vector3(this.figure.position.x - camera.position.x, 0, this.figure.position.z - camera.position.z).normalize();
    const dot = dir.x * to.x + dir.z * to.z;
    const d = dist(player.pos.x, player.pos.z, this.figure.position.x, this.figure.position.z);
    if (dot > 0.82 && d < 26) this.figureSeen += dt;
    // it vanishes when stared at, approached, or after a while
    if (this.figureSeen > 1.15 || d < 6.5 || this.figureT > 9) {
      if (this.audio) this.audio.vanish(this.figurePos);
      this.scene.remove(this.figure);
      const pos = this.figure.position.clone();
      this.figure = null;
      if (this.enemy && this.enemy.state !== 'dormant') this.enemy.hearNoise(pos.x, pos.z, 60);
      if (this.onVanished) this.onVanished();
    }
  }


}
