// Audio director: everything synthesised with WebAudio, no asset files.
import { clamp } from './util.js?v=2026-12-10d';

export class AudioDirector {
  constructor() {
    this.ctx = null;
    this.ready = false;
    this.tension = 0;
    this.targetTension = 0;
    this.heartAcc = 0;
    this.breathAcc = 0;
    this.creakAcc = 0;
    this.humOn = false;
    this.captureDest = null;
    this.masterVol = 0.8;
    this.ambVol = 0.7;
    this.sfxVol = 0.9;
  }

  async init() {
    if (this.ctx) { if (this.ctx.state === 'suspended') await this.ctx.resume(); return; }
    const C = window.AudioContext || window.webkitAudioContext;
    const ctx = new C({ latencyHint: 'interactive' });
    this.ctx = ctx;

    this.master = ctx.createGain();
    this.master.gain.value = this.masterVol;
    this.comp = ctx.createDynamicsCompressor();
    this.comp.threshold.value = -18; this.comp.knee.value = 22; this.comp.ratio.value = 3.2;
    this.comp.attack.value = 0.006; this.comp.release.value = 0.28;
    this.master.connect(this.comp); this.comp.connect(ctx.destination);

    this.amb = ctx.createGain(); this.amb.gain.value = this.ambVol; this.amb.connect(this.master);
    this.sfx = ctx.createGain(); this.sfx.gain.value = this.sfxVol === undefined ? 0.9 : this.sfxVol; this.sfx.connect(this.master);

    // noise buffer
    const len = ctx.sampleRate * 2;
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    this.noiseBuf = buf;
    const brownBuf = ctx.createBuffer(1, len, ctx.sampleRate);
    const bd = brownBuf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) { const w = Math.random() * 2 - 1; last = (last + 0.02 * w) / 1.02; bd[i] = last * 3.2; }
    this.brownBuf = brownBuf;

    // ---- low drone
    this.droneGain = ctx.createGain(); this.droneGain.gain.value = 0.0;
    this.droneFilter = ctx.createBiquadFilter();
    this.droneFilter.type = 'lowpass'; this.droneFilter.frequency.value = 190; this.droneFilter.Q.value = 0.9;
    this.droneGain.connect(this.droneFilter); this.droneFilter.connect(this.amb);
    this.droneOsc = [];
    for (const [f, t, g] of [[41, 'sine', 0.5], [54.5, 'sine', 0.32], [82, 'triangle', 0.12], [123, 'sine', 0.05]]) {
      const o = ctx.createOscillator(); o.type = t; o.frequency.value = f;
      const gg = ctx.createGain(); gg.gain.value = g;
      o.connect(gg); gg.connect(this.droneGain); o.start();
      this.droneOsc.push(o);
    }
    const lfo = ctx.createOscillator(); lfo.frequency.value = 0.07;
    const lfoG = ctx.createGain(); lfoG.gain.value = 26;
    lfo.connect(lfoG); lfoG.connect(this.droneFilter.frequency); lfo.start();

    // ---- wind / room tone
    this.wind = ctx.createBufferSource(); this.wind.buffer = this.brownBuf; this.wind.loop = true;
    this.windFilter = ctx.createBiquadFilter(); this.windFilter.type = 'bandpass';
    this.windFilter.frequency.value = 260; this.windFilter.Q.value = 0.6;
    this.windGain = ctx.createGain(); this.windGain.gain.value = 0.16;
    this.wind.connect(this.windFilter); this.windFilter.connect(this.windGain); this.windGain.connect(this.amb);
    this.wind.start();
    const wl = ctx.createOscillator(); wl.frequency.value = 0.045;
    const wlg = ctx.createGain(); wlg.gain.value = 120;
    wl.connect(wlg); wlg.connect(this.windFilter.frequency); wl.start();

