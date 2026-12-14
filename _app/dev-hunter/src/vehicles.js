// Car instances built from Kenney GLB templates, plus a procedural fallback.
import * as THREE from 'three';
import { CAR_SIZES } from './config.js';

let glowTexture = null;
function getGlowTexture() {
  if (glowTexture) return glowTexture;
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  const grad = ctx.createRadialGradient(64, 64, 4, 64, 64, 62);
  grad.addColorStop(0, 'rgba(255,255,255,0.95)');
  grad.addColorStop(0.35, 'rgba(255,255,255,0.35)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  glowTexture = new THREE.CanvasTexture(canvas);
  glowTexture.colorSpace = THREE.SRGBColorSpace;
  return glowTexture;
}

const lightMaterials = new Map();

function emissiveMaterial(color, intensity = 2.2, opacity = 1) {
  const key = `${color}-${intensity}-${opacity}`;
  if (lightMaterials.has(key)) return lightMaterials.get(key);
  const mat = new THREE.MeshBasicMaterial({
    color,
    transparent: opacity < 1,
    opacity,
    toneMapped: false,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  lightMaterials.set(key, mat);
  return mat;
}

function makeFallback(key, size) {
  const group = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({ color: 0x3f7fd0, metalness: 0.5, roughness: 0.35 });
  const body = new THREE.Mesh(new THREE.BoxGeometry(size.w, size.w * 0.55, size.l), bodyMat);
  body.position.y = size.w * 0.42;
  body.castShadow = true;
  group.add(body);
  const cabin = new THREE.Mesh(new THREE.BoxGeometry(size.w * 0.86, size.w * 0.4, size.l * 0.5), bodyMat);
  cabin.position.set(0, size.w * 0.78, -size.l * 0.06);
  cabin.castShadow = true;
  group.add(cabin);
  const wheelGeo = new THREE.CylinderGeometry(size.w * 0.22, size.w * 0.22, size.w * 0.16, 12);
  const wheelMat = new THREE.MeshStandardMaterial({ color: 0x1a1c20, roughness: 0.9 });
  const wheels = [];
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const wheel = new THREE.Mesh(wheelGeo, wheelMat);
      wheel.rotation.z = Math.PI / 2;
      wheel.position.set(sx * size.w * 0.42, size.w * 0.22, sz * size.l * 0.32);
      wheel.castShadow = true;
      group.add(wheel);
      wheels.push(wheel);
    }
  }
  group.userData.fallback = key;
  return { group, wheels, wheelRadius: size.w * 0.22 };
}

export class CarFactory {
  constructor(assets) {
    this.assets = assets;
    this.shared = { bodyGlow: getGlowTexture() };
  }

  /**
   * Build a drivable car. Returns { group, wheels, wheelRadius, length, width, height }.
   */
  create(key, { player = false, accent = '#5ee7ff' } = {}) {
    const target = CAR_SIZES[key] || { w: 2.0, l: 4.5 };
    const entry = this.assets.model(key);
    let root = null;
    let wheels = [];
    let height = target.w * 0.8;

    if (entry) {
      const clone = this.assets.clone(key);
      if (clone) {
        const sx = target.w / Math.max(0.0001, entry.size.x);
        const sz = target.l / Math.max(0.0001, entry.size.z);
        clone.scale.set(sx, sx, sz);
        clone.position.set(-entry.center.x * sx, -entry.box.min.y * sx, -entry.center.z * sz);
        height = entry.size.y * sx;
        wheels = [];
        clone.traverse((obj) => {
          if (/wheel/i.test(obj.name) && !/wheel-?arch/i.test(obj.name)) wheels.push(obj);
        });
        root = new THREE.Group();
        root.add(clone);
      }
    }

    if (!root) {
      const fallback = makeFallback(key, target);
      root = fallback.group;
      wheels = fallback.wheels;
      height = target.w * 1.0;
    }

    const group = new THREE.Group();
    group.add(root);
    group.userData.chassis = root;
    group.userData.wheels = wheels;
    group.userData.length = target.l;
    group.userData.width = target.w;
    group.userData.height = height;
    group.userData.key = key;

    if (player) this.decoratePlayer(group, accent);

    const wheelRadius = Math.max(0.24, height * 0.19);
    return { group, wheels, wheelRadius, length: target.l, width: target.w, height };
  }

  decoratePlayer(group, accent) {
    const { width, length, height } = group.userData;
    const color = new THREE.Color(accent);
    // soft underglow
    const glow = new THREE.Mesh(
      new THREE.PlaneGeometry(width * 2.2, length * 1.35),
      new THREE.MeshBasicMaterial({
        map: getGlowTexture(),
        color,
        transparent: true,
        opacity: 0.55,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        toneMapped: false,
      }),
    );
    glow.rotation.x = -Math.PI / 2;
    glow.position.y = 0.045;
    glow.renderOrder = 2;
    group.add(glow);
    group.userData.underglow = glow;

    // roof light bar
    const bar = new THREE.Mesh(
      new THREE.BoxGeometry(width * 0.62, 0.055, 0.1),
      new THREE.MeshBasicMaterial({ color, toneMapped: false }),
    );
    bar.position.set(0, height * 0.92, -length * 0.06);
    group.add(bar);

    // brake lights
    const brakeMat = new THREE.MeshBasicMaterial({ color: 0xff2233, toneMapped: false, transparent: true, opacity: 0.4 });
    const brake = new THREE.Mesh(new THREE.PlaneGeometry(width * 0.62, 0.11), brakeMat);
    brake.position.set(0, height * 0.56, -length * 0.501);
    brake.rotation.y = Math.PI;
    group.add(brake);
    group.userData.brakeMat = brakeMat;

    // headlight glow sprites
    for (const side of [-1, 1]) {
      const sprite = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: getGlowTexture(),
          color: 0xfff3cf,
          transparent: true,
          opacity: 0.5,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          toneMapped: false,
        }),
      );
      sprite.scale.set(1.5, 1.5, 1);
      sprite.position.set(side * width * 0.32, height * 0.42, length * 0.5);
      group.add(sprite);
    }
  }

  decorateTraffic(group) {
    const { width, length, height } = group.userData;
    const brakeMat = new THREE.MeshBasicMaterial({ color: 0xff3344, toneMapped: false, transparent: true, opacity: 0.3 });
    const brake = new THREE.Mesh(new THREE.PlaneGeometry(width * 0.64, 0.12), brakeMat);
    brake.position.set(0, height * 0.55, -length * 0.503);
    brake.rotation.y = Math.PI;
    group.add(brake);
    group.userData.brakeMat = brakeMat;
  }

  /** Spin wheels according to ground speed. */
  spin(instance, speed, dt) {
    if (!instance || !instance.wheels) return;
    const omega = speed / instance.wheelRadius;
    for (const wheel of instance.wheels) wheel.rotation.x -= omega * dt;
  }

  setBrake(instance, braking) {
    const mat = instance?.group?.userData?.brakeMat;
    if (mat) mat.opacity = braking ? 1 : 0.25;
  }

  setPlayerTilt(instance, roll, pitch) {
    const chassis = instance?.group?.userData?.chassis;
    if (!chassis) return;
    chassis.rotation.z = roll;
    chassis.rotation.x = pitch;
  }
}
