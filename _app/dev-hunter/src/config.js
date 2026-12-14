// Dev Hunter 3D — configuration, asset catalogue and district data.
// Served as a static ES module from /app/dev-hunter/src/config.js.
// Units: metres and seconds unless stated otherwise.

export const CONFIG = {
  road: {
    lanes: 4,
    laneWidth: 3.55,
    shoulder: 0.7,
    tileLength: 60,
    sidewalkWidth: 3.2,
    grassWidth: 7.0,
    curbHeight: 0.18,
    farDistance: 520,
  },
  player: {
    startSpeed: 16,
    cruiseSpeed: 50,
    // Full-throttle top speed (drag up / W / stick up). Boost button goes beyond it.
    maxSpeed: 57,
    boostSpeed: 79,
    accel: 13,
    boostAccel: 21,
    brake: 34,
    coast: 3.4,
    steerRate: 26,
    steerDamping: 6.5,
    maxLateral: 9.5,
    offroadLimit: 10.6,
    invuln: 1.4,
    maxHp: 100,
    respawnBlink: 5.5,
  },
  gameplay: {
    startTime: 45,
    checkpointEvery: 500,
    checkpointTime: 12,
    checkpointScore: 800,
    checkpointRepair: 10,
    comboWindow: 5,
    comboMax: 8,
    nearMissGap: 1.5,
    nearMissScore: 90,
    nearMissBoost: 9,
    chipScore: 130,
    chipBoost: 14,
    repairHp: 30,
    boostDrain: 34,
    boostRegen: 2.2,
    scorePerMetre: 1.1,
    pickupSpacing: 150,
    offroadDps: 15,
    maxPickups: 14,
    // Rotating run missions: complete one, get the next (loop depth).
    missionTime: 6,
    missionScore: 1200,
    missionBoost: 25,
    // Checkpoint bonuses: crossing fast (FLOW) or crash-free (CLEAN).
    flowSpeed: 62,
    flowTime: 4,
    flowScore: 600,
    cleanScore: 500,
    // HEAT rises one level per checkpoint: denser traffic, more lane
    // changes, and a growing distance-score multiplier.
    heatPerGate: 1,
    heatScorePerGate: 0.05,
  },
  traffic: {
    spawnMin: 150,
    spawnMax: 400,
    despawnBehind: 110,
    despawnAhead: 640,
    minGap: 26,
    countStart: 12,
    countMax: 26,
    countPerKm: 2.4,
  },
  camera: {
    back: 9.4,
    height: 3.9,
    lookAhead: 14,
    fov: 62,
    boostFov: 78,
    damping: 6.5,
  },
  quality: {
    high: { pixelRatio: 2, shadows: true, shadowMap: 2048, bloom: true, speedFx: true, trees: true, drawDistance: 520 },
    medium: { pixelRatio: 1.5, shadows: true, shadowMap: 1024, bloom: true, speedFx: true, trees: true, drawDistance: 420 },
    low: { pixelRatio: 1, shadows: false, shadowMap: 512, bloom: false, speedFx: true, trees: false, drawDistance: 320 },
  },
  storageKey: 'devhunter.best.v2',
  musicEnabled: false,
};

export const ROAD_HALF = (CONFIG.road.lanes * CONFIG.road.laneWidth) / 2;
export const LANE_X = Array.from(
  { length: CONFIG.road.lanes },
  (_, i) => -ROAD_HALF + CONFIG.road.laneWidth * (i + 0.5),
);
export const ROAD_TOTAL = CONFIG.road.lanes * CONFIG.road.laneWidth;
export const SIDEWALK_INNER = ROAD_HALF + CONFIG.road.shoulder;
export const SIDEWALK_OUTER = SIDEWALK_INNER + CONFIG.road.sidewalkWidth;
export const GRASS_OUTER = SIDEWALK_OUTER + CONFIG.road.grassWidth;
export const BUILDING_LINE = GRASS_OUTER + 2.4;
export const TILE_LENGTH = CONFIG.road.tileLength;
export const CURB_TOP = CONFIG.road.curbHeight;

/* -------------------------------------------------------------------------- */
/* Asset catalogue                                                            */
/* -------------------------------------------------------------------------- */

