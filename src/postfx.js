import * as THREE from 'three';

const VERT = `
varying vec2 vUv;
void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }
`;

const BRIGHT = `
uniform sampler2D tDiffuse; uniform float threshold; varying vec2 vUv;
void main(){
  vec3 c = texture2D(tDiffuse, vUv).rgb;
  float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
  float k = max(l - threshold, 0.0) / max(l, 0.0001);
  gl_FragColor = vec4(c * k, 1.0);
}`;

const BLUR = `
uniform sampler2D tDiffuse; uniform vec2 dir; uniform vec2 res; varying vec2 vUv;
void main(){
  vec2 px = dir / res;
  vec3 sum = texture2D(tDiffuse, vUv).rgb * 0.2270270270;
  sum += texture2D(tDiffuse, vUv + px * 1.3846153846).rgb * 0.3162162162;
  sum += texture2D(tDiffuse, vUv - px * 1.3846153846).rgb * 0.3162162162;
  sum += texture2D(tDiffuse, vUv + px * 3.2307692308).rgb * 0.0702702703;
  sum += texture2D(tDiffuse, vUv - px * 3.2307692308).rgb * 0.0702702703;
  gl_FragColor = vec4(sum, 1.0);
}`;

const FINAL = `
uniform sampler2D tDiffuse; uniform sampler2D tBloom;
uniform vec2 res; uniform float time;
uniform float grain; uniform float ca; uniform float vignette; uniform float bloom;
uniform float exposure; uniform float saturation; uniform float contrast;
uniform vec3 lift; uniform vec3 gain;
uniform float redPulse; uniform float fade; uniform float desat;
varying vec2 vUv;

float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123); }

void main(){
  vec2 uv = vUv;
  vec2 d = uv - 0.5;
  float r2 = dot(d, d);

  // chromatic aberration grows toward the edges
  float k = ca * (0.35 + r2 * 2.2);
  vec3 col;
  col.r = texture2D(tDiffuse, uv + d * k).r;
  col.g = texture2D(tDiffuse, uv).g;
  col.b = texture2D(tDiffuse, uv - d * k).b;

  if (bloom > 0.001) {
    vec3 bl = texture2D(tBloom, uv).rgb;
    col += bl * bloom;
  }

  // exposure + grade
  col *= exposure;
  float lum = dot(col, vec3(0.2126, 0.7152, 0.0722));
  col = mix(vec3(lum), col, saturation);
  col = (col - 0.5) * contrast + 0.5;
  col = pow(max(col, 0.0), vec3(1.0 / 2.2)) * 2.2 * 0.4545;
  col = col * gain + lift * (1.0 - lum);
  col = mix(col, vec3(lum) * 0.85, desat);

  // red edge pulse when the thing is close
  col.r += redPulse * smoothstep(0.05, 0.55, r2) * 0.55;
  col.gb *= 1.0 - redPulse * smoothstep(0.05, 0.55, r2) * 0.35;

  // vignette
  float v = smoothstep(0.95, 0.25, length(d) * 1.32);
  col *= mix(1.0, v, vignette);

  // film grain, animated
  float g = hash(uv * res + vec2(time * 91.7, time * 57.3)) - 0.5;
  float g2 = hash(uv * res * 0.5 + vec2(-time * 43.1, time * 17.9)) - 0.5;
  col += (g * 0.65 + g2 * 0.35) * grain * (1.0 - lum * 0.55);

  col *= (1.0 - fade);
  gl_FragColor = vec4(col, 1.0);
}`;

