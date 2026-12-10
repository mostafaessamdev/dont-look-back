import { clamp } from './util.js?v=2026-12-10i';

// Touch controls: a virtual stick bottom-left for movement, drag anywhere on
// the right of the screen to look, and on-screen buttons for the actions that
// are keyboard keys on desktop. Everything is pointer-event based so it also
// works with a stylus or a mouse in a phone-sized window.

const DEAD = 0.16;

export class TouchInput {
  constructor(game) {
    this.game = game;
    const q = new URLSearchParams(location.search);
    const coarse = (window.matchMedia && window.matchMedia('(pointer: coarse)').matches)
      || 'ontouchstart' in window
      || (navigator.maxTouchPoints || 0) > 0;
    this.enabled = q.get('touch') === '1' ? true : (q.get('touch') === '0' ? false : coarse);
    this.move = { x: 0, y: 0 };
    this.look = { x: 0, y: 0 };
    this.held = { crouch: false, run: false };
    this.buttons = {};
    this.stickId = null;
    this.lookId = null;
    this.stickOrigin = { x: 0, y: 0 };
    if (this.enabled) this.build();
  }

  get active() { return this.enabled; }

  // only show the controls while actually playing, and never over a document
  sync(mode) {
    if (!this.enabled || !this.wrap) return;
    const overlay = !!(this.game && this.game.ui && this.game.ui.docOpen);
    this.wrap.classList.toggle('hide', mode !== 'playing' || overlay);
  }
  hideForOverlay(on) {
    if (!this.wrap) return;
    const mode = this.game && this.game.state ? this.game.state.mode : 'playing';
    this.wrap.classList.toggle('hide', on || mode !== 'playing');
  }

  build() {
    document.body.classList.add('touch-mode');
    const wrap = document.createElement('div');
    wrap.id = 'touchui';
    wrap.innerHTML = `
      <div id="moveZone"></div>
      <div id="lookZone"></div>
      <div id="stickBase"><div id="stickKnob"></div></div>
      <div id="touchBtns">
        <button class="tbtn" data-act="use">USE</button>
        <button class="tbtn" data-act="torch">TORCH</button>
        <button class="tbtn" data-act="crouch">CROUCH</button>
        <button class="tbtn" data-act="hide">HIDE</button>
        <button class="tbtn wide" data-act="run">RUN</button>
      </div>`;
    document.body.appendChild(wrap);
    this.wrap = wrap;
    this.base = wrap.querySelector('#stickBase');
    this.knob = wrap.querySelector('#stickKnob');
    this.btns = [...wrap.querySelectorAll('.tbtn')];

    const style = document.createElement('style');
    style.textContent = `
      #touchui { position: fixed; inset: 0; z-index: 40; pointer-events: none; }
      /* the wrapper ignores pointer events, so the stick and look areas need
         their own hit targets or nothing on a phone ever gets a touch */
      #moveZone { position: absolute; left: 0; bottom: 0; width: 46%; height: 62%;
        pointer-events: auto; touch-action: none; }
      #lookZone { position: absolute; right: 0; top: 0; width: 54%; height: 100%;
        pointer-events: auto; touch-action: none; }
      html, body { touch-action: none; overscroll-behavior: none; }
      #touchui .tbtn { pointer-events: auto; touch-action: none; }
      #stickBase { position: absolute; left: 22px; bottom: 26px; width: 132px; height: 132px;
        border-radius: 50%; border: 2px solid rgba(230,225,215,0.22);
        background: radial-gradient(circle at 50% 50%, rgba(20,18,16,0.35), rgba(10,9,8,0.12));
        opacity: 0; transition: opacity .15s; }
      #stickBase.on { opacity: 1; }
      #stickKnob { position: absolute; left: 50%; top: 50%; width: 56px; height: 56px;
        margin: -28px 0 0 -28px; border-radius: 50%;
        background: rgba(226,220,208,0.28); border: 1px solid rgba(240,235,225,0.45); }
      #touchBtns { position: absolute; right: 16px; bottom: 22px; width: 190px;
        display: flex; flex-wrap: wrap; gap: 8px; justify-content: flex-end; }
      #touchBtns .tbtn { width: 84px; height: 54px; border-radius: 10px;
        background: rgba(18,16,14,0.55); color: #e8e2d6; border: 1px solid rgba(230,225,215,0.28);
        font: 600 12px/1 ui-monospace, Menlo, monospace; letter-spacing: .08em; }
      #touchBtns .tbtn.wide { width: 176px; }
      #touchBtns .tbtn.on { background: rgba(120,40,30,0.65); border-color: rgba(255,160,140,0.6); }
      body.touch-mode .screen { background: radial-gradient(circle at 50% 38%, #100d13 0%, #060508 68%, #030304 100%); }
      body.touch-mode .screen .blurb { max-width: 88vw; font-size: 13px; }
      body.touch-mode .screen { padding: 0 20px; box-sizing: border-box; }
      body.touch-mode #menu h1 { font-size: 7vw; letter-spacing: .10em; text-align: center; line-height: 1.35; }
      body.touch-mode .menu-list { min-width: 72vw; }
      body.touch-mode #hud { font-size: 13px; }
      body.touch-mode #crosshair, body.touch-mode #keys, body.touch-mode #hint { display: none !important; }
      /* the prompt is the only instruction on a phone, so it has to be readable */
      body.touch-mode #prompt { font-size: 13px; letter-spacing: .12em; padding: 10px 16px;
        top: calc(50% + 26px); background: rgba(6,6,8,.86); border-color: rgba(230,225,215,.42);
        box-shadow: 0 6px 24px rgba(0,0,0,.7); max-width: 84vw; white-space: normal; text-align: center; }
      body.touch-mode .screen .panel, body.touch-mode .screen .box { max-height: 86vh; overflow-y: auto; -webkit-overflow-scrolling: touch; }
      body.touch-mode .btn { min-height: 44px; }
      body.touch-mode #menu .sub, body.touch-mode .foot { display: none; }
      #touchui.hide { display: none; }
    `;
    document.head.appendChild(style);

    // the menu footer talks about clicking to capture the mouse; on a phone
    // there is nothing to capture
    for (const el of document.querySelectorAll('#menu .foot, #menu .hint, #menu small')) {
      if (/headphones|mouse/i.test(el.textContent)) {
        el.textContent = 'Headphones recommended. Drag on the right to look, stick on the left to move.';
      }
    }
    const ctl = document.getElementById('pane-ctl');
    if (ctl) {
      const note = document.createElement('div');
      note.className = 'row';
      note.style.cssText = 'display:block;opacity:.85;font-size:12px;line-height:1.5;margin-bottom:10px';
      note.textContent = 'Touch: left stick to move, drag the right half of the screen to look, RUN button to sprint, CROUCH toggles, USE interacts, TORCH toggles the flashlight, HIDE ducks into a hiding spot.';
      ctl.insertBefore(note, ctl.firstChild);
    }

    // keep the page from scrolling or zooming under the game on a phone
    for (const ev of ['gesturestart', 'gesturechange', 'gestureend']) {
      document.addEventListener(ev, (e) => e.preventDefault(), { passive: false });
    }
    document.addEventListener('contextmenu', (e) => { if (this.enabled) e.preventDefault(); });
    this.wrap.addEventListener('pointerdown', (e) => this.down(e), { passive: false });
    this.wrap.addEventListener('pointermove', (e) => this.move_(e), { passive: false });
    window.addEventListener('pointerup', (e) => this.up(e));
    window.addEventListener('pointercancel', (e) => this.up(e));
    // stop the page panning under the game, except inside a document, which has
    // to scroll to be read to the end on a phone
    const scrollable = (t) => !!(t && t.closest && t.closest('#doc .paper, .screen .panel, .screen .box'));
    window.addEventListener('touchmove', (e) => {
      if (!this.enabled) return;
      if (scrollable(e.target)) return;
      e.preventDefault();
    }, { passive: false });

    for (const b of this.btns) {
      b.addEventListener('pointerdown', (e) => {
        e.preventDefault(); e.stopPropagation();
        const act = b.dataset.act;
        b.classList.add('on');
        if (act === 'use') this.game.interact();
        else if (act === 'torch') this.game.player.toggleTorch(this.game.audio);
        else if (act === 'hide') this.game.toggleHide();
        else if (act === 'crouch') { this.held.crouch = !this.held.crouch; b.classList.toggle('on', this.held.crouch); }
        else if (act === 'run') { this.held.run = true; }
      });
      b.addEventListener('pointerup', () => {
        if (b.dataset.act === 'run') { this.held.run = false; b.classList.remove('on'); }
        if (b.dataset.act !== 'crouch') b.classList.remove('on');
      });
    }
  }

