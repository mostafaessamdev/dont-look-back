import * as THREE from 'three';
import { mulberry32 } from './util.js?v=2026-12-10j';

const SIZE = 512;
const cache = new Map();

function cv(size = SIZE) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  return c;
}
function grain(ctx, size, amount, rand, mono = true) {
  const img = ctx.getImageData(0, 0, size, size);
  const d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    const n = (rand() - 0.5) * amount;
    if (mono) { d[i] += n; d[i + 1] += n; d[i + 2] += n; }
    else { d[i] += n * 1.1; d[i + 1] += n; d[i + 2] += n * 0.9; }
  }
  ctx.putImageData(img, 0, 0);
}
function blobs(ctx, size, rand, n, color, rmin, rmax, alpha) {
  for (let i = 0; i < n; i++) {
    const x = rand() * size, y = rand() * size, r = rmin + rand() * (rmax - rmin);
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, `rgba(${color},${alpha})`);
    g.addColorStop(1, `rgba(${color},0)`);
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(x, y, r, 0, 6.2832); ctx.fill();
  }
}
function streaks(ctx, size, rand, n, color, alpha) {
  for (let i = 0; i < n; i++) {
    const x = rand() * size, w = 2 + rand() * 12, y0 = rand() * size * 0.5, len = size * (0.2 + rand() * 0.7);
    const g = ctx.createLinearGradient(x, y0, x, y0 + len);
    g.addColorStop(0, `rgba(${color},${alpha})`);
    g.addColorStop(1, `rgba(${color},0)`);
    ctx.fillStyle = g; ctx.fillRect(x, y0, w, len);
  }
}
function cracks(ctx, size, rand, n, color, alpha) {
  ctx.strokeStyle = `rgba(${color},${alpha})`;
  for (let i = 0; i < n; i++) {
    let x = rand() * size, y = rand() * size, a = rand() * 6.2832;
    ctx.lineWidth = 0.6 + rand() * 1.2;
    ctx.beginPath(); ctx.moveTo(x, y);
    const steps = 8 + (rand() * 22) | 0;
    for (let s = 0; s < steps; s++) {
      a += (rand() - 0.5) * 1.5;
      x += Math.cos(a) * (3 + rand() * 9);
      y += Math.sin(a) * (3 + rand() * 9);
      ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
}
function bumpFrom(canvas, strength = 1) {
  const s = canvas.width;
  const c = cv(s); const ctx = c.getContext('2d');
  ctx.drawImage(canvas, 0, 0);
  const img = ctx.getImageData(0, 0, s, s); const d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    let v = 128 + ((d[i] * 0.3 + d[i + 1] * 0.59 + d[i + 2] * 0.11) - 128) * strength;
    d[i] = d[i + 1] = d[i + 2] = v;
  }
  ctx.putImageData(img, 0, 0);
  return c;
}
function tex(canvas, rep = [1, 1], srgb = true) {
  const t = new THREE.CanvasTexture(canvas);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(rep[0], rep[1]);
  // mipmaps plus full anisotropy: without them the crack and grime detail
  // breaks up into crawling noise as soon as the camera moves
  t.generateMipmaps = true;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.magFilter = THREE.LinearFilter;
  t.anisotropy = 16;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

const DRAW = {
  concrete(c, ctx, rand) {
    ctx.fillStyle = '#6d6b66'; ctx.fillRect(0, 0, SIZE, SIZE);
    for (let i = 0; i < 900; i++) {
      const x = rand() * SIZE, y = rand() * SIZE, r = 4 + rand() * 40;
      ctx.fillStyle = `rgba(${90 + rand() * 50 | 0},${88 + rand() * 50 | 0},${84 + rand() * 46 | 0},0.10)`;
      ctx.beginPath(); ctx.arc(x, y, r, 0, 6.2832); ctx.fill();
    }
    blobs(ctx, SIZE, rand, 26, '46,44,40', 20, 90, 0.18);
    streaks(ctx, SIZE, rand, 22, '40,38,34', 0.22);
    cracks(ctx, SIZE, rand, 12, '34,32,29', 0.5);
    grain(ctx, SIZE, 26, rand);
  },
  plaster(c, ctx, rand) {
    ctx.fillStyle = '#a49b8b'; ctx.fillRect(0, 0, SIZE, SIZE);
    blobs(ctx, SIZE, rand, 40, '120,110,94', 30, 120, 0.14);
    blobs(ctx, SIZE, rand, 16, '70,62,50', 20, 70, 0.16);
    // peeling paint patches
    for (let i = 0; i < 10; i++) {
      const x = rand() * SIZE, y = rand() * SIZE, r = 18 + rand() * 60;
      ctx.fillStyle = `rgba(122,112,96,${0.3 + rand() * 0.3})`;
      ctx.beginPath();
      for (let a = 0; a < 6.2832; a += 0.35) {
        const rr = r * (0.6 + rand() * 0.6);
        ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
      }
      ctx.closePath(); ctx.fill();
    }
    streaks(ctx, SIZE, rand, 30, '92,80,62', 0.2);
    cracks(ctx, SIZE, rand, 8, '80,70,56', 0.35);
    grain(ctx, SIZE, 22, rand);
  },
  wallpaper(c, ctx, rand) {
    ctx.fillStyle = '#6b5b4a'; ctx.fillRect(0, 0, SIZE, SIZE);
    const stripe = 42;
    for (let x = 0; x < SIZE; x += stripe * 2) {
      ctx.fillStyle = 'rgba(126,106,82,0.5)'; ctx.fillRect(x, 0, stripe, SIZE);
      ctx.fillStyle = 'rgba(58,47,37,0.35)'; ctx.fillRect(x + stripe, 0, 6, SIZE);
    }
    for (let i = 0; i < 220; i++) {
      const x = rand() * SIZE, y = rand() * SIZE;
      ctx.fillStyle = `rgba(140,120,92,${0.05 + rand() * 0.1})`;
      ctx.beginPath(); ctx.arc(x, y, 2 + rand() * 5, 0, 6.2832); ctx.fill();
    }
    blobs(ctx, SIZE, rand, 30, '74,58,40', 14, 58, 0.10);
    streaks(ctx, SIZE, rand, 26, '60,46,30', 0.22);
    grain(ctx, SIZE, 20, rand);
  },
  woodFloor(c, ctx, rand) {
    ctx.fillStyle = '#4a3a2c'; ctx.fillRect(0, 0, SIZE, SIZE);
    const plank = 64;
    for (let y = 0; y < SIZE; y += plank) {
      const shade = 60 + rand() * 40;
      ctx.fillStyle = `rgb(${shade + 22},${shade - 4},${shade - 26})`;
      ctx.fillRect(0, y, SIZE, plank - 2);
      // grain lines
      for (let k = 0; k < 26; k++) {
        ctx.strokeStyle = `rgba(30,20,12,${0.06 + rand() * 0.14})`;
        ctx.lineWidth = 0.7 + rand();
        ctx.beginPath();
        const yy = y + rand() * plank;
        ctx.moveTo(0, yy);
        for (let x = 0; x < SIZE; x += 32) ctx.lineTo(x, yy + Math.sin(x * 0.03 + rand()) * 2.5);
        ctx.stroke();
      }
      ctx.fillStyle = 'rgba(12,8,5,0.55)'; ctx.fillRect(0, y + plank - 2, SIZE, 2);
      // plank ends
      const ex = rand() * SIZE;
      ctx.fillRect(ex, y, 2, plank);
    }
    blobs(ctx, SIZE, rand, 18, '20,14,9', 30, 120, 0.25);
    grain(ctx, SIZE, 18, rand);
  },
  carpet(c, ctx, rand) {
    ctx.fillStyle = '#3b2c2a'; ctx.fillRect(0, 0, SIZE, SIZE);
    for (let i = 0; i < 22000; i++) {
      const x = rand() * SIZE, y = rand() * SIZE;
      ctx.fillStyle = `rgba(${60 + rand() * 60 | 0},${40 + rand() * 34 | 0},${38 + rand() * 30 | 0},0.5)`;
      ctx.fillRect(x, y, 1.6, 1.6);
    }
    blobs(ctx, SIZE, rand, 22, '22,16,15', 30, 130, 0.3);
    grain(ctx, SIZE, 24, rand);
  },
  tile(c, ctx, rand) {
    ctx.fillStyle = '#8f918c'; ctx.fillRect(0, 0, SIZE, SIZE);
    const t = 128;
    for (let y = 0; y < SIZE; y += t) for (let x = 0; x < SIZE; x += t) {
      const g = 150 + rand() * 34;
      // soft shading inside each tile instead of a hard filled rectangle
      const grd = ctx.createRadialGradient(x + t * 0.5, y + t * 0.42, t * 0.1, x + t * 0.5, y + t * 0.5, t * 0.85);
      grd.addColorStop(0, `rgb(${g + 6},${g + 8},${g + 2})`);
      grd.addColorStop(1, `rgb(${g - 14},${g - 11},${g - 16})`);
      ctx.fillStyle = grd;
      ctx.fillRect(x + 3, y + 3, t - 6, t - 6);
    }
    // grout lines
    ctx.strokeStyle = 'rgba(96,98,94,0.30)';
    ctx.lineWidth = 2;
    for (let y = 0; y <= SIZE; y += t) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(SIZE, y); ctx.stroke(); }
    for (let x = 0; x <= SIZE; x += t) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, SIZE); ctx.stroke(); }
    // soft stains, no hard edges
    blobs(ctx, SIZE, rand, 26, '62,60,52', 14, 70, 0.10);
    blobs(ctx, SIZE, rand, 10, '34,32,28', 20, 90, 0.07);
    grain(ctx, SIZE, 6, rand);
  },
  ceiling(c, ctx, rand) {
    ctx.fillStyle = '#9a968c'; ctx.fillRect(0, 0, SIZE, SIZE);
    const t = 128;
    for (let y = 0; y < SIZE; y += t) for (let x = 0; x < SIZE; x += t) {
      ctx.strokeStyle = 'rgba(60,58,52,0.55)'; ctx.lineWidth = 2;
      ctx.strokeRect(x + 2, y + 2, t - 4, t - 4);
      for (let i = 0; i < 500; i++) {
        ctx.fillStyle = `rgba(120,116,106,${rand() * 0.5})`;
        ctx.fillRect(x + 4 + rand() * (t - 8), y + 4 + rand() * (t - 8), 1.5, 1.5);
      }
    }
    blobs(ctx, SIZE, rand, 12, '96,80,52', 30, 100, 0.22);
    grain(ctx, SIZE, 14, rand);
  },
  metal(c, ctx, rand) {
    ctx.fillStyle = '#3f4a44'; ctx.fillRect(0, 0, SIZE, SIZE);
    for (let i = 0; i < 1600; i++) {
      const y = rand() * SIZE;
      ctx.fillStyle = `rgba(${30 + rand() * 40 | 0},${36 + rand() * 40 | 0},${34 + rand() * 36 | 0},0.35)`;
      ctx.fillRect(0, y, SIZE, 0.8 + rand() * 1.6);
    }
    blobs(ctx, SIZE, rand, 30, '70,48,26', 6, 40, 0.3);
    blobs(ctx, SIZE, rand, 16, '20,18,16', 10, 60, 0.3);
    // scratches
    for (let i = 0; i < 60; i++) {
      ctx.strokeStyle = `rgba(180,180,172,${0.04 + rand() * 0.1})`;
      ctx.lineWidth = 0.6 + rand();
      ctx.beginPath();
      const x = rand() * SIZE, y = rand() * SIZE;
      ctx.moveTo(x, y); ctx.lineTo(x + (rand() - 0.5) * 120, y + (rand() - 0.5) * 120);
      ctx.stroke();
    }
    grain(ctx, SIZE, 18, rand);
  },
  rust(c, ctx, rand) {
    ctx.fillStyle = '#5a4436'; ctx.fillRect(0, 0, SIZE, SIZE);
    blobs(ctx, SIZE, rand, 60, '120,64,28', 6, 46, 0.5);
    blobs(ctx, SIZE, rand, 30, '40,30,24', 8, 50, 0.4);
    grain(ctx, SIZE, 30, rand);
  },
  wood(c, ctx, rand) {
    ctx.fillStyle = '#5b4531'; ctx.fillRect(0, 0, SIZE, SIZE);
    for (let i = 0; i < 120; i++) {
      ctx.strokeStyle = `rgba(${40 + rand() * 40 | 0},${28 + rand() * 30 | 0},${18 + rand() * 20 | 0},${0.1 + rand() * 0.25})`;
      ctx.lineWidth = 1 + rand() * 3;
      ctx.beginPath();
      const y = rand() * SIZE;
      ctx.moveTo(0, y);
      for (let x = 0; x < SIZE; x += 24) ctx.lineTo(x, y + Math.sin(x * 0.02 + rand() * 6) * 6);
      ctx.stroke();
    }
    blobs(ctx, SIZE, rand, 14, '30,20,12', 20, 80, 0.25);
    grain(ctx, SIZE, 14, rand);
  },
  paper(c, ctx, rand) {
    ctx.fillStyle = '#d6cfbe'; ctx.fillRect(0, 0, SIZE, SIZE);
    for (let i = 0; i < 300; i++) {
      ctx.fillStyle = `rgba(150,140,118,${rand() * 0.1})`;
      ctx.fillRect(rand() * SIZE, rand() * SIZE, 2 + rand() * 30, 1 + rand() * 3);
    }
    blobs(ctx, SIZE, rand, 16, '150,130,96', 20, 80, 0.1);
    grain(ctx, SIZE, 12, rand);
  },
  fabric(c, ctx, rand) {
    ctx.fillStyle = '#4a4148'; ctx.fillRect(0, 0, SIZE, SIZE);
    for (let i = 0; i < 18000; i++) {
      const x = rand() * SIZE, y = rand() * SIZE;
      ctx.fillStyle = `rgba(${70 + rand() * 50 | 0},${60 + rand() * 44 | 0},${66 + rand() * 44 | 0},0.4)`;
      ctx.fillRect(x, y, 1.8, 1.2);
    }
    grain(ctx, SIZE, 16, rand);
  },
};


