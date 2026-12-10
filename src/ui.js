import { clamp } from './util.js?v=2026-12-10i';
import { saveSettings, loadSettings } from './save.js?v=2026-12-10i';

const $ = (id) => document.getElementById(id);

const DEFAULTS = {
  quality: 'medium', shadows: true, fog: true, post: true, fpsCap: 60,
  master: 0.8, amb: 0.7, sfx: 0.9, sens: 1.0, fov: 74, fpsShow: false, autoQuality: true,
};

export class UI {
  constructor() {
    this.el = {
      hud: $('hud'), menu: $('menu'), pause: $('pause'), settings: $('settings'),
      dead: $('dead'), win: $('win'), doc: $('doc'), loading: $('loading'), fade: $('fade'),
      prompt: $('prompt'), objective: $('objectiveText'), batteryFill: $('batteryFill'),
      batteryN: $('batteryN'), stamina: $('stamina'), staminaFill: $('staminaFill'),
      toast: $('toast'), hint: $('hint'), keys: $('keys'), crosshair: $('crosshair'),
      deadReason: $('deadReason'), winStats: $('winStats'), vignettePulse: $('vignettePulse'),
      docTitle: $('docTitle'), docBody: $('docBody'), loadBar: $('loadBar'), loadMsg: $('loadMsg'),
      fps: $('fps'),
    };
    this.settings = Object.assign({}, DEFAULTS, loadSettings() || {});
    this.toastTimer = null;
    this.docOpen = false;
    this.onSettingsChange = null;
  }

  // ---------------------------------------------------------------- screens
  hideScreens() { for (const k of ['menu', 'pause', 'settings', 'dead', 'win']) this.el[k].classList.add('hidden'); }
  show(name) { this.hideScreens(); this.el[name].classList.remove('hidden'); }
  showHud(on) { this.el.hud.classList.toggle('hidden', !on); }
  loadingDone() {
    this.el.loading.style.opacity = '0';
    setTimeout(() => this.el.loading.classList.add('hidden'), 700);
  }
  setLoad(p, msg) {
    this.el.loadBar.style.width = Math.round(p * 100) + '%';
    if (msg) this.el.loadMsg.textContent = msg;
  }
  fadeTo(v, ms = 700) {
    this.el.fade.style.transition = `opacity ${ms}ms`;
    this.el.fade.style.opacity = String(v);
  }