export const MODELS = {
  cars: {
    ambulance: 'car/ambulance.glb',
    delivery: 'car/delivery.glb',
    'delivery-flat': 'car/delivery-flat.glb',
    firetruck: 'car/firetruck.glb',
    'garbage-truck': 'car/garbage-truck.glb',
    'hatchback-sports': 'car/hatchback-sports.glb',
    police: 'car/police.glb',
    race: 'car/race.glb',
    'race-future': 'car/race-future.glb',
    sedan: 'car/sedan.glb',
    'sedan-sports': 'car/sedan-sports.glb',
    suv: 'car/suv.glb',
    'suv-luxury': 'car/suv-luxury.glb',
    taxi: 'car/taxi.glb',
    truck: 'car/truck.glb',
    'truck-flat': 'car/truck-flat.glb',
    van: 'car/van.glb',
  },
  buildings: {
    'building-a': 'city-commercial/building-a.glb',
    'building-b': 'city-commercial/building-b.glb',
    'building-c': 'city-commercial/building-c.glb',
    'building-d': 'city-commercial/building-d.glb',
    'building-e': 'city-commercial/building-e.glb',
    'building-f': 'city-commercial/building-f.glb',
    'building-g': 'city-commercial/building-g.glb',
    'building-h': 'city-commercial/building-h.glb',
    'building-i': 'city-commercial/building-i.glb',
    'building-skyscraper-a': 'city-commercial/building-skyscraper-a.glb',
    'building-skyscraper-b': 'city-commercial/building-skyscraper-b.glb',
    'building-skyscraper-c': 'city-commercial/building-skyscraper-c.glb',
    'building-skyscraper-d': 'city-commercial/building-skyscraper-d.glb',
    'building-skyscraper-e': 'city-commercial/building-skyscraper-e.glb',
    'low-detail-building-a': 'city-commercial/low-detail-building-a.glb',
    'low-detail-building-c': 'city-commercial/low-detail-building-c.glb',
    'low-detail-building-d': 'city-commercial/low-detail-building-d.glb',
    'low-detail-building-h': 'city-commercial/low-detail-building-h.glb',
    'low-detail-building-j': 'city-commercial/low-detail-building-j.glb',
    'low-detail-building-wide-b': 'city-commercial/low-detail-building-wide-b.glb',
    'building-type-a': 'city-suburban/building-type-a.glb',
    'building-type-b': 'city-suburban/building-type-b.glb',
    'building-type-d': 'city-suburban/building-type-d.glb',
    'building-type-e': 'city-suburban/building-type-e.glb',
    'building-type-f': 'city-suburban/building-type-f.glb',
    'building-type-h': 'city-suburban/building-type-h.glb',
    'building-type-j': 'city-suburban/building-type-j.glb',
    'building-type-l': 'city-suburban/building-type-l.glb',
    'building-type-n': 'city-suburban/building-type-n.glb',
    'building-type-o': 'city-suburban/building-type-o.glb',
    'building-type-q': 'city-suburban/building-type-q.glb',
    'building-type-t': 'city-suburban/building-type-t.glb',
    'industrial-a': 'city-industrial/building-a.glb',
    'industrial-b': 'city-industrial/building-b.glb',
    'industrial-c': 'city-industrial/building-c.glb',
    'industrial-e': 'city-industrial/building-e.glb',
    'industrial-g': 'city-industrial/building-g.glb',
    'industrial-h': 'city-industrial/building-h.glb',
    'industrial-i': 'city-industrial/building-i.glb',
    'industrial-k': 'city-industrial/building-k.glb',
    'industrial-l': 'city-industrial/building-l.glb',
    'industrial-m': 'city-industrial/building-m.glb',
    'industrial-n': 'city-industrial/building-n.glb',
    'industrial-o': 'city-industrial/building-o.glb',
    'industrial-p': 'city-industrial/building-p.glb',
    'industrial-s': 'city-industrial/building-s.glb',
    'industrial-t': 'city-industrial/building-t.glb',
  },
  props: {
    'light-curved': 'city-roads/light-curved.glb',
    'light-square': 'city-roads/light-square.glb',
    'construction-cone': 'city-roads/construction-cone.glb',
    'construction-barrier': 'city-roads/construction-barrier.glb',
    'sign-highway': 'city-roads/sign-highway.glb',
    'sign-highway-wide': 'city-roads/sign-highway-wide.glb',
    'road-straight-barrier': 'city-roads/road-straight-barrier.glb',
    'detail-light-single': 'retro-urban/detail-light-single.glb',
    'detail-light-double': 'retro-urban/detail-light-double.glb',
    'detail-light-traffic': 'retro-urban/detail-light-traffic.glb',
    'detail-bench': 'retro-urban/detail-bench.glb',
    'detail-dumpster-closed': 'retro-urban/detail-dumpster-closed.glb',
    'tree-park-large': 'retro-urban/tree-park-large.glb',
    'tree-park-pine-large': 'retro-urban/tree-park-pine-large.glb',
    'tree-shrub': 'retro-urban/tree-shrub.glb',
    'wall-fence': 'retro-urban/wall-fence.glb',
    'detail-awning-small': 'retro-urban/detail-awning-small.glb',
    tree_default: 'nature/tree_default.glb',
    tree_detailed: 'nature/tree_detailed.glb',
    tree_oak: 'nature/tree_oak.glb',
    tree_pineTallA: 'nature/tree_pineTallA.glb',
    tree_palm: 'nature/tree_palm.glb',
    plant_bush: 'nature/plant_bush.glb',
    plant_bushLarge: 'nature/plant_bushLarge.glb',
    rock_largeA: 'nature/rock_largeA.glb',
    rock_smallA: 'nature/rock_smallA.glb',
    grass_large: 'nature/grass_large.glb',
    billboard: 'racing/billboard.glb',
    flagCheckers: 'racing/flagCheckers.glb',
    lightPostModern: 'racing/lightPostModern.glb',
    overheadLights: 'racing/overheadLights.glb',
    grandStandCovered: 'racing/grandStandCovered.glb',
    barrierWall: 'racing/barrierWall.glb',
    'tree-large': 'city-suburban/tree-large.glb',
    'tree-small': 'city-suburban/tree-small.glb',
    planter: 'city-suburban/planter.glb',
    'detail-awning': 'city-commercial/detail-awning.glb',
    'detail-overhang': 'city-commercial/detail-overhang.glb',
    'chimney-basic': 'city-industrial/chimney-basic.glb',
    'chimney-large': 'city-industrial/chimney-large.glb',
    'chimney-medium': 'city-industrial/chimney-medium.glb',
    'chimney-small': 'city-industrial/chimney-small.glb',
    'detail-tank': 'city-industrial/detail-tank.glb',
  },
};