  down(e) {
    if (e.pointerType === 'mouse' && !this.enabled) return;
    if (this.stickId === null && e.clientX < window.innerWidth * 0.45 && e.clientY > window.innerHeight * 0.45) {
      this.stickId = e.pointerId;
      this.stickOrigin.x = e.clientX; this.stickOrigin.y = e.clientY;
      this.base.style.left = (e.clientX - 66) + 'px';
      this.base.style.top = (e.clientY - 66) + 'px';
      this.base.style.bottom = 'auto';
      this.base.classList.add('on');
      this.knob.style.transform = 'translate(0px,0px)';
      this.wrap.setPointerCapture?.(e.pointerId);
      e.preventDefault();
      return;
    }
    if (this.lookId === null) {
      this.lookId = e.pointerId;
      this.lastLook = { x: e.clientX, y: e.clientY };
      e.preventDefault();
    }
  }

  move_(e) {
    if (e.pointerId === this.stickId) {
      let dx = e.clientX - this.stickOrigin.x;
      let dy = e.clientY - this.stickOrigin.y;
      const max = 62;
      const len = Math.hypot(dx, dy) || 1;
      if (len > max) { dx = dx / len * max; dy = dy / len * max; }
      this.knob.style.transform = `translate(${dx}px,${dy}px)`;
      this.move.x = dx / max;
      this.move.y = dy / max;
      e.preventDefault();
      return;
    }
    if (e.pointerId === this.lookId) {
      const dx = e.clientX - this.lastLook.x;
      const dy = e.clientY - this.lastLook.y;
      this.lastLook = { x: e.clientX, y: e.clientY };
      const s = (this.game.ui.settings.sens || 1) * 0.0042;
      this.game.player.yaw -= dx * s;
      this.game.player.pitch = clamp(this.game.player.pitch - dy * s, -1.42, 1.42);
      e.preventDefault();
    }
  }

  up(e) {
    if (e.pointerId === this.stickId) {
      this.stickId = null;
      this.move.x = 0; this.move.y = 0;
      this.base.classList.remove('on');
      this.base.style.left = '22px'; this.base.style.top = 'auto'; this.base.style.bottom = '26px';
      this.knob.style.transform = 'translate(0px,0px)';
    }
    if (e.pointerId === this.lookId) this.lookId = null;
  }

  input() {
    const x = this.move.x, y = this.move.y;
    return {
      forward: y < -DEAD,
      back: y > DEAD,
      left: x < -DEAD,
      right: x > DEAD,
      run: this.held.run || Math.hypot(x, y) > 0.86,
      crouch: this.held.crouch,
    };
  }
}
