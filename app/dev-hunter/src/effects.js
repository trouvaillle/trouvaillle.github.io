// Visual effects: particle field, post-processing chain (bloom, speed streaks, vignette).
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { rand } from './utils.js';

const PARTICLE_VERT = /* glsl */ `
  attribute vec3 aColor;
  attribute float aSize;
  attribute float aAlpha;
  varying vec3 vColor;
  varying float vAlpha;
  uniform float uScale;
  void main() {
    vColor = aColor;
    vAlpha = aAlpha;
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    gl_PointSize = aSize * uScale / max(0.6, -mv.z);
    gl_Position = projectionMatrix * mv;
  }
`;

const PARTICLE_FRAG = /* glsl */ `
  varying vec3 vColor;
  varying float vAlpha;
  void main() {
    vec2 d = gl_PointCoord - vec2(0.5);
    float r = length(d);
    float core = smoothstep(0.5, 0.06, r);
    float glow = smoothstep(0.5, 0.28, r) * 0.5;
    gl_FragColor = vec4(vColor * (core + glow), (core + glow) * vAlpha);
    if (gl_FragColor.a < 0.01) discard;
  }
`;

export class ParticleField {
  constructor(scene, max = 640) {
    this.max = max;
    this.cursor = 0;
    this.positions = new Float32Array(max * 3);
    this.colors = new Float32Array(max * 3);
    this.sizes = new Float32Array(max);
    this.alphas = new Float32Array(max);
    this.vel = new Float32Array(max * 3);
    this.life = new Float32Array(max);
    this.maxLife = new Float32Array(max);
    this.gravity = new Float32Array(max);
    this.drag = new Float32Array(max);
    this.growth = new Float32Array(max);

    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(this.positions, 3));
    geometry.setAttribute('aColor', new THREE.BufferAttribute(this.colors, 3));
    geometry.setAttribute('aSize', new THREE.BufferAttribute(this.sizes, 1));
    geometry.setAttribute('aAlpha', new THREE.BufferAttribute(this.alphas, 1));
    geometry.setDrawRange(0, max);
    geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e7);

    this.material = new THREE.ShaderMaterial({
      vertexShader: PARTICLE_VERT,
      fragmentShader: PARTICLE_FRAG,
      uniforms: { uScale: { value: 480 } },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.points = new THREE.Points(geometry, this.material);
    this.points.frustumCulled = false;
    this.points.renderOrder = 5;
    scene.add(this.points);
    this.geometry = geometry;
    this.color = new THREE.Color();
  }

  setViewport(height, pixelRatio = 1) {
    this.material.uniforms.uScale.value = height * 0.55 * pixelRatio;
  }

  clear() {
    this.life.fill(0);
    this.alphas.fill(0);
    this.dirty = true;
  }

  /**
   * @param {THREE.Vector3} origin
   * @param {{count?:number, color?:number|number[], speed?:number, spread?:number,
   *          size?:number, life?:number, gravity?:number, drag?:number, up?:number,
   *          growth?:number, forward?:number}} opts
   */
  emit(origin, opts = {}) {
    const count = opts.count ?? 12;
    const colors = Array.isArray(opts.color) ? opts.color : [opts.color ?? 0xffaa44];
    const speed = opts.speed ?? 6;
    const spread = opts.spread ?? 1;
    const size = opts.size ?? 14;
    const life = opts.life ?? 0.8;
    const gravity = opts.gravity ?? -9;
    const drag = opts.drag ?? 1.6;
    const up = opts.up ?? 1;
    const growth = opts.growth ?? 0;
    for (let n = 0; n < count; n += 1) {
      const i = this.cursor;
      this.cursor = (this.cursor + 1) % this.max;
      const i3 = i * 3;
      this.positions[i3] = origin.x + rand(-0.18, 0.18) * spread;
      this.positions[i3 + 1] = origin.y + rand(0, 0.3) * spread;
      this.positions[i3 + 2] = origin.z + rand(-0.18, 0.18) * spread;
      const dir = Math.random() * Math.PI * 2;
      const s = speed * rand(0.3, 1);
      this.vel[i3] = Math.cos(dir) * s * spread;
      this.vel[i3 + 1] = rand(0.25, 1) * speed * up;
      this.vel[i3 + 2] = Math.sin(dir) * s * spread + (opts.forward || 0);
      this.color.set(colors[(Math.random() * colors.length) | 0]);
      this.colors[i3] = this.color.r;
      this.colors[i3 + 1] = this.color.g;
      this.colors[i3 + 2] = this.color.b;
      this.sizes[i] = size * rand(0.6, 1.3);
      this.alphas[i] = 1;
      this.maxLife[i] = life * rand(0.7, 1.2);
      this.life[i] = this.maxLife[i];
      this.gravity[i] = gravity;
      this.drag[i] = drag;
      this.growth[i] = growth;
    }
    this.dirty = true;
  }

  update(dt) {
    let active = false;
    for (let i = 0; i < this.max; i += 1) {
      if (this.life[i] <= 0) continue;
      active = true;
      const i3 = i * 3;
      this.life[i] -= dt;
      const k = Math.max(0, this.life[i] / this.maxLife[i]);
      const d = 1 - Math.min(0.95, this.drag[i] * dt);
      this.vel[i3] *= d;
      this.vel[i3 + 2] *= d;
      this.vel[i3 + 1] = this.vel[i3 + 1] * d + this.gravity[i] * dt;
      this.positions[i3] += this.vel[i3] * dt;
      this.positions[i3 + 1] += this.vel[i3 + 1] * dt;
      this.positions[i3 + 2] += this.vel[i3 + 2] * dt;
      if (this.positions[i3 + 1] < 0.04) {
        this.positions[i3 + 1] = 0.04;
        this.vel[i3 + 1] *= -0.32;
      }
      this.sizes[i] += this.growth[i] * dt;
      this.alphas[i] = k * k;
      if (this.life[i] <= 0) this.alphas[i] = 0;
    }
    if (active || this.dirty) {
      this.geometry.attributes.position.needsUpdate = true;
      this.geometry.attributes.aColor.needsUpdate = true;
      this.geometry.attributes.aSize.needsUpdate = true;
      this.geometry.attributes.aAlpha.needsUpdate = true;
      this.dirty = false;
    }
  }
}