export const TEXTURES = {
  sky: 'textures/sky.jpg',
  asphalt: 'textures/asphalt_diff.jpg',
  asphaltNormal: 'textures/asphalt_normal.jpg',
  asphaltRough: 'textures/asphalt_rough.jpg',
  concrete: 'textures/concrete_diff.jpg',
  concreteNormal: 'textures/concrete_normal.jpg',
  grass: 'textures/grass_diff.jpg',
  grassNormal: 'textures/grass_normal.jpg',
};

/** Target footprint per car, in metres. Heights follow the model proportions. */
export const CAR_SIZES = {
  ambulance: { w: 2.15, l: 5.2 },
  delivery: { w: 2.2, l: 5.6 },
  'delivery-flat': { w: 2.2, l: 5.6 },
  firetruck: { w: 2.4, l: 7.2 },
  'garbage-truck': { w: 2.4, l: 7.0 },
  'hatchback-sports': { w: 1.95, l: 4.05 },
  police: { w: 2.0, l: 4.6 },
  race: { w: 2.05, l: 4.5 },
  'race-future': { w: 2.1, l: 4.6 },
  sedan: { w: 2.0, l: 4.5 },
  'sedan-sports': { w: 2.0, l: 4.55 },
  suv: { w: 2.1, l: 4.7 },
  'suv-luxury': { w: 2.15, l: 4.85 },
  taxi: { w: 2.0, l: 4.5 },
  truck: { w: 2.35, l: 6.0 },
  'truck-flat': { w: 2.35, l: 6.4 },
  van: { w: 2.15, l: 5.0 },
};

export const TRAFFIC_TYPES = [
  { key: 'sedan', weight: 18, speed: [27, 38] },
  { key: 'sedan-sports', weight: 7, speed: [29, 41] },
  { key: 'hatchback-sports', weight: 7, speed: [28, 40] },
  { key: 'suv', weight: 14, speed: [25, 35] },
  { key: 'suv-luxury', weight: 6, speed: [26, 37] },
  { key: 'taxi', weight: 10, speed: [27, 39] },
  { key: 'van', weight: 9, speed: [22, 32] },
  { key: 'delivery', weight: 6, speed: [21, 30] },
  { key: 'truck', weight: 6, speed: [20, 29] },
  { key: 'truck-flat', weight: 4, speed: [19, 28] },
  { key: 'garbage-truck', weight: 2, speed: [17, 24] },
  { key: 'police', weight: 3, speed: [30, 43] },
  { key: 'ambulance', weight: 2, speed: [28, 40] },
  { key: 'firetruck', weight: 1, speed: [22, 30] },
  { key: 'race-future', weight: 2, speed: [33, 46] },
];

