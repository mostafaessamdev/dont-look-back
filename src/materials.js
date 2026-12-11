import * as THREE from 'three';
import { getTexture } from './textures.js?v=2026-12-10l';

const cache = new Map();
let maxAniso = 4;

const SPEC = {
  concrete:  { tex: 'concrete',  rough: 0.94, metal: 0.0, rep: [2, 1.4], bump: 0.26 },
  plaster:   { tex: 'plaster',   rough: 0.9,  metal: 0.0, rep: [1.6, 1.2], bump: 0.18 },
  wallpaper: { tex: 'wallpaper', rough: 0.88, metal: 0.0, rep: [1.8, 1.3], bump: 0.14 },
  floor:     { tex: 'woodFloor', rough: 0.72, metal: 0.0, rep: [3, 3], bump: 0.16 },
  carpet:    { tex: 'carpet',    rough: 0.99, metal: 0.0, rep: [3, 3], bump: 0.28 },
  tile:      { tex: 'tile',      rough: 0.35, metal: 0.0, rep: [2.4, 2.4], bump: 0.16 },
  ceiling:   { tex: 'ceiling',   rough: 0.96, metal: 0.0, rep: [3, 3], bump: 0.16 },
  metal:     { tex: 'metal',     rough: 0.55, metal: 0.55, rep: [1, 1], bump: 0.24 },
  door:      { tex: 'metal',     rough: 0.62, metal: 0.4, rep: [1, 1.6], bump: 0.4 },
  rust:      { tex: 'rust',      rough: 0.9,  metal: 0.3, rep: [1, 3], bump: 0.3 },
  wood:      { tex: 'wood',      rough: 0.78, metal: 0.0, rep: [1, 1], bump: 0.3 },
  paper:     { tex: 'paper',     rough: 1.0,  metal: 0.0, rep: [1, 1], bump: 0.1 },
  fabric:    { tex: 'fabric',    rough: 1.0,  metal: 0.0, rep: [1, 1], bump: 0.2 },
  hospitalwall: { tex: 'tile', rough: 0.58, metal: 0.0, rep: [2.2, 1.5], bump: 0.10, tint: 0xd2e2d6 },
  hospitalfloor:{ tex: 'tile', rough: 0.42, metal: 0.0, rep: [3.2, 3.2], bump: 0.25, tint: 0xd8e2dc },
  night:     { tex: 'concrete', rough: 1.0, metal: 0.0, rep: [6, 6], bump: 0.0, tint: 0x161d2b },
};

export function getMaterial(name, tint, variant = 0) {
  const key = name + (tint || '') + '|v' + variant;
  if (cache.has(key)) return cache.get(key);
  const s = SPEC[name] || SPEC.concrete;
  const { color, bump } = getTexture(s.tex, s.rep, variant);
  if (color) color.anisotropy = maxAniso;
  if (bump) bump.anisotropy = maxAniso;
  const m = new THREE.MeshStandardMaterial({
    map: color, bumpMap: bump, bumpScale: s.bump,
    roughness: s.rough, metalness: s.metal,
    color: tint || s.tint || 0xffffff,
  });
  cache.set(key, m);
  return m;
}

export function emissiveMaterial(hex, intensity = 1.2) {
  return new THREE.MeshStandardMaterial({
    color: hex, emissive: hex, emissiveIntensity: intensity, roughness: 0.6, metalness: 0,
  });
}

export function setAnisotropy(v) {
  maxAniso = v;
  for (const m of cache.values()) {
    if (m.map) m.map.anisotropy = v;
    if (m.bumpMap) m.bumpMap.anisotropy = v;
    if (m.map) m.map.needsUpdate = true;
  }
}