export class PostFX {
  constructor(renderer, opts = {}) {
    this.renderer = renderer;
    this.enabled = true;
    this.bloomOn = opts.bloom !== false;
    // multisampling on the offscreen target: the scene is drawn into this
    // target, so the canvas's own antialias flag never applied to it and every
    // wall edge and window frame shimmered while the camera moved
    this.samples = opts.samples === undefined ? 2 : opts.samples;
    const size = renderer.getSize(new THREE.Vector2());
    const pr = renderer.getPixelRatio();
    const w = Math.max(2, Math.floor(size.x * pr)), h = Math.max(2, Math.floor(size.y * pr));
    this.rt = new THREE.WebGLRenderTarget(w, h, {
      minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter,
      type: THREE.HalfFloatType, depthBuffer: true, stencilBuffer: false,
      samples: this.samples,
    });
    this.rtB = new THREE.WebGLRenderTarget(Math.floor(w / 4), Math.floor(h / 4), {
      minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false,
    });
    this.rtC = this.rtB.clone();

    this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), null);
    this.quad.frustumCulled = false;
    this.scene = new THREE.Scene();
    this.scene.add(this.quad);

    this.brightMat = new THREE.ShaderMaterial({
      uniforms: { tDiffuse: { value: null }, threshold: { value: 0.62 } },
      vertexShader: VERT, fragmentShader: BRIGHT, depthTest: false, depthWrite: false,
    });
    this.blurMat = new THREE.ShaderMaterial({
      uniforms: { tDiffuse: { value: null }, dir: { value: new THREE.Vector2(1, 0) }, res: { value: new THREE.Vector2(w / 4, h / 4) } },
      vertexShader: VERT, fragmentShader: BLUR, depthTest: false, depthWrite: false,
    });
    this.finalMat = new THREE.ShaderMaterial({
      uniforms: {
        tDiffuse: { value: null }, tBloom: { value: null },
        res: { value: new THREE.Vector2(w, h) }, time: { value: 0 },
        grain: { value: 0.075 }, ca: { value: 0.0032 }, vignette: { value: 1.0 },
        bloom: { value: this.bloomOn ? 0.85 : 0.0 },
        exposure: { value: 1.06 }, saturation: { value: 0.82 }, contrast: { value: 1.06 },
        lift: { value: new THREE.Vector3(0.012, 0.016, 0.026) },
        gain: { value: new THREE.Vector3(1.02, 0.99, 0.97) },
        redPulse: { value: 0.0 }, fade: { value: 0.0 }, desat: { value: 0.0 },
      },
      vertexShader: VERT, fragmentShader: FINAL, depthTest: false, depthWrite: false,
    });
  }

  setQuality(q) {
    this.bloomOn = q.bloom;
    this.finalMat.uniforms.bloom.value = q.bloom ? 0.85 : 0.0;
    this.finalMat.uniforms.grain.value = q.grain;
    // a multisampled target cannot be resampled in place: rebuild it when the
    // sample count changes
    const want = q.samples === undefined ? 2 : q.samples;
    if (want !== this.samples) {
      this.samples = want;
      const old = this.rt;
      const w = old.width, h = old.height;
      this.rt = new THREE.WebGLRenderTarget(w, h, {
        minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter,
        type: THREE.HalfFloatType, depthBuffer: true, stencilBuffer: false,
        samples: this.samples,
      });
      old.dispose();
    }
  }

  setSize(w, h, pr) {
    const W = Math.max(2, Math.floor(w * pr)), H = Math.max(2, Math.floor(h * pr));
    this.rt.setSize(W, H);
    this.rtB.setSize(Math.max(2, Math.floor(W / 4)), Math.max(2, Math.floor(H / 4)));
    this.rtC.setSize(Math.max(2, Math.floor(W / 4)), Math.max(2, Math.floor(H / 4)));
    this.finalMat.uniforms.res.value.set(W, H);
    this.blurMat.uniforms.res.value.set(Math.max(2, Math.floor(W / 4)), Math.max(2, Math.floor(H / 4)));
  }

  render(scene, camera, time) {
    const r = this.renderer;
    if (!this.enabled) { r.setRenderTarget(null); r.render(scene, camera); return; }
    r.setRenderTarget(this.rt);
    r.clear();
    r.render(scene, camera);

    if (this.bloomOn) {
      this.quad.material = this.brightMat;
      this.brightMat.uniforms.tDiffuse.value = this.rt.texture;
      r.setRenderTarget(this.rtB);
      r.render(this.scene, this.cam);

      this.quad.material = this.blurMat;
      this.blurMat.uniforms.tDiffuse.value = this.rtB.texture;
      this.blurMat.uniforms.dir.value.set(1, 0);
      r.setRenderTarget(this.rtC);
      r.render(this.scene, this.cam);

      this.blurMat.uniforms.tDiffuse.value = this.rtC.texture;
      this.blurMat.uniforms.dir.value.set(0, 1);
      r.setRenderTarget(this.rtB);
      r.render(this.scene, this.cam);
    }

    this.quad.material = this.finalMat;
    this.finalMat.uniforms.tDiffuse.value = this.rt.texture;
    this.finalMat.uniforms.tBloom.value = this.rtB.texture;
    this.finalMat.uniforms.time.value = time;
    r.setRenderTarget(null);
    r.render(this.scene, this.cam);
  }
}

export const QUALITY = {
  low:    { pr: 0.9,  shadow: 0,    shadowSize: 512,  bloom: false, grain: 0.035, dust: 60,  fog: 0.055, samples: 2 },
  medium: { pr: 1.25, shadow: 1024, shadowSize: 1024, bloom: false, grain: 0.05,  dust: 140, fog: 0.06,  samples: 2 },
  high:   { pr: 1.5,  shadow: 2048, shadowSize: 2048, bloom: true,  grain: 0.06,  dust: 240, fog: 0.065, samples: 4 },
  ultra:  { pr: 2.0,  shadow: 4096, shadowSize: 4096, bloom: true,  grain: 0.06,  dust: 340, fog: 0.07,  samples: 4 },
};
