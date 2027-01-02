// Procedural endless city: road tiles, sidewalks, buildings, props, checkpoints.
import * as THREE from 'three';
import {
  BUILDING_LINE,
  CONFIG,
  CURB_TOP,
  DISTRICTS,
  DISTRICT_LENGTH,
  GRASS_OUTER,
  MODELS,
  ROAD_HALF,
  ROAD_TOTAL,
  SIDEWALK_INNER,
  SIDEWALK_OUTER,
  TILE_LENGTH,
  districtBlend,
  districtForZ,
} from './config.js';
import { clamp, clamp01, lerp, rand, randInt, seededRandom, setShadows } from './utils.js';

const TILE_MAT = {
  road: new THREE.Color(0x8f949b),
};

function pickFrom(list, rng) {
  return list[Math.floor(rng() * list.length) % list.length];
}

function makeRoadDecalTexture() {
  const width = 512;
  const height = 2048;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, width, height);
  const mPerPxX = ROAD_TOTAL / width;
  const px = (metres) => metres / mPerPxX;
  const edgeInset = px(0.45);

  // subtle tyre wear bands in every lane
  ctx.globalCompositeOperation = 'source-over';
  for (let lane = 0; lane < CONFIG.road.lanes; lane += 1) {
    const laneCentre = px(CONFIG.road.laneWidth * (lane + 0.5));
    for (const side of [-1, 1]) {
      const x = laneCentre + side * px(0.72);
      const grad = ctx.createLinearGradient(x - px(0.5), 0, x + px(0.5), 0);
      grad.addColorStop(0, 'rgba(0,0,0,0)');
      grad.addColorStop(0.5, 'rgba(0,0,0,0.16)');
      grad.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = grad;
      ctx.fillRect(x - px(0.5), 0, px(1.0), height);
    }
  }

  // edge lines
  ctx.fillStyle = 'rgba(238,240,244,0.9)';
  ctx.fillRect(edgeInset, 0, px(0.16), height);
  ctx.fillRect(width - edgeInset - px(0.16), 0, px(0.16), height);

  // double yellow centre line
  ctx.fillStyle = 'rgba(247,196,72,0.92)';
  ctx.fillRect(width / 2 - px(0.24), 0, px(0.14), height);
  ctx.fillRect(width / 2 + px(0.1), 0, px(0.14), height);

  // dashed lane separators
  const dash = height / 6;
  ctx.fillStyle = 'rgba(236,239,245,0.82)';
  for (let lane = 1; lane < CONFIG.road.lanes - 1; lane += 1) {
    const x = px(CONFIG.road.laneWidth * lane) - px(0.075);
    for (let i = 0; i < 6; i += 1) {
      ctx.fillRect(x, i * dash + dash * 0.1, px(0.15), dash * 0.42);
    }
  }

  // tar seams and patches
  ctx.strokeStyle = 'rgba(20,22,26,0.35)';
  ctx.lineWidth = 2;
  for (let i = 0; i < 5; i += 1) {
    ctx.beginPath();
    const y = (height / 5) * i + 30;
    ctx.moveTo(0, y);
    ctx.bezierCurveTo(width * 0.3, y + rand(-14, 14), width * 0.7, y + rand(-14, 14), width, y);
    ctx.stroke();
  }
  ctx.fillStyle = 'rgba(24,26,30,0.22)';
  for (let i = 0; i < 16; i += 1) {
    ctx.fillRect(rand(0, width), rand(0, height), rand(8, 50), rand(4, 16));
  }
  ctx.fillStyle = 'rgba(210,210,210,0.05)';
  for (let i = 0; i < 10; i += 1) {
    ctx.fillRect(rand(0, width), rand(0, height), rand(10, 40), rand(6, 20));
  }

  // faded arrow in the second lane
  ctx.save();
  ctx.translate(width * 0.625, height * 0.86);
  ctx.fillStyle = 'rgba(240,242,246,0.5)';
  ctx.beginPath();
  ctx.moveTo(0, -70);
  ctx.lineTo(26, -8);
  ctx.lineTo(9, -8);
  ctx.lineTo(9, 80);
  ctx.lineTo(-9, 80);
  ctx.lineTo(-9, -8);
  ctx.lineTo(-26, -8);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 8;
  return tex;
}