    // ---- electrical hum (only when the power is on)
    this.humGain = ctx.createGain(); this.humGain.gain.value = 0;
    this.humGain.connect(this.amb);
    for (const f of [60, 120, 180]) {
      const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.value = f;
      const g = ctx.createGain(); g.gain.value = f === 60 ? 0.22 : f === 120 ? 0.1 : 0.05;
      o.connect(g); g.connect(this.humGain); o.start();
    }
    this.ready = true;
    this.startAmbientScheduler();
  }

  setVolumes(master, amb, sfx) {
    this.masterVol = master; this.ambVol = amb;
    if (sfx !== undefined) this.sfxVol = sfx;
    if (this.master) this.master.gain.value = master;
    if (this.amb) this.amb.gain.value = amb;
    if (this.sfx) this.sfx.gain.value = this.sfxVol === undefined ? 0.9 : this.sfxVol;
  }

  setPower(on) {
    if (!this.ready) return;
    this.humOn = on;
    const t = this.ctx.currentTime;
    this.humGain.gain.cancelScheduledValues(t);
    this.humGain.gain.linearRampToValueAtTime(on ? 0.5 : 0, t + 1.2);
    if (on) this.power();
  }

  // ------------------------------------------------------------- listener
  updateListener(camera) {
    if (!this.ready) return;
    const l = this.ctx.listener;
    const p = camera.position;
    const fwd = { x: 0, y: 0, z: -1 };
    const q = camera.quaternion;
    const fx = 2 * (q.x * q.z + q.w * q.y), fy = 2 * (q.y * q.z - q.w * q.x), fz = 1 - 2 * (q.x * q.x + q.y * q.y);
    const ux = 2 * (q.x * q.y - q.w * q.z), uy = 1 - 2 * (q.x * q.x + q.z * q.z), uz = 2 * (q.y * q.z + q.w * q.x);
    if (l.positionX) {
      l.positionX.value = p.x; l.positionY.value = p.y; l.positionZ.value = p.z;
      l.forwardX.value = fx; l.forwardY.value = fy; l.forwardZ.value = fz;
      l.upX.value = ux; l.upY.value = uy; l.upZ.value = uz;
    } else {
      l.setPosition(p.x, p.y, p.z);
      l.setOrientation(fx, fy, fz, ux, uy, uz);
    }
  }

  panner(pos) {
    const p = this.ctx.createPanner();
    p.panningModel = 'HRTF'; p.distanceModel = 'inverse';
    p.refDistance = 1.6; p.maxDistance = 40; p.rolloffFactor = 1.25;
    p.positionX.value = pos.x; p.positionY.value = pos.y; p.positionZ.value = pos.z;
    p.connect(this.sfx);
    return p;
  }

  noiseSource() {
    const s = this.ctx.createBufferSource();
    s.buffer = this.noiseBuf;
    s.loop = true;
    s.playbackRate.value = 0.85 + Math.random() * 0.3;
    return s;
  }

  // ------------------------------------------------------------- one shots
  footstep(surface, sprint, crouch, side) {
    if (!this.ready) return;
    const ctx = this.ctx, t = ctx.currentTime;
    const g = ctx.createGain();
    const vol = (sprint ? 0.5 : crouch ? 0.09 : 0.24);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t + (surface === 'carpet' ? 0.16 : 0.24));
    const f = ctx.createBiquadFilter();
    f.type = 'bandpass';
    const base = surface === 'carpet' ? 320 : surface === 'tile' ? 1750 : surface === 'wood' ? 700 : 480;
    f.frequency.setValueAtTime(base * (0.9 + Math.random() * 0.25), t);
    f.Q.value = surface === 'tile' ? 2.2 : 1.1;
    const n = this.noiseSource();
    n.connect(f); f.connect(g); g.connect(this.sfx);
    n.start(t); n.stop(t + 0.3);
    // low thump
    const o = ctx.createOscillator(); o.type = 'sine';
    o.frequency.setValueAtTime(surface === 'carpet' ? 92 : 68, t);
    o.frequency.exponentialRampToValueAtTime(38, t + 0.11);
    const og = ctx.createGain();
    og.gain.setValueAtTime(vol * 0.7, t);
    og.gain.exponentialRampToValueAtTime(0.0001, t + 0.13);
    o.connect(og); og.connect(this.sfx); o.start(t); o.stop(t + 0.16);
  }

  heartbeat(strength = 1) {
    if (!this.ready) return;
    const ctx = this.ctx, t = ctx.currentTime;
    const beat = (delay, gain) => {
      const o = ctx.createOscillator(); o.type = 'sine';
      o.frequency.setValueAtTime(58, t + delay);
      o.frequency.exponentialRampToValueAtTime(26, t + delay + 0.16);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0, t + delay);
      g.gain.linearRampToValueAtTime(gain * strength, t + delay + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, t + delay + 0.22);
      o.connect(g); g.connect(this.sfx); o.start(t + delay); o.stop(t + delay + 0.26);
    };
    beat(0, 0.5);
    beat(0.21, 0.3);
  }

  breath(heavy = false) {
    if (!this.ready) return;
    const ctx = this.ctx, t = ctx.currentTime;
    const n = this.noiseSource();
    const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = heavy ? 620 : 420; f.Q.value = 0.8;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(heavy ? 0.14 : 0.07, t + 0.18);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.75);
    n.connect(f); f.connect(g); g.connect(this.sfx);
    n.start(t); n.stop(t + 0.85);
  }

  creak(pos, far = false) {
    if (!this.ready) return;
    const ctx = this.ctx, t = ctx.currentTime;
    const out = pos ? this.panner(pos) : this.sfx;
    const o = ctx.createOscillator(); o.type = 'sawtooth';
    const base = far ? 70 + Math.random() * 40 : 110 + Math.random() * 90;
    o.frequency.setValueAtTime(base, t);
    o.frequency.linearRampToValueAtTime(base * (0.7 + Math.random() * 0.5), t + 0.9 + Math.random() * 0.6);
    const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 480 + Math.random() * 500; f.Q.value = 7;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(far ? 0.1 : 0.2, t + 0.15);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 1.4);
    o.connect(f); f.connect(g); g.connect(out);
    o.start(t); o.stop(t + 1.5);
  }

  pipe(pos) {
    if (!this.ready) return;
    const ctx = this.ctx, t = ctx.currentTime;
    const out = pos ? this.panner(pos) : this.sfx;
    for (let i = 0; i < 3; i++) {
      const o = ctx.createOscillator(); o.type = 'sine';
      const f0 = 180 + Math.random() * 300;
      o.frequency.setValueAtTime(f0, t + i * 0.06);
      o.frequency.exponentialRampToValueAtTime(f0 * 0.6, t + i * 0.06 + 0.35);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0, t + i * 0.06);
      g.gain.linearRampToValueAtTime(0.09, t + i * 0.06 + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t + i * 0.06 + 0.4);
      o.connect(g); g.connect(out); o.start(t + i * 0.06); o.stop(t + i * 0.06 + 0.45);
    }
  }

  knock(pos) {
    if (!this.ready) return;
    const ctx = this.ctx, t = ctx.currentTime;
    const out = pos ? this.panner(pos) : this.sfx;
    for (let i = 0; i < 3; i++) {
      const n = this.noiseSource();
      const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 220;
      const g = ctx.createGain();
      const tt = t + i * 0.19;
      g.gain.setValueAtTime(0, tt);
      g.gain.linearRampToValueAtTime(0.4, tt + 0.006);
      g.gain.exponentialRampToValueAtTime(0.0001, tt + 0.14);
      n.connect(f); f.connect(g); g.connect(out); n.start(tt); n.stop(tt + 0.2);
    }
  }

  stinger(pos, hard = false) {
    if (!this.ready) return;
    const ctx = this.ctx, t = ctx.currentTime;
    const out = pos ? this.panner(pos) : this.sfx;
    // dissonant cluster
    for (const f0 of [233, 247, 311, 466]) {
      const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f0 * (hard ? 1 : 0.98);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(0.055, t + 0.03);
      g.gain.exponentialRampToValueAtTime(0.0001, t + (hard ? 1.5 : 0.9));
      const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 2200;
      o.connect(f); f.connect(g); g.connect(out); o.start(t); o.stop(t + 1.6);
    }
    // noise swell
    const n = this.noiseSource();
    const nf = ctx.createBiquadFilter(); nf.type = 'highpass'; nf.frequency.value = 900;
    const ng = ctx.createGain();
    ng.gain.setValueAtTime(0, t);
    ng.gain.linearRampToValueAtTime(0.3, t + 0.05);
    ng.gain.exponentialRampToValueAtTime(0.0001, t + 0.7);
    n.connect(nf); nf.connect(ng); ng.connect(out); n.start(t); n.stop(t + 0.8);
    this.duck(0.45, 1.6);
  }

  whisper(pos) {
    if (!this.ready) return;
    const ctx = this.ctx, t = ctx.currentTime;
    const out = pos ? this.panner(pos) : this.sfx;
    const n = this.noiseSource();
    const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 1500; f.Q.value = 4.5;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.16, t + 0.3);
    g.gain.linearRampToValueAtTime(0.05, t + 1.1);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 2.0);
    // formant wobble
    const lfo = ctx.createOscillator(); lfo.frequency.value = 4.5;
    const lg = ctx.createGain(); lg.gain.value = 420;
    lfo.connect(lg); lg.connect(f.frequency); lfo.start(t); lfo.stop(t + 2.1);
    n.connect(f); f.connect(g); g.connect(out); n.start(t); n.stop(t + 2.1);
  }

  click() {
    if (!this.ready) return;
    const ctx = this.ctx, t = ctx.currentTime;
    const n = this.noiseSource();
    const f = ctx.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = 2400;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.22, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.06);
    n.connect(f); f.connect(g); g.connect(this.sfx); n.start(t); n.stop(t + 0.08);
  }

  pickup() {
    if (!this.ready) return;
    const ctx = this.ctx, t = ctx.currentTime;
    for (const [f0, d] of [[880, 0], [1320, 0.05]]) {
      const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.value = f0;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0, t + d);
      g.gain.linearRampToValueAtTime(0.12, t + d + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, t + d + 0.25);
      o.connect(g); g.connect(this.sfx); o.start(t + d); o.stop(t + d + 0.3);
    }
  }

  deny() {
    if (!this.ready) return;
    const ctx = this.ctx, t = ctx.currentTime;
    const o = ctx.createOscillator(); o.type = 'square'; o.frequency.value = 132;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.09, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.16);
    o.connect(g); g.connect(this.sfx); o.start(t); o.stop(t + 0.18);
  }

  door(pos, open = true) {
    if (!this.ready) return;
    const ctx = this.ctx, t = ctx.currentTime;
    const out = pos ? this.panner(pos) : this.sfx;
    const o = ctx.createOscillator(); o.type = 'sawtooth';
    o.frequency.setValueAtTime(open ? 180 : 240, t);
    o.frequency.linearRampToValueAtTime(open ? 320 : 120, t + 0.5);
    const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 700; f.Q.value = 5;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.13, t + 0.08);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.6);
    o.connect(f); f.connect(g); g.connect(out); o.start(t); o.stop(t + 0.7);
    if (!open) {
      const n = this.noiseSource();
      const nf = ctx.createBiquadFilter(); nf.type = 'lowpass'; nf.frequency.value = 320;
      const ng = ctx.createGain();
      ng.gain.setValueAtTime(0.5, t + 0.35); ng.gain.exponentialRampToValueAtTime(0.0001, t + 0.6);
      n.connect(nf); nf.connect(ng); ng.connect(out); n.start(t + 0.3); n.stop(t + 0.65);
    }
  }

  power() {
    if (!this.ready) return;
    const ctx = this.ctx, t = ctx.currentTime;
    // clunk, then the building waking up
    const o = ctx.createOscillator(); o.type = 'square'; o.frequency.setValueAtTime(70, t);
    o.frequency.exponentialRampToValueAtTime(30, t + 0.5);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.3, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.6);
    o.connect(g); g.connect(this.sfx); o.start(t); o.stop(t + 0.65);
    for (let i = 0; i < 6; i++) {
      const tt = t + 0.4 + i * 0.28 + Math.random() * 0.1;
      const n = this.noiseSource();
      const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 1800 + Math.random() * 1200; f.Q.value = 3;
      const gg = ctx.createGain();
      gg.gain.setValueAtTime(0, tt); gg.gain.linearRampToValueAtTime(0.12, tt + 0.01);
      gg.gain.exponentialRampToValueAtTime(0.0001, tt + 0.12);
      n.connect(f); f.connect(gg); gg.connect(this.sfx); n.start(tt); n.stop(tt + 0.15);
    }
  }

  vanish(pos) {
    if (!this.ready) return;
    const ctx = this.ctx, t = ctx.currentTime;
    const out = pos ? this.panner(pos) : this.sfx;
    const n = this.noiseSource();
    const f = ctx.createBiquadFilter(); f.type = 'bandpass';
    f.frequency.setValueAtTime(2400, t); f.frequency.exponentialRampToValueAtTime(180, t + 0.9); f.Q.value = 2.4;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.28, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 1.0);
    n.connect(f); f.connect(g); g.connect(out); n.start(t); n.stop(t + 1.1);
  }

  // ------------------------------------------------------------- mix
  duck(amount, time) {
    if (!this.ready) return;
    const t = this.ctx.currentTime;
    this.amb.gain.cancelScheduledValues(t);
    this.amb.gain.setValueAtTime(this.amb.gain.value, t);
    this.amb.gain.linearRampToValueAtTime(this.ambVol * (1 - amount), t + 0.08);
    this.amb.gain.linearRampToValueAtTime(this.ambVol, t + time);
  }

  setTension(t) { this.targetTension = Number.isFinite(t) ? clamp(t, 0, 1) : (this.targetTension || 0); }

  update(dt, player) {
    if (!this.ready) return;
    this.tension += (this.targetTension - this.tension) * Math.min(1, dt * 1.6);
    const t = Number.isFinite(this.tension) ? this.tension : 0;
    if (!Number.isFinite(this.tension)) this.tension = 0;
    this.droneGain.gain.value = 0.16 + t * 0.5;
    this.droneFilter.frequency.value = 150 + t * 320;
    this.droneOsc[2].frequency.value = 82 + t * 14;

    // heartbeat
    const bpm = 54 + t * 96;
    if (t > 0.06) {
      this.heartAcc += dt;
      if (this.heartAcc > 60 / bpm) { this.heartAcc = 0; this.heartbeat(0.25 + t * 0.9); }
    }
    // breathing when winded
    if (player && player.stamina < 0.42) {
      this.breathAcc += dt;
      if (this.breathAcc > 0.9) { this.breathAcc = 0; this.breath(player.stamina < 0.2); }
    }
    // ambient creaks and pipes, quieter when tense
    this.creakAcc += dt;
    if (this.creakAcc > 7 + Math.random() * 12) {
      this.creakAcc = 0;
      const far = Math.random() > 0.5;
      if (Math.random() > 0.45) this.creak(null, far); else this.pipe(null);
    }
  }


  step3D(pos, heavy) {
    if (!this.ready) return;
    const ctx = this.ctx, t = ctx.currentTime;
    const out = this.panner(pos);
    const g = ctx.createGain();
    const vol = heavy ? 0.42 : 0.24;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.3);
    const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = heavy ? 420 : 300;
    const n = this.noiseSource();
    n.connect(f); f.connect(g); g.connect(out); n.start(t); n.stop(t + 0.34);
    const o = ctx.createOscillator(); o.type = 'sine';
    o.frequency.setValueAtTime(heavy ? 64 : 52, t);
    o.frequency.exponentialRampToValueAtTime(28, t + 0.16);
    const og = ctx.createGain();
    og.gain.setValueAtTime(vol * 0.85, t);
    og.gain.exponentialRampToValueAtTime(0.0001, t + 0.2);
    o.connect(og); og.connect(out); o.start(t); o.stop(t + 0.24);
    setTimeout(() => { try { out.disconnect(); } catch (e) {} }, 1200);
  }

  startAmbientScheduler() { /* kept for symmetry: scheduling happens in update() */ }

  // ------------------------------------------------------------- capture (demo recording)
  enableCapture() {
    if (!this.ready) return null;
    if (!this.captureDest) {
      this.captureDest = this.ctx.createMediaStreamDestination();
      this.comp.connect(this.captureDest);
    }
    return this.captureDest.stream;
  }
}