/* -------------------------------------------------------------------------- */
/* Post-processing                                                           */
/* -------------------------------------------------------------------------- */

const FX_SHADER = {
  uniforms: {
    tDiffuse: { value: null },
    uTime: { value: 0 },
    uSpeed: { value: 0 },
    uBoost: { value: 0 },
    uDamage: { value: 0 },
    uAspect: { value: 1 },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform float uTime;
    uniform float uSpeed;
    uniform float uBoost;
    uniform float uDamage;
    uniform float uAspect;
    varying vec2 vUv;

    void main() {
      vec2 uv = vUv;
      vec2 c = uv - 0.5;
      vec2 ca = c * vec2(uAspect, 1.0);
      float r = length(ca);

      vec3 base = texture2D(tDiffuse, uv).rgb;

      // radial speed blur towards the vanishing point
      vec2 dir = c * (0.0025 + uSpeed * uBoost * 0.02 + uSpeed * 0.006);
      vec3 blur = vec3(0.0);
      blur += texture2D(tDiffuse, uv + dir * 1.0).rgb;
      blur += texture2D(tDiffuse, uv + dir * 2.0).rgb;
      blur += texture2D(tDiffuse, uv + dir * 3.0).rgb;
      blur += texture2D(tDiffuse, uv - dir * 1.0).rgb;
      blur += texture2D(tDiffuse, uv - dir * 3.0).rgb;
      blur *= 0.2;
      float amount = 0.05 + uSpeed * 0.22 + uBoost * 0.35;
      vec3 col = mix(base, blur, clamp(amount, 0.0, 0.75) * smoothstep(0.12, 0.72, r));

      // chromatic aberration grows with boost
      float ab = 0.0006 + uSpeed * 0.0016 + uBoost * 0.0022;
      col.r = mix(col.r, texture2D(tDiffuse, uv + c * ab).r, 0.85);
      col.b = mix(col.b, texture2D(tDiffuse, uv - c * ab).b, 0.85);

      // streaks radiating from the centre
      float ang = atan(c.y, c.x);
      float streak = pow(max(0.0, sin(ang * 46.0 + uTime * 7.0)), 18.0);
      float streak2 = pow(max(0.0, sin(ang * 31.0 - uTime * 5.0 + 1.7)), 26.0);
      float mask = smoothstep(0.16, 0.85, r) * (1.0 - smoothstep(0.9, 1.15, r));
      col += (streak * 0.5 + streak2 * 0.35) * mask * (uSpeed * 0.09 + uBoost * 0.2) * vec3(0.72, 0.86, 1.0);

      // vignette
      float vig = smoothstep(1.02, 0.32, r);
      col *= mix(1.0, vig, 0.52);

      // damage pulse on the edges
      float edge = smoothstep(0.32, 1.05, r);
      col = mix(col, vec3(0.75, 0.06, 0.08), uDamage * edge * 0.5);

      // boost tint
      col = mix(col, col * vec3(0.82, 0.94, 1.18), uBoost * 0.55);

      // subtle film grain
      float grain = fract(sin(dot(uv * vec2(1234.5, 765.4) + uTime, vec2(12.9898, 78.233))) * 43758.5453);
      col += (grain - 0.5) * 0.012;

      gl_FragColor = vec4(col, 1.0);
    }
  `,
};

export class PostFX {
  constructor(renderer, scene, camera, quality) {
    this.renderer = renderer;
    this.scene = scene;
    this.camera = camera;
    this.quality = quality;
    this.enabled = true;
    this.composer = null;
    this.fxPass = null;
    this.bloomPass = null;
    this.build();
  }

  build() {
    const { renderer, scene, camera, quality } = this;
    const size = renderer.getSize(new THREE.Vector2());
    const pixelRatio = renderer.getPixelRatio();
    this.composer = new EffectComposer(renderer);
    this.composer.setPixelRatio(pixelRatio);
    this.composer.setSize(size.x, size.y);
    this.composer.addPass(new RenderPass(scene, camera));
    if (quality.bloom) {
      this.bloomPass = new UnrealBloomPass(new THREE.Vector2(size.x, size.y), 0.45, 0.65, 0.82);
      this.bloomPass.resolution.set(size.x, size.y);
      this.composer.addPass(this.bloomPass);
    }
    this.fxPass = new ShaderPass(FX_SHADER);
    this.composer.addPass(this.fxPass);
    this.composer.addPass(new OutputPass());
    this.updateAspect();
  }

  updateAspect() {
    const size = this.renderer.getSize(new THREE.Vector2());
    if (this.fxPass) this.fxPass.uniforms.uAspect.value = size.x / Math.max(1, size.y);
  }

  setSpeed({ speed = 0, boost = 0, damage = 0, time = 0 }) {
    if (!this.fxPass) return;
    this.fxPass.uniforms.uSpeed.value = speed;
    this.fxPass.uniforms.uBoost.value = boost;
    this.fxPass.uniforms.uDamage.value = damage;
    this.fxPass.uniforms.uTime.value = time;
  }

  setQuality(quality) {
    if (quality.bloom === !!this.bloomPass) {
      this.quality = quality;
      return;
    }
    const size = this.renderer.getSize(new THREE.Vector2());
    const pr = this.renderer.getPixelRatio();
    if (this.composer) {
      // dispose the previous chain before rebuilding
      for (const pass of this.composer.passes) {
        if (pass.dispose) pass.dispose();
      }
    }
    this.quality = quality;
    this.build();
    this.composer.setPixelRatio(pr);
    this.composer.setSize(size.x, size.y);
  }

  resize(width, height, pixelRatio) {
    if (!this.composer) return;
    this.composer.setPixelRatio(pixelRatio);
    this.composer.setSize(width, height);
    if (this.bloomPass) this.bloomPass.resolution.set(width, height);
    this.updateAspect();
  }

  render(dt) {
    if (this.composer) this.composer.render(dt);
    else this.renderer.render(this.scene, this.camera);
  }
}