/** Rotating run objectives. `target` is in metres/sec for speed, metres for distance. */
export const MISSIONS = [
  { key: 'nearMiss', label: 'NEAR MISS', target: 3 },
  { key: 'chips', label: 'DATA CHIPS', target: 6 },
  { key: 'speed', label: 'TOP SPEED', target: 64 },
  { key: 'distance', label: 'DRIVE', target: 700 },
  { key: 'combo', label: 'COMBO', target: 5 },
];

export function weightedTraffic(random) {
  const total = TRAFFIC_TYPES.reduce((n, c) => n + c.weight, 0);
  let r = random() * total;
  for (const c of TRAFFIC_TYPES) {
    r -= c.weight;
    if (r <= 0) return c;
  }
  return TRAFFIC_TYPES[0];
}

/* -------------------------------------------------------------------------- */
/* Player garage                                                              */
/* -------------------------------------------------------------------------- */

export const CAR_CATALOG = [
  {
    key: 'sedan-sports',
    name: 'AERO SEDAN',
    han: '에어로 세단',
    tag: 'BALANCED',
    desc: '가장 다루기 쉬운 밸런스형 머신.',
    stat: [3, 3, 3],
    accent: '#5ee7ff',
    grips: 1.0,
  },
  {
    key: 'race',
    name: 'TRACK R',
    han: '트랙 R',
    tag: 'GRIP',
    desc: '코너링과 가속의 균형이 뛰어난 트랙 머신.',
    stat: [4, 3, 3],
    accent: '#ffd15c',
    grips: 1.08,
  },
  {
    key: 'race-future',
    name: 'NOVA X',
    han: '노바 X',
    tag: 'SPEED',
    desc: '최고 속도에 특화된 미래형 하이퍼카.',
    stat: [5, 4, 2],
    accent: '#b78bff',
    grips: 0.92,
  },
  {
    key: 'suv-luxury',
    name: 'LUX SUV',
    han: '럭스 SUV',
    tag: 'STABLE',
    desc: '무거운 차체로 안정적인 주행이 가능한 SUV.',
    stat: [2, 3, 5],
    accent: '#7dffb0',
    grips: 1.16,
  },
];

export const PLAYER_KEYS = CAR_CATALOG.map((c) => c.key);

/* -------------------------------------------------------------------------- */
/* Districts                                                                  */
/* -------------------------------------------------------------------------- */

