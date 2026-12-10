import { buildLevel1 } from './level1.js?v=2026-12-10e';
import { buildLevel2 } from './level2.js?v=2026-12-10e';
import { buildLevel3 } from './level3.js?v=2026-12-10e';
import { buildLevel4 } from './level4.js?v=2026-12-10e';
import { buildLevel5 } from './level5.js?v=2026-12-10e';

// Every level returns the same data shape (rooms, doors, props, lights, items,
// documents, gaps, triggers, hides, decals, start, exit, objectives) so the
// engine and the enemy AI do not care which one is loaded.
export const LEVELS = [
  { id: 'level1', build: buildLevel1 },
  { id: 'level2', build: buildLevel2 },
  { id: 'level3', build: buildLevel3 },
  { id: 'level4', build: buildLevel4 },
  { id: 'level5', build: buildLevel5 },
];

export function levelById(id) {
  const entry = LEVELS.find((l) => l.id === id) || LEVELS[0];
  return entry.build();
}

export function nextLevelId(id) {
  const i = LEVELS.findIndex((l) => l.id === id);
  if (i < 0 || i + 1 >= LEVELS.length) return null;
  return LEVELS[i + 1].id;
}

export function levelTitle(id) {
  const entry = LEVELS.find((l) => l.id === id);
  if (!entry) return '';
  try { return entry.build().title || ''; } catch (e) { return ''; }
}