function makeSignTexture(lines, { bg = '#0b1018', fg = '#eaf6ff', accent = '#5ee7ff', width = 512, height = 256 } = {}) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, width, height);
  ctx.strokeStyle = accent;
  ctx.lineWidth = 6;
  ctx.strokeRect(10, 10, width - 20, height - 20);
  ctx.fillStyle = accent;
  ctx.fillRect(24, 24, width - 48, 6);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const rows = Array.isArray(lines) ? lines : [lines];
  const step = (height - 70) / rows.length;
  rows.forEach((row, i) => {
    ctx.fillStyle = i === 0 ? fg : accent;
    ctx.font = `700 ${i === 0 ? Math.min(64, 84 - rows.length * 6) : 34}px "Segoe UI", system-ui, sans-serif`;
    ctx.fillText(row, width / 2, 46 + step * (i + 0.5));
  });
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

export class World {
  constructor({ scene, assets, quality, renderer }) {
    this.scene = scene;
    this.assets = assets;
    this.quality = quality;
    this.renderer = renderer;
    this.tiles = new Map();
    this.gates = new Map();
    this.districtSigns = new Map();
    this.tileAhead = Math.ceil(quality.drawDistance / TILE_LENGTH) + 2;
    this.tileBehind = 2;
    this.time = 0;
    this.colorA = new THREE.Color();
    this.colorB = new THREE.Color();
    this.sunDir = new THREE.Vector3(0.55, 0.62, -0.55).normalize();
    this.roadSpread = new THREE.Color(0x8b9097);
    this.setupShared();
  }

  setupShared() {
    const tex = (key) => this.assets.texture(key);

    this.materials = {
      road: new THREE.MeshStandardMaterial({
        map: tex('asphalt'),
        normalMap: tex('asphaltNormal'),
        roughnessMap: tex('asphaltRough'),
        color: TILE_MAT.road,
        roughness: 0.92,
        metalness: 0.06,
        normalScale: new THREE.Vector2(0.55, 0.55),
      }),
      decal: new THREE.MeshStandardMaterial({
        map: makeRoadDecalTexture(),
        transparent: true,
        roughness: 0.55,
        metalness: 0.02,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
      }),
      sidewalk: new THREE.MeshStandardMaterial({
        map: tex('concrete'),
        normalMap: tex('concreteNormal'),
        color: 0xc9c7c0,
        roughness: 0.86,
        metalness: 0.04,
      }),
      curb: new THREE.MeshStandardMaterial({ color: 0xb9b6ae, roughness: 0.8 }),
      grass: new THREE.MeshStandardMaterial({
        map: tex('grass'),
        normalMap: tex('grassNormal'),
        color: 0x9fb98c,
        roughness: 0.95,
        metalness: 0,
      }),
      ground: new THREE.MeshStandardMaterial({
        map: null,
        color: 0x93ab84,
        roughness: 1,
        metalness: 0,
      }),
      gatePost: new THREE.MeshStandardMaterial({ color: 0x1b2430, roughness: 0.5, metalness: 0.6 }),
      lampGlow: new THREE.MeshBasicMaterial({ color: 0xfff0c4, toneMapped: false }),
      warning: new THREE.MeshBasicMaterial({ color: 0xffb347, toneMapped: false }),
      black: new THREE.MeshStandardMaterial({ color: 0x14181f, roughness: 0.7 }),
    };

    for (const key of ['asphalt', 'asphaltNormal', 'asphaltRough', 'concrete', 'concreteNormal', 'grass', 'grassNormal']) {
      const t = tex(key);
      if (!t) continue;
      if (key === 'asphalt') t.repeat.set(2.6, 11);
      else if (key === 'grass') t.repeat.set(5, 24);
      else if (key === 'concrete') t.repeat.set(2, 22);
      else if (key === 'concreteNormal') t.repeat.set(2, 22);
      else if (key.endsWith('Normal')) t.repeat.set(2.6, 11);
    }

    // the far ground reuses the grass image with its own tiling
    const grassTex = tex('grass');
    if (grassTex) {
      const groundTex = grassTex.clone();
      groundTex.needsUpdate = true;
      groundTex.repeat.set(90, 90);
      this.materials.ground.map = groundTex;
      this.materials.ground.needsUpdate = true;
    }

    this.geometry = {
      road: new THREE.PlaneGeometry(ROAD_TOTAL, TILE_LENGTH),
      decal: new THREE.PlaneGeometry(ROAD_TOTAL, TILE_LENGTH),
      sidewalk: new THREE.BoxGeometry(CONFIG.road.sidewalkWidth, CURB_TOP, TILE_LENGTH),
      grass: new THREE.PlaneGeometry(CONFIG.road.grassWidth, TILE_LENGTH),
      curb: new THREE.BoxGeometry(0.22, CURB_TOP + 0.04, TILE_LENGTH),
      ground: new THREE.PlaneGeometry(1200, 1200),
      gatePost: new THREE.BoxGeometry(0.55, 7.4, 0.55),
      gateBeam: new THREE.BoxGeometry(ROAD_TOTAL + 2.4, 0.95, 0.42),
      gateBanner: new THREE.PlaneGeometry(7.2, 1.85),
      gateGlow: new THREE.PlaneGeometry(0.28, 6.4),
    };

    this.lampLights = [];
  }