export const DISTRICTS = [
  {
    key: 'downtown',
    name: '다운타운',
    en: 'DOWNTOWN',
    buildings: [
      'building-a', 'building-b', 'building-c', 'building-d', 'building-e',
      'building-f', 'building-g', 'building-h', 'building-i',
    ],
    towers: ['building-skyscraper-a', 'building-skyscraper-b', 'building-skyscraper-c', 'building-skyscraper-d', 'building-skyscraper-e'],
    far: ['low-detail-building-a', 'low-detail-building-c', 'low-detail-building-d', 'low-detail-building-h', 'low-detail-building-j', 'low-detail-building-wide-b'],
    height: [16, 34],
    towerHeight: [58, 104],
    density: 0.95,
    trees: 2,
    accent: '#5ee7ff',
    fog: 0x9db4cc,
    sky: [0x2f6fb5, 0xbfd8ef],
    sun: 0xfff2dd,
    ambient: 0x5a7ea8,
    props: ['detail-awning', 'detail-overhang', 'billboard', 'detail-light-single', 'detail-dumpster-closed', 'planter'],
  },
  {
    key: 'residential',
    name: '주거지구',
    en: 'RESIDENTIAL',
    buildings: [
      'building-type-a', 'building-type-b', 'building-type-d', 'building-type-e',
      'building-type-f', 'building-type-h', 'building-type-j', 'building-type-l',
      'building-type-n', 'building-type-o', 'building-type-q', 'building-type-t',
    ],
    towers: ['building-type-t', 'building-type-e'],
    far: ['low-detail-building-c', 'low-detail-building-d', 'low-detail-building-h', 'low-detail-building-wide-b'],
    height: [8, 18],
    towerHeight: [19, 30],
    density: 0.8,
    trees: 5,
    accent: '#ffd36b',
    fog: 0xb8c8bd,
    sky: [0x3d7fb0, 0xd8e4d8],
    sun: 0xffeccd,
    ambient: 0x6a8570,
    props: ['tree-large', 'tree-small', 'planter', 'wall-fence', 'detail-light-single', 'detail-bench', 'detail-dumpster-closed'],
  },
  {
    key: 'industrial',
    name: '산업단지',
    en: 'INDUSTRIAL',
    buildings: [
      'industrial-a', 'industrial-b', 'industrial-c', 'industrial-e', 'industrial-g',
      'industrial-h', 'industrial-i', 'industrial-k', 'industrial-l', 'industrial-m',
      'industrial-n', 'industrial-o', 'industrial-p', 'industrial-s', 'industrial-t',
    ],
    towers: ['industrial-l', 'industrial-t'],
    far: ['low-detail-building-a', 'low-detail-building-d', 'low-detail-building-j'],
    height: [11, 26],
    towerHeight: [28, 44],
    density: 0.72,
    trees: 1,
    accent: '#ff9d5c',
    fog: 0xaba393,
    sky: [0x4a5a68, 0xd6c2a2],
    sun: 0xffd7a3,
    ambient: 0x6d5f4c,
    props: ['construction-cone', 'construction-barrier', 'road-straight-barrier', 'detail-dumpster-closed', 'chimney-large', 'chimney-medium', 'chimney-small', 'detail-tank', 'detail-light-traffic'],
  },
  {
    key: 'park',
    name: '센트럴 파크',
    en: 'CENTRAL PARK',
    buildings: [],
    towers: [],
    far: ['low-detail-building-a', 'low-detail-building-h', 'low-detail-building-wide-b'],
    height: [10, 18],
    towerHeight: [20, 30],
    density: 0.12,
    trees: 10,
    accent: '#7dffb0',
    fog: 0xaccbb2,
    sky: [0x3b87bf, 0xcfe6cd],
    sun: 0xfff6dc,
    ambient: 0x6f9a72,
    props: ['tree-park-large', 'tree-park-pine-large', 'tree-shrub', 'detail-bench', 'planter', 'rock_largeA', 'rock_smallA', 'flagCheckers'],
  },
  {
    key: 'market',
    name: '네온 마켓',
    en: 'NEON MARKET',
    buildings: [
      'building-a', 'building-c', 'building-d', 'building-e', 'building-g',
      'building-type-b', 'building-type-d', 'building-type-f', 'building-type-j',
    ],
    towers: ['building-skyscraper-b', 'building-skyscraper-e'],
    far: ['low-detail-building-a', 'low-detail-building-c', 'low-detail-building-wide-b'],
    height: [10, 22],
    towerHeight: [32, 56],
    density: 1.0,
    trees: 2,
    accent: '#ff6bd6',
    fog: 0xb5a4cc,
    sky: [0x2f4f8f, 0xd8b7d8],
    sun: 0xffd6ef,
    ambient: 0x5b4a78,
    props: ['detail-awning-small', 'detail-awning', 'billboard', 'detail-light-double', 'detail-light-traffic', 'detail-dumpster-closed', 'planter', 'flagCheckers'],
  },
];

export const DISTRICT_LENGTH = 720;

export function districtIndexForZ(z) {
  return Math.max(0, Math.floor(Math.max(0, z) / DISTRICT_LENGTH));
}

export function districtForZ(z) {
  return DISTRICTS[districtIndexForZ(z) % DISTRICTS.length];
}

/** Blend factor (0..1) across a district boundary, used for smooth sky/fog changes. */
export function districtBlend(z) {
  const local = Math.max(0, z) % DISTRICT_LENGTH;
  const fade = 70;
  if (local < fade) {
    const t = local / fade + 0.5;
    return { from: (districtIndexForZ(z) - 1 + DISTRICTS.length) % DISTRICTS.length, to: districtIndexForZ(z) % DISTRICTS.length, t: Math.min(1, t) };
  }
  if (local > DISTRICT_LENGTH - fade) {
    const t = (local - (DISTRICT_LENGTH - fade)) / fade / 2;
    return { from: districtIndexForZ(z) % DISTRICTS.length, to: (districtIndexForZ(z) + 1) % DISTRICTS.length, t };
  }
  return { from: districtIndexForZ(z) % DISTRICTS.length, to: districtIndexForZ(z) % DISTRICTS.length, t: 0 };
}

export const SHOP_WORDS_A = ['한빛', '서울', '미래', '청춘', '한강', '드림', '스마일', '프렌즈', '스타', '네온', '코드', '데이터', '픽셀', '바이트'];
export const SHOP_WORDS_B = ['CAFE', 'MART', 'LAB', 'STORE', 'PLAZA', 'WORKS', 'STUDIO', 'MARKET', 'BAR', 'SHOP', 'TECH', 'CLOUD', 'HUB', 'ZONE'];
export const BILLBOARD_WORDS = [
  'HACK THE CITY', 'BOOST YOUR CODE', 'DEV HUNTER', 'NEON DISTRICT', 'STAY WIRED', 'DEPLOY OR DIE',
  'COMPILE & DRIVE', 'NIGHT SHIFT', 'SHIP IT', 'NO BUGS', 'REACT FAST', 'OPEN SOURCE',
];