  // ---------------------------------------------------------------- hud
  setObjective(txt) {
    if (!txt) return;
    this.el.objective.style.opacity = '0';
    setTimeout(() => { this.el.objective.textContent = txt; this.el.objective.style.opacity = '1'; }, 220);
  }
  // the key hint and the action read as two parts, so "TAP" never runs into
  // the words after it and looks like one broken string
  setPrompt(txt, key) {
    const el = this.el.prompt;
    if (!txt) { el.classList.remove('on'); return; }
    el.textContent = '';
    if (key) {
      const k = document.createElement('span');
      k.className = 'k'; k.textContent = key;
      el.appendChild(k);
    }
    const l = document.createElement('span');
    l.textContent = txt;
    el.appendChild(l);
    el.classList.add('on');
  }
  setBattery(v) {
    this.el.batteryFill.style.width = Math.round(v * 100) + '%';
    this.el.batteryFill.style.background = v < 0.18 ? '#a63a2c' : '#cfc9bd';
    this.el.batteryN.textContent = Math.round(v * 100) + '%';
  }
  setStamina(v) {
    this.el.staminaFill.style.width = Math.round(v * 100) + '%';
    this.el.stamina.classList.toggle('on', v < 0.98);
  }
  toast(msg, ms = 2400) {
    this.el.toast.textContent = msg;
    this.el.toast.classList.add('on');
    clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => this.el.toast.classList.remove('on'), ms);
  }
  hint(msg, ms = 4200) {
    this.el.hint.textContent = msg;
    this.el.hint.style.opacity = '1';
    clearTimeout(this._hintT);
    this._hintT = setTimeout(() => { this.el.hint.style.opacity = '0'; }, ms);
  }
  setKeys(list) { this.el.keys.innerHTML = list.map((k) => `<div class="kitem">${k}</div>`).join(''); }
  setKeysVisible(v) { this.el.keys.classList.toggle('on', !!v); }
  setFps(v) {
    if (!this.settings.fpsShow) { this.el.fps.classList.add('hidden'); return; }
    this.el.fps.classList.remove('hidden');
    this.el.fps.textContent = Math.round(v) + ' fps';
  }
  setCrosshair(on) { this.el.crosshair.style.opacity = on ? '0.55' : '0'; }
  pulse(v) { this.el.vignettePulse.style.opacity = String(clamp(v, 0, 1)); }

  // ---------------------------------------------------------------- documents
  openDoc(doc) {
    this.el.docTitle.textContent = doc.title;
    this.el.docBody.innerHTML = doc.body.map((p) => `<p>${p}</p>`).join('') + (doc.sig ? `<div class="sig">${doc.sig}</div>` : '');
    this.el.doc.classList.remove('hidden');
    const paper = this.el.doc.querySelector('.paper');
    if (paper) paper.scrollTop = 0;
    this.docOpen = true;
    // on a phone the movement and action buttons used to sit on top of the
    // page and there was no way out of it: hide the whole control layer and
    // give the page its own close controls
    document.body.classList.add('doc-open');
    if (this.onDocOpen) this.onDocOpen(true);
  }
  closeDoc() {
    if (!this.docOpen) return;
    this.el.doc.classList.add('hidden');
    this.docOpen = false;
    document.body.classList.remove('doc-open');
    if (this.onDocOpen) this.onDocOpen(false);
  }
  bindDocClose() {
    const doc = this.el.doc;
    const x = document.getElementById('docClose');
    const bottom = document.getElementById('docCloseBottom');
    for (const b of [x, bottom]) if (b) b.addEventListener('click', (e) => { e.stopPropagation(); this.closeDoc(); });
    // tapping the dark area outside the page closes it too
    doc.addEventListener('click', (e) => { if (e.target === doc) this.closeDoc(); });
  }

  // ---------------------------------------------------------------- settings
  syncControls() {
    const s = this.settings;
    $('setQuality').value = s.quality;
    $('tglShadows').textContent = s.shadows ? 'On' : 'Off';
    $('tglFog').textContent = s.fog ? 'On' : 'Off';
    $('tglPost').textContent = s.post ? 'On' : 'Off';
    $('setFps').value = String(s.fpsCap);
    $('tglFps').textContent = s.fpsShow ? 'On' : 'Off';
    $('tglAuto').textContent = s.autoQuality ? 'On' : 'Off';
    $('setMaster').value = Math.round(s.master * 100); $('valMaster').textContent = Math.round(s.master * 100);
    $('setAmb').value = Math.round(s.amb * 100); $('valAmb').textContent = Math.round(s.amb * 100);
    $('setSfx').value = Math.round(s.sfx * 100); $('valSfx').textContent = Math.round(s.sfx * 100);
    $('setSens').value = Math.round(s.sens * 100); $('valSens').textContent = s.sens.toFixed(2);
    $('setFov').value = s.fov; $('valFov').textContent = s.fov;
  }

  bindSettings(onChange) {
    this.onSettingsChange = onChange;
    const s = this.settings;
    const commit = () => { saveSettings(s); this.syncControls(); onChange(s); };

    for (const tab of document.querySelectorAll('.tab')) {
      tab.onclick = () => {
        for (const t of document.querySelectorAll('.tab')) t.classList.toggle('on', t === tab);
        for (const pane of ['gfx', 'audio', 'ctl']) {
          document.getElementById('pane-' + pane).classList.toggle('hidden', pane !== tab.dataset.tab);
        }
      };
    }

    $('setQuality').onchange = () => { s.quality = $('setQuality').value; commit(); };
    $('tglShadows').onclick = () => { s.shadows = !s.shadows; commit(); };
    $('tglFog').onclick = () => { s.fog = !s.fog; commit(); };
    $('tglPost').onclick = () => { s.post = !s.post; commit(); };
    $('setFps').onchange = () => { s.fpsCap = Number($('setFps').value); commit(); };
    $('tglFps').onclick = () => { s.fpsShow = !s.fpsShow; commit(); };
    $('tglAuto').onclick = () => { s.autoQuality = !s.autoQuality; commit(); };
    $('setMaster').oninput = () => { s.master = $('setMaster').value / 100; commit(); };
    $('setAmb').oninput = () => { s.amb = $('setAmb').value / 100; commit(); };
    $('setSfx').oninput = () => { s.sfx = $('setSfx').value / 100; commit(); };
    $('setSens').oninput = () => { s.sens = $('setSens').value / 100; commit(); };
    $('setFov').oninput = () => { s.fov = Number($('setFov').value); commit(); };
    $('btnFull').onclick = () => {
      if (!document.fullscreenElement) document.documentElement.requestFullscreen?.();
      else document.exitFullscreen?.();
    };
    this.syncControls();
  }
}