// shared surface damage: damp blooms, peeling paint, drips and edge grime.
// called on every wall/floor texture so nothing reads as clean.
function wear(ctx, size, rand, kind) {
  // damp blooms
  for (let i = 0; i < 10; i++) {
    const x = rand() * size, y = rand() * size * 0.9;
    const r = size * (0.05 + rand() * 0.16);
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, `rgba(38,30,22,${0.18 + rand() * 0.22})`);
    g.addColorStop(0.6, 'rgba(52,42,30,0.10)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(x, y, r, 0, 6.2832); ctx.fill();
  }
  // peeling paint: jagged patches with a dark lifted edge
  const patches = kind === 'tile' ? 2 : 4;
  for (let i = 0; i < patches; i++) {
    const cx = rand() * size, cy = rand() * size;
    const rad = size * (0.03 + rand() * 0.09);
    ctx.beginPath();
    const steps = 11;
    for (let k = 0; k <= steps; k++) {
      const a = (k / steps) * Math.PI * 2;
      const rr = rad * (0.6 + rand() * 0.7);
      const px = cx + Math.cos(a) * rr, py = cy + Math.sin(a) * rr * 0.8;
      if (k === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fillStyle = `rgba(${104 + rand() * 30 | 0},${94 + rand() * 26 | 0},${78 + rand() * 22 | 0},0.30)`;
    ctx.fill();
    ctx.strokeStyle = 'rgba(22,17,12,0.35)';
    ctx.lineWidth = 1.2;
    ctx.stroke();
    // a shadow under the lifted edge
    ctx.strokeStyle = 'rgba(0,0,0,0.25)';
    ctx.lineWidth = 3;
    ctx.stroke();
  }
  // drips running down
  for (let i = 0; i < 14; i++) {
    const x = rand() * size, y = rand() * size * 0.5;
    const h = size * (0.08 + rand() * 0.35);
    const g = ctx.createLinearGradient(x, y, x, y + h);
    g.addColorStop(0, 'rgba(30,24,18,0.30)');
    g.addColorStop(1, 'rgba(30,24,18,0)');
    ctx.fillStyle = g;
    ctx.fillRect(x, y, 1 + rand() * 2.5, h);
  }
  // grime creeping up from the floor line
  const eg = ctx.createLinearGradient(0, size, 0, size * 0.55);
  eg.addColorStop(0, 'rgba(16,12,9,0.55)');
  eg.addColorStop(1, 'rgba(16,12,9,0)');
  ctx.fillStyle = eg;
  ctx.fillRect(0, size * 0.55, size, size * 0.45);
}

export function getTexture(name, rep = [1, 1], variant = 0) {
  const key = name + '|' + rep.join(',') + '|v' + variant;
  if (cache.has(key)) return cache.get(key);
  const c = cv();
  const ctx = c.getContext('2d');
  const rand = mulberry32(name.length * 7919 + name.charCodeAt(0) * 131 + variant * 104729);
  (DRAW[name] || DRAW.concrete)(c, ctx, rand);
  if (['wallpaper', 'plaster', 'concrete', 'ceiling', 'tile', 'woodFloor'].includes(name)) wear(ctx, SIZE, rand, name);
  // soften single-pixel grime lines so they do not alias into stripes at distance
  const soft = document.createElement('canvas');
  soft.width = soft.height = SIZE;
  const sctx = soft.getContext('2d');
  sctx.drawImage(c, 0, 0);
  ctx.save();
  ctx.filter = 'blur(0.8px)';
  ctx.drawImage(soft, 0, 0);
  ctx.restore();
  const color = tex(c, rep);
  const bump = tex(bumpFrom(c, 0.55), rep, false);
  const out = { color, bump };
  cache.set(key, out);
  return out;
}
