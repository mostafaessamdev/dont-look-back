import * as THREE from 'three';
import { dist } from './util.js';

export class ScriptedEvents {
  constructor(scene, audio, level, world) {
    this.scene = scene; this.audio = audio; this.level = level; this.world = world;
    this.figure = null;
    this.figureT = 0;
    this.figureSeen = 0;
    this.room404State = 'before';
    this.made404 = false;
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

  update(dt, player, camera) {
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
}
