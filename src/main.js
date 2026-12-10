import * as THREE from 'three';
import { levelById, nextLevelId } from './levels/index.js?v=2026-12-10k';
import { buildWorld } from './builder.js?v=2026-12-10k';
import { setAnisotropy } from './materials.js?v=2026-12-10k';
import { Player } from './player.js?v=2026-12-10k';
import { Stalker } from './enemy.js?v=2026-12-10k';
import { AudioDirector } from './audio.js?v=2026-12-10k';
import { PostFX, QUALITY } from './postfx.js?v=2026-12-10k';
import { UI } from './ui.js?v=2026-12-10k';
import { ScriptedEvents } from './events.js?v=2026-12-10k';
import { saveGame, loadGame, hasSave, clearSave, saveSettings as saveSettingsSafe } from './save.js?v=2026-12-10k';
import { clamp, dist } from './util.js?v=2026-12-10k';
import { TouchInput } from './touch.js?v=2026-12-10k';

function disposeTree(root) {
  root.traverse?.((o) => {
    if (o.geometry) o.geometry.dispose?.();
    if (o.material) {
      const mats = Array.isArray(o.material) ? o.material : [o.material];
      for (const m of mats) { if (m.map) m.map.dispose?.(); m.dispose?.(); }
    }
  });
}

class Game {
  constructor() {
    this.ui = new UI();
    this.levelId = 'level1';
    this.level = levelById(this.levelId);
    this.state = {
      mode: 'menu',
      objective: 'start',
      inventory: [],
      powerOn: false,
      taken: [],
      flags: {},
      time: 0,
      deaths: 0,
    };
    this.clock = new THREE.Clock();
    this.qualityName = this.ui.settings.quality;
    this.initRenderer();
    this.initScene();
    this.initInput();
    this.bindUI();
    this.ui.setLoad(0.4, 'raising walls');
    requestAnimationFrame(() => this.build());
  }

  // ------------------------------------------------------------------ setup
  initRenderer() {
    const canvas = document.createElement('canvas');
    document.getElementById('app').prepend(canvas);
    this.canvas = canvas;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance', stencil: false });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.06;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    // full anisotropic filtering: without it the tile grout and grime streaks
    // alias into bands and moire at grazing angles
    const maxAniso = this.renderer.capabilities.getMaxAnisotropy ? this.renderer.capabilities.getMaxAnisotropy() : 4;
    setAnisotropy(Math.min(16, Math.max(4, maxAniso)));
    this.applySettings();
  }

