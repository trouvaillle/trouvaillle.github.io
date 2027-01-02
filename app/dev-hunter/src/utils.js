// Small math, random and DOM/texture helpers shared by the game modules.

export const TAU = Math.PI * 2;

export function clamp(v, min, max) {
  return v < min ? min : v > max ? max : v;
}

export function clamp01(v) {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

export function lerp(a, b, t) {
  return a + (b - a) * t;
}

export function invLerp(a, b, v) {
  return b === a ? 0 : clamp01((v - a) / (b - a));
}

export function smoothstep(t) {
  const x = clamp01(t);
  return x * x * (3 - 2 * x);
}

/** Frame-rate independent exponential smoothing. */
export function damp(current, target, lambda, dt) {
  return lerp(current, target, 1 - Math.exp(-lambda * dt));
}

export function angleLerp(a, b, t) {
  let d = ((b - a + Math.PI) % TAU) - Math.PI;
  if (d < -Math.PI) d += TAU;
  return a + d * t;
}

export function rand(min, max) {
  return min + Math.random() * (max - min);
}

export function randInt(min, max) {
  return Math.floor(rand(min, max + 1));
}

export function pick(list) {
  return list[(Math.random() * list.length) | 0];
}

export function chance(p) {
  return Math.random() < p;
}

export function weightedPick(list, weightFn) {
  let total = 0;
  for (const item of list) total += weightFn(item);
  let r = Math.random() * total;
  for (const item of list) {
    r -= weightFn(item);
    if (r <= 0) return item;
  }
  return list[list.length - 1];
}

/** Deterministic PRNG (mulberry32) so a tile always looks the same when rebuilt. */
export function seededRandom(seed) {
  let a = seed >>> 0;
  return function random() {
    a += 0x6d2b79f5;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function hashString(str) {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i += 1) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function fmtInt(n) {
  return Math.round(n).toLocaleString('en-US');
}

export function pad(n, width = 2) {
  return String(n).padStart(width, '0');
}

export function formatDistance(metres) {
  if (metres < 1000) return `${Math.round(metres)}m`;
  return `${(metres / 1000).toFixed(2)}km`;
}

/* -------------------------------------------------------------------------- */
/* Canvas textures                                                           */
/* -------------------------------------------------------------------------- */

/** Draws a rounded rectangle path on a 2D context. */
export function roundRect(ctx, x, y, w, h, r) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

export function glow(ctx, color, blur) {
  ctx.shadowColor = color;
  ctx.shadowBlur = blur;
}

export function resetShadow(ctx) {
  ctx.shadowColor = 'transparent';
  ctx.shadowBlur = 0;
}

/* -------------------------------------------------------------------------- */
/* Three.js helpers                                                          */
/* -------------------------------------------------------------------------- */

export function disposeMaterial(material, textures) {
  if (!material) return;
  for (const key of Object.keys(material)) {
    const value = material[key];
    if (value && value.isTexture) {
      if (!textures || !textures.has(value)) {
        textures && textures.add(value);
        value.dispose();
      }
    }
  }
  material.dispose();
}

/** Best-effort deep dispose of a subtree. Shared geometries/materials are tracked. */
export function disposeTree(root, seen = { geometries: new Set(), materials: new Set(), textures: new Set() }) {
  root.traverse((obj) => {
    if (obj.geometry && !seen.geometries.has(obj.geometry)) {
      seen.geometries.add(obj.geometry);
      obj.geometry.dispose();
    }
    const mats = Array.isArray(obj.material) ? obj.material : obj.material ? [obj.material] : [];
    for (const mat of mats) {
      if (!seen.materials.has(mat)) {
        seen.materials.add(mat);
        disposeMaterial(mat, seen.textures);
      }
    }
  });
  return seen;
}

/** Set an object's shadow flags recursively. */
export function setShadows(root, cast, receive) {
  root.traverse((obj) => {
    if (obj.isMesh) {
      obj.castShadow = cast;
      obj.receiveShadow = receive;
    }
  });
}

export function hsvToHex(h, s, v) {
  const c = v * s;
  const x = c * (1 - Math.abs(((h * 6) % 2) - 1));
  const m = v - c;
  let r = 0;
  let g = 0;
  let b = 0;
  const i = Math.floor(h * 6) % 6;
  if (i === 0) [r, g, b] = [c, x, 0];
  else if (i === 1) [r, g, b] = [x, c, 0];
  else if (i === 2) [r, g, b] = [0, c, x];
  else if (i === 3) [r, g, b] = [0, x, c];
  else if (i === 4) [r, g, b] = [x, 0, c];
  else [r, g, b] = [c, 0, x];
  const to = (n) => Math.round((n + m) * 255);
  return (to(r) << 16) | (to(g) << 8) | to(b);
}
