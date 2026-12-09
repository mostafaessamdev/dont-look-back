import { buildLevel1 } from './level1.js';

// Every level returns the same data shape (rooms, doors, props, lights, items,
// documents, gaps, triggers, hides, decals, start, exit, objectives) so the
// engine and the enemy AI do not care which one is loaded.
export const LEVELS = [
  { id: 'level1', build: buildLevel1 },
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