  initScene() {
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x04060a);
    this.camera = new THREE.PerspectiveCamera(this.ui.settings.fov, window.innerWidth / window.innerHeight, 0.06, 90);
    this.camera.rotation.order = 'YXZ';
    this.scene.add(this.camera);
    this.scene.fog = new THREE.FogExp2(0x05070b, 0.062);
    this.audio = new AudioDirector();
  }

  applySettings(s) {
    const st = s || this.ui.settings;
    const q = QUALITY[st.quality] || QUALITY.medium;
    this.q = q;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    // renderScaleCap is the last-resort performance fallback: it can pull the
    // render scale down below the tier's own value, never above it
    const cap = this.renderScaleCap || 99;
    this.renderer.setPixelRatio(Math.min(q.pr, dpr, cap));
    this.renderer.setSize(window.innerWidth, window.innerHeight, false);
    const shadowsOn = st.shadows && q.shadow > 0;
    this.renderer.shadowMap.enabled = shadowsOn;
    if (this.player) {
      const t = this.player.torch;
      t.castShadow = shadowsOn;
      if (t.shadow.mapSize.x !== q.shadowSize) {
        t.shadow.mapSize.set(q.shadowSize, q.shadowSize);
        if (t.shadow.map) { t.shadow.map.dispose(); t.shadow.map = null; }
      }
      t.shadow.bias = -0.0009;
      // normalBias keeps the moving torch shadow from crawling over walls at
      // grazing angles, which reads as the surface boiling while you walk
      t.shadow.normalBias = 0.035;
      t.shadow.camera.near = 0.4;
      t.shadow.camera.far = 24;
      t.shadow.focus = 1;
    }
    if (this.post) {
      this.post.setQuality(q);
      this.post.enabled = st.post;
      this.post.setSize(window.innerWidth, window.innerHeight, this.renderer.getPixelRatio());
    }
    if (this.scene && this.scene.fog) {
      this.scene.fog.density = st.fog ? q.fog * ((this.level && this.level.fogScale) || 1) : 0.0001;
      // an open-air level fogs to sky, not to black
      this.scene.fog.color.setHex((this.level && this.level.fogColor) || 0x05070b);
      if (this.scene.background && this.scene.background.isColor) this.scene.background.setHex((this.level && this.level.fogColor) || 0x05070b);
    }
    if (this.dust) this.dust.visible = q.dust > 0 && st.post;
    if (this.camera && this.camera.fov !== st.fov) { this.camera.fov = st.fov; this.camera.updateProjectionMatrix(); }
    if (this.audio) this.audio.setVolumes(st.master, st.amb, st.sfx);
    const scale = Math.min(q.pr, dpr, cap);
    const el = document.getElementById('valScale');
    if (el) el.textContent = scale.toFixed(2) + 'x';
    this.qualityName = st.quality;
  }

  // rebuild everything that belongs to a level, keeping the renderer, the
  // camera and the audio graph alive
  loadLevel(id, opts = {}) {
    this.levelId = id;
    this.level = levelById(id);
    for (let i = this.scene.children.length - 1; i >= 0; i--) {
      const o = this.scene.children[i];
      if (o === this.camera) continue;      // the camera and its torch stay
      this.scene.remove(o);
      disposeTree(o);
    }
    this.addBaseLights();
    this.buildLevelWorld();
    this.state.mode = opts.mode || 'playing';
    this.state.objective = 'start';
    this.state.powerOn = false;
    this.state.taken = [];
    this.state.flags = {};
    this.state.time = opts.time || 0;
    this.ui.setObjective(this.level.objectives.start);
    this.ui.hideScreens();
    this.ui.showHud(true);
    this.ui.fadeTo(0, 600);
    if (!this.touch || !this.touch.active) this.lockMouse();
    this.save(false);
  }

  addBaseLights() {
    // The game never goes fully dark. Every level keeps a floor of ambient
    // light - moonlight through the windows plus faint emergency strips in the
    // corridors - so you can always read walls and doorways and walk, even with
    // a dead torch. Detail and anything past ~10 m still needs the torch.
    if (this.baseLights) {
      for (const o of this.baseLights) {
        this.scene.remove(o);
        if (o.geometry) o.geometry.dispose();
        if (o.material && o.material.dispose) o.material.dispose();
      }
      this.baseLights.length = 0;
    }
    this.baseLights = [];
    const add = (o) => { this.baseLights.push(o); this.scene.add(o); return o; };

    const amb = (this.level && this.level.ambient) || {};
    const hemi = add(new THREE.HemisphereLight(
      amb.sky ?? 0x243450, amb.ground ?? 0x0a0c10, amb.hemi ?? 0.34));
    add(new THREE.AmbientLight(amb.color ?? 0x1b2436, amb.intensity ?? 0.34));

    // emergency strips: a low emissive bar on the corridor wall with a weak
    // point light at its foot. never switched off, never tied to the breaker.
    const strip = amb.strip || {};
    const sc = strip.color ?? 0x93a9c6;
    const si = strip.intensity ?? 5;
    const gap = strip.gap ?? 13;
    const mats = { basic: new THREE.MeshBasicMaterial({ color: sc }) };
    const geo = new THREE.BoxGeometry(1, 1, 1);
    let placed = 0;
    const corridors = [];
    for (const r of (this.level && this.level.rooms) || []) {
      if (r.corridor || r.id === 'corridor') corridors.push(r);
    }
    if (!corridors.length && this.level && this.level.corridor) corridors.push(this.level.corridor);
    for (const c of corridors) {
      const ax = (c.x1 - c.x0) >= (c.z1 - c.z0) ? 'x' : 'z';
      const a0 = ax === 'x' ? c.x0 : c.z0;
      const a1 = ax === 'x' ? c.x1 : c.z1;
      const w0 = ax === 'x' ? c.z0 : c.x0;
      const mid = ax === 'x' ? (c.z0 + c.z1) / 2 : (c.x0 + c.x1) / 2;
      const n = Math.max(2, Math.round((a1 - a0) / gap));
      const step = (a1 - a0) / n;
      for (let i = 0; i < n; i++) {
        if (placed >= 10) break;
        const t = a0 + step * (i + 0.5);
        const wall = i % 2 ? w0 + 0.05 : (ax === 'x' ? c.z1 : c.x1) - 0.05;
        const bar = add(new THREE.Mesh(geo, mats.basic));
        bar.scale.set(ax === 'x' ? 1.4 : 0.05, 0.055, ax === 'x' ? 0.05 : 1.4);
        if (ax === 'x') bar.position.set(t, 0.36, wall);
        else bar.position.set(wall, 0.36, t);
        const pl = add(new THREE.PointLight(sc, si, 13, 2));
        if (ax === 'x') pl.position.set(t, 0.55, mid);
        else pl.position.set(mid, 0.55, t);
        placed++;
      }
    }

    // open-air levels need a sky term: point lights die off long before they
    // reach the far side of a roof, so moonlight is a sky + one soft key
    if (this.level && this.level.skyLight) {
      add(new THREE.HemisphereLight(0x54689a, 0x0e1218, this.level.skyLight));
      const key = new THREE.DirectionalLight(0xa8bcdd, 0.62);
      key.position.set(-28, 44, 18);
      add(key);
      const fill = new THREE.DirectionalLight(0x6f86b8, 0.22);
      fill.position.set(34, 20, -26);
      add(fill);
    }
  }

  buildLevelWorld() {
    this.world = buildWorld(this.level, this.q);
    this.scene.add(this.world.root);
    this.player.world = this.world;
    this.player.reset(this.level.start);
    this.enemy = new Stalker(this.scene, this.world, this.level, this.audio);
    this.enemy.doorCb = (dr) => this.openDoor(dr, true, true);
    this.enemy.onSpot = () => { this.ui.toast('It has seen you', 1600); };
    this.events = new ScriptedEvents(this.scene, this.audio, this.level, this.world);
    this.events.game = this;
    this.buildWater();
    this.makeDust();
    // fog density is per level (the roof needs to read to its far parapet)
    this.applySettings();
  }

  // standing water: one translucent plane per rect, level animating between
  // "full" and "drained" once the pump is running
  buildWater() {
    this.water = null;
    const rects = this.level.water;
    if (!rects || !rects.length) return;
    const group = new THREE.Group();
    const parts = [];
    for (const r of rects) {
      const geo = new THREE.PlaneGeometry(r.x1 - r.x0, r.z1 - r.z0, 1, 1);
      const m = new THREE.MeshStandardMaterial({
        color: 0x0a2a30, roughness: 0.16, metalness: 0.35,
        transparent: true, opacity: 0.86,
      });
      const mesh = new THREE.Mesh(geo, m);
      mesh.rotation.x = -Math.PI / 2;
      mesh.position.set((r.x0 + r.x1) / 2, r.level, (r.z0 + r.z1) / 2);
      mesh.renderOrder = 2;
      mesh.raycast = () => {};   // water must not eat interaction rays
      mesh.userData.noRay = true;
      group.add(mesh);
      parts.push({ r, mesh, y: r.level, target: r.level });
    }
    this.scene.add(group);
    this.water = { group, parts, t: 0 };
  }

  setWaterDrained() {
    if (!this.water) return;
    for (const p of this.water.parts) p.target = p.r.drained;
  }

  // how deep the water is where the player is standing
  waterDepth(x, z) {
    if (!this.water) return 0;
    let d = 0;
    for (const p of this.water.parts) {
      const r = p.r;
      if (x > r.x0 && x < r.x1 && z > r.z0 && z < r.z1) d = Math.max(d, p.y);
    }
    return d;
  }

  updateWater(dt) {
    if (!this.water) return;
    const w = this.water;
    w.t += dt;
    for (const p of w.parts) {
      if (Math.abs(p.y - p.target) > 0.001) {
        p.y += (p.target - p.y) * Math.min(1, dt * 0.55);
        p.mesh.position.y = p.y;
      }
      p.mesh.material.opacity = 0.78 + Math.sin(w.t * 0.9 + p.mesh.position.x) * 0.05;
    }
    const d = this.waterDepth(this.player.pos.x, this.player.pos.z);
    this.player.speedScale = d > 1.1 ? 0.06 : (d > 0.15 ? 0.58 : 1);
    this.player.inWater = d > 0.15;
    if (d > 1.1) {
      this.wadeBlock = (this.wadeBlock || 0) + dt;
      if (this.wadeBlock > 1.2) { this.wadeBlock = 0; this.ui.hint('Too deep to wade. Find the pump.', 2600); }
    }
    if (d > 0.15) {
      this.wadeNoise = (this.wadeNoise || 0) + dt;
      const moving = Math.hypot(this.player.vel.x, this.player.vel.y) > 0.4;
      if (moving && this.wadeNoise > 0.62) {
        this.wadeNoise = 0;
        if (this.enemy) this.enemy.hearNoise(this.player.pos.x, this.player.pos.z, 1.6);
      }
    }
  }

  build() {
    this.world = buildWorld(this.level, this.q);
    this.scene.add(this.world.root);
    this.ui.setLoad(0.7, 'waking the building');

    this.player = new Player(this.camera, this.world);
    this.touch = new TouchInput(this);
    if (this.ui) {
      this.ui.onDocOpen = (on) => {
        if (this.touch) this.touch.hideForOverlay(on);
        // closing a page must hand the mouse back on desktop, or the player is
        // left with a live game and no look control
        if (!on && this.state && this.state.mode === 'playing' && (!this.touch || !this.touch.active)) this.lockMouse();
      };
      this.ui.bindDocClose();
    }
    if (this.touch.active) {
      // phones default to the low tier with auto-downgrade left on; the
      // settings screen can raise it back up
      this.ui.settings.quality = 'low';
      this.ui.settings.shadows = false;
      this.ui.settings.autoQuality = true;
    }
    this.player.reset(this.level.start);

    this.enemy = new Stalker(this.scene, this.world, this.level, this.audio);
    this.enemy.doorCb = (dr) => this.openDoor(dr, true, true);
    this.enemy.onSpot = () => { this.ui.toast('It has seen you', 1600); };

    this.events = new ScriptedEvents(this.scene, this.audio, this.level, this.world);
    this.events.game = this;
    this.makeDust();
    this.post = new PostFX(this.renderer, { bloom: this.q.bloom });
    this.applySettings();

    // a whisper of ambient light so surfaces read at all
    this.addBaseLights();

    this.ui.setLoad(1, 'ready');
    this.ui.bindSettings((st) => this.applySettings(st));
    this.applySettings();
    setTimeout(() => { this.ui.loadingDone(); this.ui.show('menu'); this.refreshContinue(); }, 420);
    this.clock.start();
    this.loop();
  }

  async startCapture() {
    try {
      const astream = this.audio.enableCapture();
      const cstream = this.canvas.captureStream(30);
      const tracks = [...cstream.getVideoTracks(), ...(astream ? astream.getAudioTracks() : [])];
      const mix = new MediaStream(tracks);
      const mime = window.MediaRecorder && MediaRecorder.isTypeSupported('video/webm;codecs=vp9,opus')
        ? 'video/webm;codecs=vp9,opus' : 'video/webm';
      const rec = new MediaRecorder(mix, { mimeType: mime, videoBitsPerSecond: 9000000, audioBitsPerSecond: 160000 });
      this.recChunks = [];
      rec.ondataavailable = (e) => { if (e.data && e.data.size) this.recChunks.push(e.data); };
      rec.start(500);
      this.rec = rec;
      window.__rec = {
        stop: () => new Promise((res) => {
          rec.onstop = () => {
            const blob = new Blob(this.recChunks, { type: 'video/webm' });
            window.__recBlob = blob;
            res(blob.size);
          };
          rec.stop();
        }),
        size: () => (window.__recBlob ? window.__recBlob.size : 0),
        chunk: async (start, len) => {
          const buf = await window.__recBlob.slice(start, start + len).arrayBuffer();
          const bytes = new Uint8Array(buf);
          let out = '';
          for (let i = 0; i < bytes.length; i += 8192) out += String.fromCharCode.apply(null, bytes.subarray(i, i + 8192));
          return btoa(out);
        },
      };
      console.log('capture started', tracks.length, mime);
    } catch (e) { console.warn('capture failed', e.message); }
  }

  makeDust() {
    const n = this.q.dust;
    const g = new THREE.BufferGeometry();
    const pos = new Float32Array(n * 3);
    this.dustSeed = [];
    for (let i = 0; i < n; i++) {
      pos[i * 3] = (Math.random() - 0.5) * 14;
      pos[i * 3 + 1] = Math.random() * 3;
      pos[i * 3 + 2] = (Math.random() - 0.5) * 14;
      this.dustSeed.push({ p: Math.random() * 6.28, s: 0.02 + Math.random() * 0.06 });
    }
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const m = new THREE.PointsMaterial({
      color: 0xbfc8d8, size: 0.014, sizeAttenuation: true,
      transparent: true, opacity: 0.42, depthWrite: false, blending: THREE.AdditiveBlending,
    });
    this.dust = new THREE.Points(g, m);
    this.dust.frustumCulled = false;
    this.scene.add(this.dust);
  }

  // ------------------------------------------------------------------ input
  initInput() {
    this.keys = {};
    window.addEventListener('keydown', (e) => {
      if (e.code === 'Tab') e.preventDefault();
      this.keys[e.code] = true;
      if (e.repeat) return;
      if (e.code === 'Escape') { this.onEscape(); return; }
      if (this.state.mode !== 'playing') {
        if (this.ui.docOpen && (e.code === 'KeyE' || e.code === 'Escape')) this.closeDoc();
        return;
      }
      if (this.ui.docOpen) { if (e.code === 'KeyE' || e.code === 'Escape') this.closeDoc(); return; }
      if (e.code === 'KeyE' || e.key === 'e' || e.key === 'E') this.interact();
      if (e.code === 'KeyF') this.player.toggleTorch(this.audio);
      if (e.code === 'KeyQ') this.toggleHide();
    });
    window.addEventListener('keyup', (e) => { this.keys[e.code] = false; });
    this.canvas.addEventListener('click', () => {
      if (this.touch && this.touch.active) return;
      if (this.state.mode === 'playing' && !this.ui.docOpen && document.pointerLockElement !== this.canvas) {
        this.lockMouse();
      }
    });
    document.addEventListener('mousemove', (e) => {
      if (this.state.mode !== 'playing' || document.pointerLockElement !== this.canvas) return;
      const s = this.ui.settings.sens * 0.0021;
      this.player.yaw -= e.movementX * s;
      this.player.pitch = clamp(this.player.pitch - e.movementY * s, -1.42, 1.42);
    });
    document.addEventListener('pointerlockchange', () => {
      if (this.touch && this.touch.active) return;
      if (document.pointerLockElement === this.canvas) { this.hadLock = true; return; }
      // only pause when we actually had the lock and lost it: a lock request
      // that never landed used to drop the game into a frozen pause state
      if (this.hadLock && this.state.mode === 'playing' && !this.ui.docOpen) {
        this.hadLock = false;
        this.pause();
      }
    });
    window.addEventListener('resize', () => this.onResize());
  }

  lockMouse() {
    if (this.touch && this.touch.active) return;
    try { const p = this.canvas.requestPointerLock?.(); if (p && p.catch) p.catch(() => {}); } catch (e) {}
  }

  onResize() {
    this.camera.aspect = window.innerWidth / window.innerHeight;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(window.innerWidth, window.innerHeight, false);
    if (this.post) this.post.setSize(window.innerWidth, window.innerHeight, this.renderer.getPixelRatio());
  }

  input() {
    if (this.touch && this.touch.active) return this.touch.input();
    return {
      forward: !!(this.keys.KeyW || this.keys.ArrowUp),
      back: !!(this.keys.KeyS || this.keys.ArrowDown),
      left: !!(this.keys.KeyA || this.keys.ArrowLeft),
      right: !!(this.keys.KeyD || this.keys.ArrowRight),
      run: !!(this.keys.ShiftLeft || this.keys.ShiftRight),
      crouch: !!(this.keys.KeyC || this.keys.ControlLeft || this.keys.ControlRight),
    };
  }

  // ------------------------------------------------------------------ ui wiring
  bindUI() {
    document.getElementById('btnNew').onclick = () => this.newGame();
    document.getElementById('btnContinue').onclick = () => this.continueGame();
    document.getElementById('btnSettings').onclick = () => { this.ui.show('settings'); this.settingsFrom = 'menu'; };
    document.getElementById('btnPauseSettings').onclick = () => { this.ui.show('settings'); this.settingsFrom = 'pause'; };
    document.getElementById('btnBack').onclick = () => {
      if (this.settingsFrom === 'pause') this.ui.show('pause'); else this.ui.show('menu');
    };
    document.getElementById('btnResume').onclick = () => this.resume();
    document.getElementById('btnSaveQuit').onclick = () => { this.save(true); this.toMenu(); };
    document.getElementById('btnRetry').onclick = () => this.retry();
    document.getElementById('btnQuitDead').onclick = () => this.toMenu();
    document.getElementById('btnAgain').onclick = () => { clearSave(); this.newGame(); };
    document.getElementById('btnQuitWin').onclick = () => this.toMenu();
  }

  promptKey() { return this.touch && this.touch.active ? 'TAP' : '[E]'; }

  refreshContinue() {
    document.getElementById('btnContinue').disabled = !hasSave();
  }

  toMenu() {
    this.state.mode = 'menu';
    this.ui.show('menu');
    this.ui.showHud(false);
    this.ui.fadeTo(0);
    if (document.pointerLockElement) document.exitPointerLock();
    this.refreshContinue();
  }

  // ------------------------------------------------------------------ flow
  async newGame() {
    clearSave();
    this.resetState();
    await this.audio.init();
    this.ui.hideScreens();
    this.ui.showHud(true);
    this.state.mode = 'playing';
    this.ui.fadeTo(0, 400);
    this.lockMouse();
    this.ui.setKeys(['WASD move', 'Shift run', 'C crouch', 'F torch', 'E use', 'Q hide']);
    this.ui.hint('W A S D to move  ·  Shift to run  ·  F for the torch', 6000);
    this.ui.setObjective(this.level.objectives.start);
    this.audio.setPower(false);
    if (location.search.includes('capture')) {
      this.captureMode = true;
      this.ui.settings.fpsCap = 0;
      setTimeout(() => this.startCapture(), 1400);
    }
  }

  resetState() {
    this.state.objective = 'start';
    this.state.inventory = [];
    this.state.powerOn = false;
    this.state.taken = [];
    this.state.flags = {};
    this.state.time = 0;
    this.player.reset(this.level.start);
    this.player.battery = 1; this.player.torchOn = true;
    this.enemy.state = 'dormant';
    this.enemy.group.visible = false;
    this.events.made404 = false;
    // reset world items and doors
    for (const it of this.world.items) { it.taken = false; it.group.visible = true; }
    for (const d of this.world.doors) { d.state = 'closed'; d.built.angle = 0; d.collider.enabled = true; d.locked = !!d.data.locked; }
    for (const l of this.world.lights) { l.on = !l.data.power; }
    this.ui.setObjective(this.level.objectives.start);
    this.ui.setBattery(1);
  }

  async continueGame() {
    const s = loadGame();
    if (!s) return;
    await this.audio.init();
    this.resetState();
    this.ui.hideScreens();
    this.ui.showHud(true);
    this.state.mode = 'playing';
    this.restore(s);
    this.lockMouse();
  }

  restore(s) {
    this.state.objective = s.objective || 'start';
    this.state.inventory = s.inventory || [];
    this.state.powerOn = !!s.powerOn;
    this.state.taken = s.taken || [];
    this.state.flags = s.flags || {};
    this.state.time = s.time || 0;
    this.player.pos.set(s.pos.x, 0, s.pos.z);
    this.player.yaw = s.yaw || 0; this.player.pitch = s.pitch || 0;
    this.player.battery = s.battery ?? 1;
    for (const id of this.state.taken) {
      const it = this.world.items.find((i) => i.data.id === id);
      if (it) { it.taken = true; it.group.visible = false; }
    }
    if (this.state.powerOn) { this.audio.setPower(true); this.activateEnemy(false); }
    for (const l of this.world.lights) l.on = !l.data.power || this.state.powerOn;
    this.ui.setObjective(this.level.objectives[this.state.objective] || this.level.objectives.start);
    this.refreshInventory();
    this.ui.setBattery(this.player.battery);
  }

  save(quit) {
    const ok = saveGame({
      level: this.levelId,
      objective: this.state.objective,
      inventory: this.state.inventory,
      powerOn: this.state.powerOn,
      taken: this.state.taken,
      flags: this.state.flags,
      time: this.state.time,
      pos: { x: this.player.pos.x, z: this.player.pos.z },
      yaw: this.player.yaw, pitch: this.player.pitch,
      battery: this.player.battery,
    });
    if (quit) this.ui.toast(ok ? 'Progress saved' : 'Could not save');
    this.refreshContinue();
  }

  pause() {
    if (this.state.mode !== 'playing') return;
    this.state.mode = 'paused';
    this.ui.show('pause');
    if (document.pointerLockElement) document.exitPointerLock();
  }
  resume() {
    this.ui.hideScreens();
    this.state.mode = 'playing';
    this.lockMouse();
  }
  onEscape() {
    if (this.ui.docOpen) { this.closeDoc(); return; }
    if (this.state.mode === 'playing') this.pause();
    else if (this.state.mode === 'paused') this.resume();
  }
  retry() {
    const s = loadGame();
    this.ui.hideScreens();
    this.state.mode = 'playing';
    if (s) { this.restore(s); } else { this.resetState(); }
    this.player.dead = false;
    this.ui.fadeTo(0, 500);
    this.lockMouse();
  }

  die(reason) {
    if (this.state.mode !== 'playing') return;
    this.state.mode = 'dead';
    this.player.dead = true;
    this.audio.stinger({ x: this.player.pos.x, y: 1.6, z: this.player.pos.z }, true);
    this.ui.el.deadReason.textContent = reason;
    this.ui.show('dead');
    this.ui.showHud(false);
    if (document.pointerLockElement) document.exitPointerLock();
    this.state.deaths++;
  }

  win() {
    if (this.state.mode !== 'playing') return;
    const next = nextLevelId(this.levelId);
    if (next) {
      this.state.mode = 'won';
      this.audio.door({ x: this.level.exit.x, y: 1.2, z: this.level.exit.z }, true);
      this.ui.fadeTo(1, 1200);
      this.ui.showHud(false);
      setTimeout(() => {
        this.loadLevel(next, { time: this.state.time });
        this.ui.toast(this.level.title || '', 3000);
      }, 1400);
      return;
    }
    this.state.mode = 'won';
    this.audio.door({ x: this.level.exit.x, y: 1.2, z: this.level.exit.z }, true);
    this.ui.fadeTo(1, 1400);
    setTimeout(() => {
      const t = Math.round(this.state.time);
      this.ui.el.winStats.textContent = `Out in ${Math.floor(t / 60)}m ${t % 60}s · ${this.state.deaths} deaths`;
      this.ui.show('win');
      this.ui.showHud(false);
      clearSave();
    }, 1500);
    if (document.pointerLockElement) document.exitPointerLock();
  }

  // ------------------------------------------------------------------ world actions
  openDoor(door, silent, byEnemy) {
    if (door.state === 'open') return;
    door.state = 'open';
    door.collider.enabled = false;
    if (!byEnemy && door.data && door.data.hint) this.ui.hint(door.data.hint, 5200);
    if (this.audio && !silent) this.audio.door({ x: door.data.x, y: 1.2, z: door.data.z }, true);
    if (this.audio && byEnemy) this.audio.door({ x: door.data.x, y: 1.2, z: door.data.z }, true);
    if (byEnemy && this.enemy) this.enemy.hearNoise(door.data.x, door.data.z, 1);
  }
  closeDoor(door) {
    door.state = 'closed';
    door.collider.enabled = true;
    this.audio.door({ x: door.data.x, y: 1.2, z: door.data.z }, false);
  }

  interact() {
    const now = (typeof performance !== 'undefined' ? performance.now() : Date.now());
    if (this._lastInteract && now - this._lastInteract < 160) return;
    this._lastInteract = now;
    try { this._interact(); }
    catch (err) {
      console.error('interact failed', err);
      this.ui.toast('That did not work. (' + ((err && err.message) || err) + ')', 3200);
    }
  }

  _interact() {
    const t = this.player.target;
    if (!t) return;
    if (t.kind === 'door') {
      const d = t.ref;
      if (d.locked) {
        const key = d.data.locked;
        if (this.state.inventory.includes(key)) {
          d.locked = false;
          this.ui.toast('Unlocked');
          this.openDoor(d, false, false);
          this.audio.pickup();
        } else {
          this.audio.deny();
          this.ui.toast(d.data.lockText || (key === 'key404' ? 'Locked. It needs a key.' : 'Locked. Maintenance key required.'));
        }
        return;
      }
      if (d.state === 'open') this.closeDoor(d); else this.openDoor(d, false, false);
      if (this.enemy && this.enemy.state !== 'dormant') this.enemy.hearNoise(d.data.x, d.data.z, 9);
      return;
    }
    if (t.kind === 'item') {
      const it = t.ref;
      if (it.taken) return;
      it.taken = true;
      it.group.visible = false;
      this.state.taken.push(it.data.id);
      const k = it.data.key || it.data.id;
      const isBattery = it.data.type === 'battery' || k.indexOf('battery') === 0;
      if (isBattery) {
        // batteries top the torch up instead of sitting in the key list
        this.player.battery = Math.min(1, this.player.battery + 0.75);
        if (this.player.battery > 0 && !this.player.torchOn) this.player.torchOn = true;
        this.ui.setBattery(this.player.battery);
      } else {
        this.state.inventory.push(k);
      }
      this.audio.pickup();
      this.ui.toast(isBattery
        ? 'Battery: ' + Math.round(this.player.battery * 100) + '%'
        : 'Picked up: ' + it.data.name);
      this.refreshInventory();
      if (it.data.key === 'maintKey' && this.state.objective === 'start') {
        this.setObjective('power');
      }
      if (it.data.key === 'key404') this.ui.hint('Room 404 is on this floor, at the end of the corridor.', 5000);
      if (it.data.key === 'elevCard') this.setObjective('elev');
      if (it.data.sets) this.setObjective(it.data.sets);
      this.save(false);
      return;
    }
    if (t.kind === 'document') {
      const doc = this.level.documents[t.ref.item];
      if (doc) { this.ui.openDoc(doc); this.audio.click(); }
      return;
    }
    if (t.kind === 'panel') {
      const d = (t.ref && (t.ref.data || t.ref)) || {};
      if (d.needs && !this.state.inventory.includes(d.needs)) {
        this.audio.deny();
        this.ui.toast(d.needText || 'It is locked. Something is needed to open it.');
        return;
      }
      if (d.done) { this.ui.toast(d.doneText || 'Nothing more here.'); this.audio.deny(); return; }
      if (d.consume && d.needs) { this.state.inventory = this.state.inventory.filter((k) => k !== d.needs); this.refreshInventory(); }
      if (d.event || d.sets || d.toast) {
        if (d.event && this.events) this.events.fire(d.event, { point: { x: t.ref.x, z: t.ref.z }, player: this.player, ui: this.ui });
        for (const l of this.world.lights) if (l.data.power) l.on = true;
        if (d.toast) this.ui.toast(d.toast);
        if (d.sets) this.setObjective(d.sets);
        if (d.once) { if (t.ref.data) t.ref.data.done = true; else t.ref.done = true; }
        this.save(false);
        return;
      }
      if (this.state.powerOn) { this.ui.toast('The breaker is already up.'); this.audio.deny(); return; }
      this.state.powerOn = true;
      this.audio.setPower(true);
      this.ui.toast('The power comes back on');
      for (const l of this.world.lights) if (l.data.power) l.on = true;
      this.setObjective('card');
      this.activateEnemy(true);
      this.save(false);
      return;
    }
    if (t.kind === 'elevator') {
      const de = (t.ref && (t.ref.data || t.ref)) || {};
      const api = de._api;
      const need = de.needs || 'elevCard';
      if (this.state.inventory.includes(need)) {
        if (api && api.open) api.open();
        this.ui.toast(de.toast || 'The doors open. The car is dark.');
        this.win();
      } else {
        // say it with the hardware as well as the toast: red light and a buzz
        if (api && api.refuse) api.refuse();
        this.audio.deny();
        this.ui.toast(de.needText || 'Card reader. A service card is required.');
      }
      return;
    }
    if (t.kind === 'device') {
      const d = t.ref.data || t.ref;
      if (d.needs && !this.state.inventory.includes(d.needs)) {
        this.audio.deny();
        this.ui.toast(d.needText || 'It will not move.');
        return;
      }
      if (d.consume && d.needs) {
        this.state.inventory = this.state.inventory.filter((k) => k !== d.needs);
        this.refreshInventory();
      }
      if (d.event && this.events) this.events.fire(d.event, { point: { x: t.ref.x, z: t.ref.z }, player: this.player, ui: this.ui });
      if (d.toast) this.ui.toast(d.toast);
      if (d.sets) this.setObjective(d.sets);
      if (d.once) { if (t.ref.data) t.ref.data.done = true; else t.ref.done = true; }
      if (d.win) { this.win(); return; }
      this.save(false);
      return;
    }
    if (t.kind === 'stairdoor') {
      this.audio.deny();
      this.ui.toast('Chained from the other side.');
      return;
    }
    if (t.kind === 'hide') {
      this.toggleHide(t.ref);
      return;
    }
  }

  toggleHide(spot) {
    if (this.player.hidden) {
      this.player.hidden = null;
      this.player.hideT = 0;
      this.ui.setPrompt('');
      this.ui.toast('You step out');
      return;
    }
    const p = spot || this.player.target?.ref;
    if (!p) return;
    if (dist(this.player.pos.x, this.player.pos.z, p.x, p.z) > 2.2) return;
    this.player.hidden = { x: p.x, z: p.z };
    this.player.hideT = 0;
    this.audio.door({ x: p.x, y: 1.2, z: p.z }, false);
    this.ui.toast('You pull the door shut');
    this.ui.hint('Stay quiet. Press Q or E to come out.', 4000);
  }

  refreshInventory() {
    const labels = [];
    for (const id of this.state.inventory) {
      if (id === 'maintKey') labels.push('Maintenance key');
      else if (id === 'key404') labels.push('Key 404');
      else if (id === 'elevCard') labels.push('Service card');
    }
    this.ui.setKeys(labels);
  }

  setObjective(key) {
    this.state.objective = key;
    this.ui.setObjective(this.level.objectives[key] || '');
    this.save(false);
  }

  activateEnemy(withScare) {
    if (this.enemy.state !== 'dormant') return;
    // spawn far away, in the corridor
    const px = this.player.pos.x;
    const far = px > 0 ? -24 : 24;
    this.enemy.spawnAt(far, 0, 'patrol');
    if (withScare) {
      this.audio.stinger({ x: far, y: 1.6, z: 0 }, false);
      this.events.hallwayFigure(this.player, this.camera, this.enemy, () => {
        this.ui.toast('Something moved', 1800);
        this.audio.setTension(0.8);
      });
    }
  }

  closeDoc() { this.ui.closeDoc(); this.lockMouse(); }

  // ------------------------------------------------------------------ loop
  loop() {
    requestAnimationFrame(() => this.loop());
    const cap = this.ui.settings.fpsCap;
    const nowMs = performance.now();
    if (cap > 0 && this._lastRender && nowMs - this._lastRender < (1000 / cap) - 1.5) return;
    this._lastRender = nowMs;
    const dt = Math.min(this.clock.getDelta(), this.captureMode ? 0.14 : 0.06);
    const time = this.clock.elapsedTime;
    if (this.state.mode === 'playing' && !this.ui.docOpen) {
      this.state.time += dt;
      this.player.update(dt, this.input(), this.audio, this.ui);
      this.updateSurface();
      this.updateDoors(dt);
      this.updateItems(dt);
      this.updateLights(dt);
      this.updateEnemy(dt);
      this.updateTriggers();
      this.updateHud();
      this.updateTension(dt);
    } else if (this.state.mode === 'menu' || this.state.mode === 'won') {
      // slow drift on the menu
      this.camera.position.set(this.level.start.x, 1.66, this.level.start.z);
      this.camera.rotation.set(0, time * 0.04 + this.level.start.yaw, 0);
      this.updateLights(dt);
    } else {
      this.updateLights(dt);
    }
    if (this.touch) this.touch.sync(this.state.mode);
    this.trackPerf(dt);
    this.updateDust(dt, time);
    this.updateWater(dt);
    this.events.update(dt, this.player, this.camera);
    this.audio.update(dt, this.player);
    if (Number.isFinite(this.camera.position.x) && Number.isFinite(this.camera.position.z)) this.audio.updateListener(this.camera);
    this.post.render(this.scene, this.camera, time);
  }

  trackPerf(dt) {
    this.ftSamples = this.ftSamples || [];
    this.ftSamples.push(dt);
    if (this.ftSamples.length > 90) this.ftSamples.shift();
    const avg = this.ftSamples.reduce((a, b) => a + b, 0) / this.ftSamples.length;
    const fps = avg > 0 ? 1 / avg : 0;
    if (this.state.mode === 'playing' || this.state.mode === 'paused') this.ui.setFps(fps);
    // auto downgrade: sustained slow frames
    if (!this.ui.settings.autoQuality || this.state.mode !== 'playing') { this.slowT = 0; return; }
    if (this.ftSamples.length < 45) return;
    if (fps < 27) this.slowT = (this.slowT || 0) + dt;
    else this.slowT = Math.max(0, (this.slowT || 0) - dt * 0.5);
    if (this.slowT > 4.5) {
      this.slowT = 0;
      const order = ['ultra', 'high', 'medium', 'low'];
      const i = order.indexOf(this.ui.settings.quality);
      if (i >= 0 && i < order.length - 1) {
        this.ui.settings.quality = order[i + 1];
        saveSettingsSafe(this.ui.settings);
        this.ui.syncControls();
        this.applySettings();
        this.ui.toast('Graphics lowered to ' + order[i + 1].toUpperCase() + ' for performance', 3600);
      } else if (!this.renderScaleCap || this.renderScaleCap > 1.5) {
        // already on the lowest tier: the last thing left is render scale
        this.renderScaleCap = 1.5;
        this.applySettings();
        this.ui.toast('Render scale lowered to 1.50x for performance', 3600);
      } else if (this.ui.settings.post) {
        this.ui.settings.post = false;
        saveSettingsSafe(this.ui.settings);
        this.ui.syncControls();
        this.applySettings();
        this.ui.toast('Post effects turned off for performance', 3600);
      }
      this.ftSamples = [];
    }
  }

  updateSurface() {
    const p = this.player;
    // find the room the player is standing in
    for (const r of this.level.rooms) {
      if (p.pos.x > r.x0 && p.pos.x < r.x1 && p.pos.z > r.z0 && p.pos.z < r.z1) {
        p.surface = r.floor === 'carpet' ? 'carpet' : r.floor === 'tile' ? 'tile' : 'wood';
        return;
      }
    }
    p.surface = 'tile';
  }

  updateItems(dt) {
    // a slow turn and bob so a key on a surface catches the eye, and the glint
    // stays steady; nothing here is gameplay, it is only findability
    const t = this.clock ? this.clock.elapsedTime : performance.now() * 0.001;
    for (const it of this.world.items) {
      if (it.taken) continue;
      it.group.rotation.y += dt * 0.9;
      it.group.position.y = it.baseY + Math.sin(t * 1.6 + it.phase) * 0.018;
      if (it.glint) it.glint.material.opacity = 0.62 + Math.sin(t * 2.3 + it.phase) * 0.22;
    }
  }

  updateDoors(dt) {
    for (const d of this.world.doors) {
      const target = d.state === 'open' ? 1.45 : 0;
      d.built.angle += (target - d.built.angle) * Math.min(1, dt * 5.2);
      d.built.leafGrp.rotation.y = -d.built.angle;
    }
  }

  updateLights(dt) {
    for (const l of this.world.lights) {
      const L = l.data;
      if (L.type === 'moon') { if (l.light) l.light.intensity = l.baseIntensity * (0.92 + Math.sin(performance.now() * 0.0004) * 0.08); continue; }
      if (!l.on) { if (l.light) l.light.intensity = 0; if (l.tube) l.tube.material.emissiveIntensity = 0.02; continue; }
      l.flick += dt * (2 + (L.flicker || 0) * 8);
      const f = L.flicker
        ? (0.82 + 0.18 * Math.sin(l.flick * 3.1) * Math.sin(l.flick * 0.7)) * (Math.random() < (L.flicker * 0.06) ? 0.15 : 1)
        : 1;
      if (l.light) l.light.intensity = l.baseIntensity * f;
      if (l.tube) l.tube.material.emissiveIntensity = 1.6 * f;
    }
  }

  updateEnemy(dt) {
    if (this.enemy.state === 'dormant') return;
    this.enemy.update(dt, this.player, {
      onCatch: () => this.die('It found you in the dark.'),
    });
    // footsteps make noise
    if (this.player.battery >= 0) {
      // handled through audio; noise for the AI:
    }
    const sp = Math.hypot(this.player.vel.x, this.player.vel.y);
    this.noiseAcc = (this.noiseAcc || 0) + dt;
    if (sp > 1.6 && this.noiseAcc > 0.55) {
      this.noiseAcc = 0;
      const loud = this.player.sprinting ? 13 : this.player.crouch > 0.5 ? 2.2 : 7.5;
      this.enemy.hearNoise(this.player.pos.x, this.player.pos.z, loud);
    }
  }

  updateTriggers() {
    const p = this.player.pos;
    for (const t of this.level.triggers) {
      if (t.once && this.state.flags[t.id]) continue;
      if (p.x > t.x0 && p.x < t.x1 && p.z > t.z0 && p.z < t.z1) {
        if (t.event === 'hallwayFigure') {
          if (!this.state.powerOn) continue;
          this.state.flags[t.id] = true;
          this.events.hallwayFigure(this.player, this.camera, this.enemy, () => {
            this.ui.toast('Nothing there.', 1600);
          });
        } else if (t.event === 'room404Return') {
          if (!this.state.flags['entered404']) { this.state.flags['entered404'] = true; continue; }
          if (!this.events.made404) {
            this.events.room404Changed();
            this.audio.knock({ x: 20.3, y: 1.4, z: -1.9 });
            this.ui.toast('The room is not how you left it', 2600);
          }
        } else if (t.event && this.events && this.events.fire) {
          this.state.flags[t.id] = true;
          this.events.fire(t.event, { player: this.player, camera: this.camera, enemy: this.enemy, ui: this.ui });
        } else if (t.event === 'firstWhisper') {
          this.state.flags[t.id] = true;
          this.audio.whisper({ x: p.x + 2.5, y: 1.7, z: p.z - 1.2 });
          this.ui.hint('Did you hear that?', 3000);
        }
      }
    }
  }

  updateHud() {
    const p = this.player;
    this.ui.setBattery(p.battery);
    this.ui.setStamina(p.stamina);
    const t = p.target;
    if (p.hidden) this.ui.setPrompt('Come out', this.promptKey());
    else if (t) {
      let label = t.getLabel ? t.getLabel() : t.label;
      // every level ends at its own kind of door, so name the thing that is
      // actually missing instead of always saying "service card"
      if (t.kind === 'elevator') {
        const de = t.ref || {};
        const need = de.needs || 'elevCard';
        if (this.state.inventory.includes(need)) label = de.label || 'Use';
        else {
          const it = (this.level.items || []).find((i) => (i.key || i.id) === need);
          label = it ? 'Needs ' + it.name : 'Locked';
        }
      }
      this.ui.setPrompt(label, this.promptKey());
    } else this.ui.setPrompt('');
    // the key list only shows up while you are looking at something that
    // actually wants a key you do not have yet
    const ref = t && t.ref;
    const needs = ref && (ref.needs || (ref.data && ref.data.needs));
    this.ui.setKeysVisible(!!needs && !this.state.inventory.includes(needs));
  }

  updateTension(dt) {
    let target = 0;
    if (this.enemy.state !== 'dormant') {
      const d = dist(this.player.pos.x, this.player.pos.z, this.enemy.pos.x, this.enemy.pos.z);
      const near = clamp(1 - d / 17, 0, 1);
      target = this.enemy.state === 'chase' ? Math.max(0.55, near) : near * 0.55;
      if (this.enemy.state === 'search' || this.enemy.state === 'investigate') target = Math.max(target, 0.3);
      if (!Number.isFinite(target)) target = 0;
    }
    this.audio.setTension(target);
    this.post.finalMat.uniforms.redPulse.value += ((target > 0.6 ? (target - 0.6) * 0.9 : 0) - this.post.finalMat.uniforms.redPulse.value) * Math.min(1, dt * 2);
    this.ui.pulse(target > 0.75 ? (target - 0.75) * 0.8 : 0);
  }

  updateDust(dt, time) {
    if (!this.dust || !this.dust.visible) return;
    const pos = this.dust.geometry.attributes.position;
    const arr = pos.array;
    const p = this.camera.position;
    for (let i = 0; i < this.dustSeed.length; i++) {
      const s = this.dustSeed[i];
      arr[i * 3 + 1] += Math.sin(time * 0.4 + s.p) * dt * 0.06;
      arr[i * 3] += Math.cos(time * 0.22 + s.p) * dt * 0.05;
      arr[i * 3 + 2] += Math.sin(time * 0.17 + s.p * 1.7) * dt * 0.04;
      // wrap around the player
      if (arr[i * 3] - p.x > 7) arr[i * 3] -= 14;
      if (arr[i * 3] - p.x < -7) arr[i * 3] += 14;
      if (arr[i * 3 + 2] - p.z > 7) arr[i * 3 + 2] -= 14;
      if (arr[i * 3 + 2] - p.z < -7) arr[i * 3 + 2] += 14;
      if (arr[i * 3 + 1] > 3) arr[i * 3 + 1] = 0.05;
    }
    pos.needsUpdate = true;
  }
}

const game = new Game();
if (location.search.includes('debug') || location.search.includes('capture')) window.__dlb = game;
window.addEventListener('error', (e) => console.error('ERR', e.message));
