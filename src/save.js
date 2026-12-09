const KEY = 'dlb.save.v1';
const SET = 'dlb.settings.v1';

export function saveGame(state) {
  try { localStorage.setItem(KEY, JSON.stringify(state)); return true; } catch (e) { return false; }
}
export function loadGame() {
  try { const s = localStorage.getItem(KEY); return s ? JSON.parse(s) : null; } catch (e) { return null; }
}
export function hasSave() { try { return !!localStorage.getItem(KEY); } catch (e) { return false; } }
export function clearSave() { try { localStorage.removeItem(KEY); } catch (e) {} }

export function saveSettings(s) { try { localStorage.setItem(SET, JSON.stringify(s)); } catch (e) {} }
export function loadSettings() {
  try { const s = localStorage.getItem(SET); return s ? JSON.parse(s) : null; } catch (e) { return null; }
}