  init(playerZ = 0) {
    const scene = this.scene;

    // --- sky dome ---------------------------------------------------------
    this.skyUniforms = {
      uTop: { value: new THREE.Color(0x2f6fb5) },
      uBottom: { value: new THREE.Color(0xc8dcf0) },
      uSun: { value: new THREE.Color(0xfff0d0) },
      uSunDir: { value: this.sunDir.clone() },
      uTime: { value: 0 },
    };
    const skyGeo = new THREE.SphereGeometry(760, 32, 20);
    const skyMat = new THREE.ShaderMaterial({
      uniforms: this.skyUniforms,
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      vertexShader: /* glsl */ `
        varying vec3 vDir;
        void main() {
          vDir = position;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 uTop;
        uniform vec3 uBottom;
        uniform vec3 uSun;
        uniform vec3 uSunDir;
        varying vec3 vDir;
        void main() {
          vec3 dir = normalize(vDir);
          float h = dir.y;
          vec3 col = mix(uBottom, uTop, smoothstep(-0.02, 0.62, h));
          float sun = pow(max(dot(dir, uSunDir), 0.0), 420.0);
          float halo = pow(max(dot(dir, uSunDir), 0.0), 14.0) * 0.22;
          col += uSun * (sun * 2.4 + halo);
          float haze = smoothstep(0.16, -0.06, h);
          col = mix(col, uBottom * 1.04, haze * 0.55);
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
    this.sky = new THREE.Mesh(skyGeo, skyMat);
    this.sky.frustumCulled = false;
    this.sky.renderOrder = -10;
    scene.add(this.sky);

    // --- environment ------------------------------------------------------
    const env = this.assets.texture('sky');
    if (env) {
      env.mapping = THREE.EquirectangularReflectionMapping;
      env.colorSpace = THREE.SRGBColorSpace;
      scene.environment = env;
      scene.environmentIntensity = 0.55;
    }

    scene.fog = new THREE.Fog(0xa9bccf, 70, CONFIG.road.farDistance);

    // --- lights -----------------------------------------------------------
    this.hemi = new THREE.HemisphereLight(0xbcd7f5, 0x3c4038, 1.1);
    scene.add(this.hemi);
    this.sun = new THREE.DirectionalLight(0xfff3dd, 2.1);
    this.sun.castShadow = !!this.quality.shadows;
    this.sun.shadow.mapSize.set(this.quality.shadowMap, this.quality.shadowMap);
    const cam = this.sun.shadow.camera;
    cam.near = 1;
    cam.far = 260;
    cam.left = -64;
    cam.right = 64;
    cam.top = 64;
    cam.bottom = -64;
    this.sun.shadow.bias = -0.0006;
    this.sun.shadow.normalBias = 0.035;
    this.sun.target.position.set(0, 0, 0);
    scene.add(this.sun);
    scene.add(this.sun.target);

    this.fill = new THREE.DirectionalLight(0x9fc4ff, 0.28);
    this.fill.position.set(-40, 30, 60);
    scene.add(this.fill);

    // --- ground -----------------------------------------------------------
    this.ground = new THREE.Mesh(this.geometry.ground, this.materials.ground);
    this.ground.rotation.x = -Math.PI / 2;
    this.ground.receiveShadow = true;
    scene.add(this.ground);

    this.gateMaterials = new Map();

    this.ensureTiles(playerZ);
    this.update(playerZ, 0, 0);
  }

  setQuality(quality) {
    this.quality = quality;
    this.tileAhead = Math.ceil(quality.drawDistance / TILE_LENGTH) + 2;
    if (this.sun) {
      this.sun.castShadow = !!quality.shadows;
      this.sun.shadow.mapSize.set(quality.shadowMap, quality.shadowMap);
      if (this.sun.shadow.map) {
        this.sun.shadow.map.dispose();
        this.sun.shadow.map = null;
      }
    }
  }

  /* ------------------------------------------------------------------------ */
  /* Tiles                                                                    */
  /* ------------------------------------------------------------------------ */

  ensureTiles(playerZ) {
    const centre = Math.floor(playerZ / TILE_LENGTH);
    const min = centre - this.tileBehind;
    const max = centre + this.tileAhead;
    for (let i = min; i <= max; i += 1) {
      if (!this.tiles.has(i)) this.tiles.set(i, this.buildTile(i));
    }
    for (const [index, group] of this.tiles) {
      if (index < min - 1 || index > max + 1) {
        this.scene.remove(group);
        this.tiles.delete(index);
      }
    }
  }

  buildTile(index) {
    const group = new THREE.Group();
    group.position.z = index * TILE_LENGTH;
    group.userData.tileIndex = index;
    const rng = seededRandom((index * 2654435761) >>> 0);
    const centreZ = group.position.z + TILE_LENGTH / 2;
    const district = districtForZ(centreZ);

    // road surface
    const road = new THREE.Mesh(this.geometry.road, this.materials.road);
    road.rotation.x = -Math.PI / 2;
    road.receiveShadow = true;
    group.add(road);

    const decal = new THREE.Mesh(this.geometry.decal, this.materials.decal);
    decal.rotation.x = -Math.PI / 2;
    decal.position.y = 0.012;
    decal.receiveShadow = false;
    group.add(decal);

    for (const side of [-1, 1]) {
      const sidewalk = new THREE.Mesh(this.geometry.sidewalk, this.materials.sidewalk);
      sidewalk.position.set(side * (SIDEWALK_INNER + CONFIG.road.sidewalkWidth / 2), CURB_TOP / 2, TILE_LENGTH / 2);
      sidewalk.receiveShadow = true;
      sidewalk.castShadow = false;
      group.add(sidewalk);

      const curb = new THREE.Mesh(this.geometry.curb, this.materials.curb);
      curb.position.set(side * (SIDEWALK_INNER + 0.09), (CURB_TOP + 0.04) / 2, TILE_LENGTH / 2);
      curb.receiveShadow = true;
      group.add(curb);

      const grass = new THREE.Mesh(this.geometry.grass, this.materials.grass);
      grass.rotation.x = -Math.PI / 2;
      grass.position.set(side * (SIDEWALK_OUTER + CONFIG.road.grassWidth / 2), CURB_TOP, TILE_LENGTH / 2);
      grass.receiveShadow = true;
      group.add(grass);

      this.populateSide(group, side, rng, district, index);
    }

    this.scene.add(group);
    return group;
  }

  populateSide(group, side, rng, district, index) {
    const startZ = 0;
    const endZ = TILE_LENGTH;
    const baseY = CURB_TOP;

    // street lights at fixed offsets
    const lampModels = ['light-curved', 'light-square', 'lightPostModern'];
    for (const offset of [12, 42]) {
      const key = lampModels[(index * 2 + (offset === 42 ? 1 : 0) + (side > 0 ? 1 : 0)) % lampModels.length];
      // the lamp arm points along -Z, so rotate it to lean over the road
      const lamp = this.spawnModel(key, {
        x: side * (SIDEWALK_OUTER - 0.55),
        y: baseY,
        z: startZ + offset,
        rotY: side > 0 ? Math.PI / 2 : -Math.PI / 2,
        height: rand(8.2, 9.6),
        cast: true,
      });
      if (lamp) group.add(lamp);
    }

    // trees along the grass strip
    const treeCount = Math.round((district.trees || 2) * (this.quality.trees ? 1 : 0.35));
    const treeModels = ['tree_default', 'tree_oak', 'tree_detailed', 'tree-large', 'tree-pineTallA', 'tree_palm', 'tree-park-large'];
    if (treeCount > 0) {
      for (let i = 0; i < treeCount; i += 1) {
        const z = startZ + ((i + rng() * 0.8) / treeCount) * TILE_LENGTH;
        const key = pickFrom(treeModels, rng);
        const tree = this.spawnModel(key, {
          x: side * (SIDEWALK_OUTER + rand(1.0, CONFIG.road.grassWidth - 0.6)),
          y: baseY,
          z,
          rotY: rng() * Math.PI * 2,
          height: rand(5.5, 9.5),
          cast: this.quality.trees,
        });
        if (tree) group.add(tree);
      }
    }

    // buildings + far skyline
    this.populateBuildings(group, side, rng, district, index);

    // small props near the buildings
    if (rng() < 0.65) {
      const key = pickFrom(district.props, rng);
      const prop = this.spawnModel(key, {
        x: side * (GRASS_OUTER - rand(0.6, 2.4)),
        y: baseY,
        z: startZ + rand(6, TILE_LENGTH - 6),
        rotY: rng() * Math.PI * 2,
        height: this.propHeight(key) * rand(0.85, 1.15),
        cast: true,
      });
      if (prop) group.add(prop);
    }
    if (district.key === 'park' && rng() < 0.5) {
      const bench = this.spawnModel('detail-bench', {
        x: side * (SIDEWALK_OUTER - 1.1),
        y: baseY,
        z: startZ + rand(4, TILE_LENGTH - 4),
        rotY: rng() > 0.5 ? 0 : Math.PI,
        height: 1.05,
        cast: true,
      });
      if (bench) group.add(bench);
    }
  }

  propHeight(key) {
    const table = {
      'light-curved': 9,
      'light-square': 8.4,
      lightPostModern: 9,
      'detail-light-single': 4.6,
      'detail-light-double': 5,
      'detail-light-traffic': 5.4,
      'construction-cone': 0.8,
      'construction-barrier': 1.0,
      'sign-highway': 6.5,
      'sign-highway-wide': 7.2,
      'road-straight-barrier': 0.95,
      'detail-bench': 1.05,
      'detail-dumpster-closed': 1.4,
      'tree-large': 7.5,
      'tree-small': 4.5,
      'tree-shrub': 1.2,
      planter: 0.85,
      'tree-park-large': 8.5,
      'tree-park-pine-large': 10,
      tree_default: 8,
      tree_oak: 8.5,
      'tree-pineTallA': 11,
      'tree_palm': 9.5,
      tree_large: 8,
      plant_bush: 1.2,
      plant_bushLarge: 2.1,
      rock_largeA: 2.4,
      rock_smallA: 0.9,
      flagCheckers: 7,
      billboard: 8.5,
      'wall-fence': 1.4,
      'detail-awning': 3.4,
      'detail-awning-small': 3.2,
      'detail-overhang': 3.6,
      'chimney-large': 14,
      'chimney-medium': 11,
      'chimney-small': 7,
      'chimney-basic': 8,
      'detail-tank': 5.5,
      grandStandCovered: 7,
      overheadLights: 8.5,
      barrierWall: 1.1,
      'nature-sign': 1.4,
    };
    return table[key] || 4;
  }

  populateBuildings(group, side, rng, district, tileIndex) {
    const available = district.buildings.length ? district.buildings : [];
    let cursor = rand(0, 3);
    let placed = 0;
    const maxBuildings = district.key === 'park' ? 1 : 3;

    while (cursor < TILE_LENGTH - 6 && placed < maxBuildings) {
      const useTower = district.towers.length > 0 && rng() < 0.16 && placed < 2;
      const key = useTower ? pickFrom(district.towers, rng) : available.length ? pickFrom(available, rng) : null;
      if (!key) break;
      const entry = this.assets.model(key);
      if (!entry) break;
      const targetHeight = useTower ? rand(district.towerHeight[0], district.towerHeight[1]) : rand(district.height[0], district.height[1]);
      const maxFootprint = district.key === 'residential' ? 15 : 23;
      const uniform = Math.min(
        targetHeight / Math.max(0.0001, entry.size.y),
        maxFootprint / Math.max(entry.size.x, entry.size.z),
      );
      const footprintZ = entry.size.x * uniform;
      const footprintX = entry.size.z * uniform;
      const gap = rand(1.6, 6.5);
      if (cursor + footprintZ > TILE_LENGTH - 1) break;
      const z = cursor + footprintZ / 2;
      const x = side * (BUILDING_LINE + footprintX / 2 + rand(0, 2.6));
      const rotY = side > 0 ? -Math.PI / 2 : Math.PI / 2;
      const building = this.spawnModel(key, { x, y: CURB_TOP, z, rotY, height: targetHeight, cast: this.quality.shadows });
      if (building) {
        building.traverse((o) => {
          if (o.isMesh) o.receiveShadow = true;
        });
        group.add(building);

        // rooftop billboard
        if (rng() < 0.22 && targetHeight > 14) {
          const billboard = this.spawnModel('billboard', {
            x,
            y: CURB_TOP + targetHeight,
            z,
            rotY: side > 0 ? -Math.PI / 2 : Math.PI / 2,
            height: rand(6, 10),
            cast: false,
          });
          if (billboard) group.add(billboard);
        }
      }
      cursor += footprintZ + gap;
      placed += 1;
    }

    // far skyline block behind the street
    if (rng() < 0.85 && district.far.length) {
      const farKey = pickFrom(district.far, rng);
      const farHeight = rand(district.height[0] * 1.2, district.height[1] * 1.9);
      const far = this.spawnModel(farKey, {
        x: side * (BUILDING_LINE + rand(26, 62)),
        y: CURB_TOP,
        z: rand(4, TILE_LENGTH - 4),
        rotY: rng() * Math.PI * 2,
        height: farHeight,
        cast: false,
      });
      if (far) group.add(far);
    }
  }

  spawnModel(key, { x = 0, y = 0, z = 0, rotY = 0, height = 4, cast = true }) {
    const entry = this.assets.model(key);
    if (!entry) return null;
    const clone = this.assets.clone(key);
    if (!clone) return null;
    const s = height / Math.max(0.0001, entry.size.y);
    clone.scale.setScalar(s);
    clone.position.set(-entry.center.x * s, -entry.box.min.y * s, -entry.center.z * s);

    const group = new THREE.Group();
    group.add(clone);
    group.position.set(x, y, z);
    group.rotation.y = rotY;
    group.userData.footprint = { x: entry.size.x * s, y: entry.size.y * s, z: entry.size.z * s };
    setShadows(group, cast, true);
    return group;
  }

  /* ------------------------------------------------------------------------ */
  /* Checkpoint gates                                                         */
  /* ------------------------------------------------------------------------ */

  gateMaterial(accent) {
    if (this.gateMaterials.has(accent)) return this.gateMaterials.get(accent);
    const tex = makeSignTexture([`CHECKPOINT`, '+12 SEC'], { accent, bg: 'rgba(6,10,16,0.92)', fg: '#f2fbff' });
    const mat = new THREE.MeshBasicMaterial({ map: tex, toneMapped: false, side: THREE.DoubleSide });
    const glow = new THREE.MeshBasicMaterial({ color: new THREE.Color(accent), toneMapped: false });
    const entry = { banner: mat, glow };
    this.gateMaterials.set(accent, entry);
    return entry;
  }

  ensureGate(z, accent) {
    const key = Math.round(z);
    if (this.gates.has(key)) return this.gates.get(key);
    const mats = this.gateMaterial(accent);
    const group = new THREE.Group();
    group.position.z = z;

    for (const side of [-1, 1]) {
      const post = new THREE.Mesh(this.geometry.gatePost, this.materials.gatePost);
      post.position.set(side * (ROAD_TOTAL / 2 + 1.25), 3.7, 0);
      post.castShadow = true;
      group.add(post);
      const glow = new THREE.Mesh(this.geometry.gateGlow, mats.glow);
      glow.position.set(side * (ROAD_TOTAL / 2 + 1.0), 3.4, 0.02);
      group.add(glow);
    }

    const beam = new THREE.Mesh(this.geometry.gateBeam, mats.glow);
    beam.position.set(0, 7.55, 0);
    group.add(beam);

    const banner = new THREE.Mesh(this.geometry.gateBanner, mats.banner);
    banner.position.set(0, 6.35, 0.24);
    group.add(banner);

    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(ROAD_TOTAL, 0.55),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(accent), transparent: true, opacity: 0.55, toneMapped: false }),
    );
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = 0.03;
    group.add(ground);

    this.scene.add(group);
    this.gates.set(key, group);
    return group;
  }

  /* ------------------------------------------------------------------------ */
  /* District signs                                                           */
  /* ------------------------------------------------------------------------ */

  ensureDistrictSign(z, district) {
    const key = Math.round(z);
    if (this.districtSigns.has(key)) return;
    const tex = makeSignTexture([district.en, district.name], { accent: district.accent, bg: 'rgba(8,12,18,0.94)' });
    const mat = new THREE.MeshBasicMaterial({ map: tex, toneMapped: false, side: THREE.DoubleSide });
    const group = new THREE.Group();
    group.position.z = z;
    for (const side of [-1, 1]) {
      const post = new THREE.Mesh(this.geometry.gatePost, this.materials.gatePost);
      post.scale.set(0.6, 0.78, 0.6);
      post.position.set(side * (ROAD_TOTAL / 2 + 1.3), 2.9, 0);
      group.add(post);
      const sign = new THREE.Mesh(new THREE.PlaneGeometry(5.4, 1.9), mat);
      sign.position.set(side * (ROAD_TOTAL / 2 + 1.3), 5.3, 0);
      sign.rotation.y = side > 0 ? -Math.PI / 2.2 : Math.PI / 2.2;
      group.add(sign);
    }
    this.scene.add(group);
    this.districtSigns.set(key, group);
  }

  /* ------------------------------------------------------------------------ */
  /* Frame update                                                             */
  /* ------------------------------------------------------------------------ */

  update(playerZ, dt, time) {
    this.time = time;
    this.ensureTiles(playerZ);

    // checkpoints and district signs live just ahead of the player
    const every = CONFIG.gameplay.checkpointEvery;
    const firstGate = Math.max(1, Math.ceil((playerZ - 60) / every));
    const lastGate = Math.floor((playerZ + 760) / every);
    for (let n = firstGate; n <= lastGate; n += 1) {
      const z = n * every;
      this.ensureGate(z, districtForZ(z).accent);
    }
    const districtIdx = Math.max(0, Math.floor(playerZ / DISTRICT_LENGTH));
    for (const i of [districtIdx, districtIdx + 1]) {
      const z = i * DISTRICT_LENGTH;
      if (z > playerZ - 60 && z < playerZ + 700) this.ensureDistrictSign(z, DISTRICTS[i % DISTRICTS.length]);
    }

    // prune gates / signs that are far behind
    for (const [key, group] of this.gates) {
      if (group.position.z < playerZ - 160 || group.position.z > playerZ + 2600) {
        this.scene.remove(group);
        this.gates.delete(key);
      }
    }
    for (const [key, group] of this.districtSigns) {
      if (group.position.z < playerZ - 160 || group.position.z > playerZ + 2600) {
        this.scene.remove(group);
        this.districtSigns.delete(key);
      }
    }

    // ground follows in coarse steps so the texture never runs out
    const step = 240;
    this.ground.position.set(0, -0.06, Math.round(playerZ / step) * step);
    this.sky.position.set(0, 0, playerZ);

    // sun follows the player
    if (this.sun) {
      this.sun.position.set(this.sunDir.x * 120, this.sunDir.y * 120, playerZ + this.sunDir.z * 120);
      this.sun.target.position.set(0, 0, playerZ);
      this.sun.target.updateMatrixWorld();
    }
    if (this.fill) this.fill.position.set(-60, 40, playerZ + 40);
    if (this.hemi) this.hemi.position.set(0, 30, playerZ);

    // smooth district palette
    const blend = districtBlend(playerZ);
    const a = DISTRICTS[blend.from % DISTRICTS.length];
    const b = DISTRICTS[blend.to % DISTRICTS.length];
    const t = clamp01(blend.t);
    this.colorA.setHex(a.fog);
    this.colorB.setHex(b.fog);
    if (this.scene.fog) this.scene.fog.color.lerpColors(this.colorA, this.colorB, t);
    this.colorA.setHex(a.sky[0]);
    this.colorB.setHex(b.sky[0]);
    this.skyUniforms.uTop.value.lerpColors(this.colorA, this.colorB, t);
    this.colorA.setHex(a.sky[1]);
    this.colorB.setHex(b.sky[1]);
    this.skyUniforms.uBottom.value.lerpColors(this.colorA, this.colorB, t);
    this.colorA.setHex(a.sun);
    this.colorB.setHex(b.sun);
    if (this.sun) this.sun.color.lerpColors(this.colorA, this.colorB, t);
    this.colorA.setHex(a.ambient);
    this.colorB.setHex(b.ambient);
    if (this.hemi) this.hemi.color.lerpColors(this.colorA, this.colorB, t);
    if (this.scene.fog) {
      this.scene.fog.near = 70;
      this.scene.fog.far = CONFIG.road.farDistance;
    }

    this.skyUniforms.uTime.value = time;
  }

  dispose() {
    for (const group of this.tiles.values()) this.scene.remove(group);
    this.tiles.clear();
    for (const group of this.gates.values()) this.scene.remove(group);
    this.gates.clear();
    for (const group of this.districtSigns.values()) this.scene.remove(group);
    this.districtSigns.clear();
    for (const g of Object.values(this.geometry)) g.dispose?.();
    for (const m of Object.values(this.materials)) {
      if (m.map) m.map.dispose();
      m.dispose?.();
    }
    this.sky?.geometry.dispose();
    this.sky?.material.dispose();
  }
}
