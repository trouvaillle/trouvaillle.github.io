import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { mulberry32 } from '../game/rng';

type ShapeKind = 'torus' | 'knot' | 'icosa' | 'octa' | 'box';

interface ShapeDef {
  kind: ShapeKind;
  color: number;
  emissive: number;
  nx: number;
  ny: number;
  z: number;
  scale: number;
  spinX: number;
  spinY: number;
  floatAmp: number;
  floatSpeed: number;
  phase: number;
  wireframe?: boolean;
  opacity?: number;
}

interface ShapeRuntime {
  mesh: THREE.Mesh;
  def: ShapeDef;
  baseX: number;
  baseY: number;
}

interface CubeData {
  nx: number;
  ny: number;
  z: number;
  baseX: number;
  baseY: number;
  floatAmp: number;
  floatSpeed: number;
  phase: number;
  rotX: number;
  rotY: number;
  rotZ: number;
  spinX: number;
  spinY: number;
  spinZ: number;
  scale: number;
}

interface StarData {
  nx: number;
  ny: number;
  z: number;
}

const SHAPE_DEFS: ShapeDef[] = [
  {
    kind: 'torus',
    color: 0x62e8ff,
    emissive: 0x0b3f57,
    nx: -0.88,
    ny: 0.58,
    z: -2.8,
    scale: 1.0,
    spinX: 0.2,
    spinY: 0.3,
    floatAmp: 0.35,
    floatSpeed: 0.45,
    phase: 0.2,
  },
  {
    kind: 'knot',
    color: 0x9b7bff,
    emissive: 0x24155e,
    nx: 0.9,
    ny: 0.12,
    z: -4.2,
    scale: 0.95,
    spinX: 0.14,
    spinY: 0.24,
    floatAmp: 0.28,
    floatSpeed: 0.38,
    phase: 1.7,
  },
  {
    kind: 'icosa',
    color: 0xff6ec7,
    emissive: 0x5a1642,
    nx: 0.72,
    ny: 0.84,
    z: -6,
    scale: 1.05,
    spinX: 0.12,
    spinY: 0.18,
    floatAmp: 0.3,
    floatSpeed: 0.3,
    phase: 3.1,
  },
  {
    kind: 'octa',
    color: 0x5ef2c0,
    emissive: 0x0b4a3e,
    nx: -0.8,
    ny: -0.68,
    z: -5,
    scale: 0.95,
    spinX: 0.18,
    spinY: 0.26,
    floatAmp: 0.26,
    floatSpeed: 0.5,
    phase: 4.4,
  },
  {
    kind: 'box',
    color: 0x5b8cff,
    emissive: 0x14245c,
    nx: 0.8,
    ny: -0.74,
    z: -3.2,
    scale: 0.9,
    spinX: 0.22,
    spinY: 0.32,
    floatAmp: 0.32,
    floatSpeed: 0.42,
    phase: 5.3,
  },
  {
    kind: 'icosa',
    color: 0x9ad8ff,
    emissive: 0x000000,
    nx: -0.42,
    ny: 0.86,
    z: -5.5,
    scale: 0.72,
    spinX: 0.2,
    spinY: 0.28,
    floatAmp: 0.22,
    floatSpeed: 0.36,
    phase: 2.4,
    wireframe: true,
    opacity: 0.42,
  },
  {
    kind: 'torus',
    color: 0xffd166,
    emissive: 0x4a3207,
    nx: 0.56,
    ny: -0.56,
    z: -8,
    scale: 0.52,
    spinX: 0.24,
    spinY: 0.2,
    floatAmp: 0.3,
    floatSpeed: 0.34,
    phase: 0.9,
  },
];

const CUBE_COUNT = 26;
const STAR_COUNT = 170;
const CUBE_PALETTE = [0x62e8ff, 0x9b7bff, 0xff6ec7, 0x5ef2c0, 0xffd166, 0x5b8cff];

function createGeometry(kind: ShapeKind): THREE.BufferGeometry {
  switch (kind) {
    case 'torus':
      return new THREE.TorusGeometry(1.25, 0.42, 28, 88);
    case 'knot':
      return new THREE.TorusKnotGeometry(0.8, 0.26, 112, 18);
    case 'icosa':
      return new THREE.IcosahedronGeometry(1.1, 0);
    case 'octa':
      return new THREE.OctahedronGeometry(1.15, 0);
    case 'box':
      return new THREE.BoxGeometry(1.42, 1.42, 1.42);
    default:
      return new THREE.BoxGeometry(1, 1, 1);
  }
}

function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/**
 * Fixed, full-viewport Three.js backdrop: floating neon solids and tiny cubes
 * with gentle pointer parallax. It mounts lazily and silently does nothing when
 * WebGL is unavailable or reduced motion is requested.
 */
export default function ThreeBackground() {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || prefersReducedMotion()) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        canvas,
        alpha: true,
        antialias: true,
        powerPreference: 'high-performance',
      });
    } catch {
      return;
    }

    renderer.setClearColor(0x000000, 0);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.06;

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(48, 1, 0.1, 90);
    camera.position.set(0, 0, 12);

    scene.add(new THREE.AmbientLight(0x8ea2ff, 0.7));
    const keyLight = new THREE.DirectionalLight(0xffffff, 2.1);
    keyLight.position.set(5, 7, 8);
    scene.add(keyLight);
    const fillLight = new THREE.DirectionalLight(0x7f8cff, 0.9);
    fillLight.position.set(-6, -4, 4);
    scene.add(fillLight);
    const pinkLight = new THREE.PointLight(0xff6ec7, 80, 42, 2);
    pinkLight.position.set(-7, 3, 4);
    scene.add(pinkLight);
    const cyanLight = new THREE.PointLight(0x62e8ff, 80, 42, 2);
    cyanLight.position.set(7, -2, 4);
    scene.add(cyanLight);

    const shapes: ShapeRuntime[] = SHAPE_DEFS.map((def) => {
      const wireframe = def.wireframe === true;
      const geometry = createGeometry(def.kind);
      const material = wireframe
        ? new THREE.MeshStandardMaterial({
            color: def.color,
            emissive: def.emissive,
            metalness: 0.1,
            roughness: 0.6,
            wireframe: true,
            transparent: true,
            opacity: def.opacity ?? 0.4,
          })
        : new THREE.MeshStandardMaterial({
            color: def.color,
            emissive: def.emissive,
            emissiveIntensity: 0.55,
            metalness: 0.45,
            roughness: 0.22,
            flatShading: def.kind === 'icosa' || def.kind === 'octa',
          });
      const mesh = new THREE.Mesh(geometry, material);
      mesh.position.set(0, 0, def.z);
      scene.add(mesh);
      return { mesh, def, baseX: 0, baseY: 0 };
    });

    // Small floating cubes in one instanced draw call.
    const rng = mulberry32(20261216);
    const cubeGeometry = new THREE.BoxGeometry(1, 1, 1);
    const cubeMaterial = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      metalness: 0.35,
      roughness: 0.28,
      emissive: 0x101830,
      emissiveIntensity: 0.6,
    });
    const cubeMesh = new THREE.InstancedMesh(cubeGeometry, cubeMaterial, CUBE_COUNT);
    cubeMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    const cubes: CubeData[] = [];
    const dummy = new THREE.Object3D();
    const color = new THREE.Color();

    for (let index = 0; index < CUBE_COUNT; index += 1) {
      // Bias cubes toward the edges so the board area stays calm.
      const angle = rng() * Math.PI * 2;
      const radius = 0.55 + rng() * 0.55;
      const nx = Math.max(-1.05, Math.min(1.05, Math.cos(angle) * radius));
      const ny = Math.max(-1.05, Math.min(1.05, Math.sin(angle) * radius));
      cubes.push({
        nx,
        ny,
        z: -7 + rng() * 6.6,
        baseX: 0,
        baseY: 0,
        floatAmp: 0.1 + rng() * 0.24,
        floatSpeed: 0.25 + rng() * 0.4,
        phase: rng() * Math.PI * 2,
        rotX: rng() * Math.PI * 2,
        rotY: rng() * Math.PI * 2,
        rotZ: rng() * Math.PI * 2,
        spinX: (rng() - 0.5) * 0.9,
        spinY: (rng() - 0.5) * 0.9,
        spinZ: (rng() - 0.5) * 0.7,
        scale: 0.14 + rng() * 0.2,
      });
      color.setHex(CUBE_PALETTE[index % CUBE_PALETTE.length]);
      cubeMesh.setColorAt(index, color);
    }
    if (cubeMesh.instanceColor) cubeMesh.instanceColor.needsUpdate = true;
    scene.add(cubeMesh);

    // Soft star field behind everything.
    const starRng = mulberry32(424242);
    const stars: StarData[] = Array.from({ length: STAR_COUNT }, () => ({
      nx: starRng() * 2.3 - 1.15,
      ny: starRng() * 2.3 - 1.15,
      z: -16 + starRng() * 11,
    }));
    const starPositions = new Float32Array(STAR_COUNT * 3);
    const starGeometry = new THREE.BufferGeometry();
    starGeometry.setAttribute('position', new THREE.BufferAttribute(starPositions, 3));
    const starMaterial = new THREE.PointsMaterial({
      color: 0xcad9ff,
      size: 0.055,
      sizeAttenuation: true,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const starPoints = new THREE.Points(starGeometry, starMaterial);
    scene.add(starPoints);

    const cameraHalfTan = Math.tan(THREE.MathUtils.degToRad(camera.fov * 0.5));

    const layout = (): void => {
      const width = window.innerWidth;
      const height = window.innerHeight;
      if (width === 0 || height === 0) return;

      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
      renderer.setSize(width, height, false);
      camera.aspect = width / height;
      camera.updateProjectionMatrix();

      const boundsAt = (z: number): { halfWidth: number; halfHeight: number } => {
        const distance = camera.position.z - z;
        const halfHeight = cameraHalfTan * distance;
        return { halfWidth: halfHeight * camera.aspect, halfHeight };
      };

      const shapeScale = Math.min(1, Math.max(0.68, camera.aspect * 1.15));

      for (const shape of shapes) {
        const bounds = boundsAt(shape.def.z);
        shape.baseX = shape.def.nx * bounds.halfWidth * 0.97;
        shape.baseY = shape.def.ny * bounds.halfHeight * 0.93;
        shape.mesh.scale.setScalar(shape.def.scale * shapeScale);
      }

      for (const cube of cubes) {
        const bounds = boundsAt(cube.z);
        cube.baseX = cube.nx * bounds.halfWidth;
        cube.baseY = cube.ny * bounds.halfHeight;
      }

      for (let index = 0; index < stars.length; index += 1) {
        const star = stars[index];
        const bounds = boundsAt(star.z);
        starPositions[index * 3] = star.nx * bounds.halfWidth;
        starPositions[index * 3 + 1] = star.ny * bounds.halfHeight;
        starPositions[index * 3 + 2] = star.z;
      }
      const positionAttribute = starGeometry.getAttribute('position') as THREE.BufferAttribute;
      positionAttribute.needsUpdate = true;

    };

    layout();

    const pointer = { x: 0, y: 0, targetX: 0, targetY: 0 };
    const onPointerMove = (event: PointerEvent): void => {
      pointer.targetX = (event.clientX / Math.max(1, window.innerWidth)) * 2 - 1;
      pointer.targetY = (event.clientY / Math.max(1, window.innerHeight)) * 2 - 1;
    };
    const onPointerReset = (): void => {
      pointer.targetX = 0;
      pointer.targetY = 0;
    };

    window.addEventListener('pointermove', onPointerMove, { passive: true });
    window.addEventListener('blur', onPointerReset);
    window.addEventListener('resize', layout);

    const clock = new THREE.Clock();

    const animate = (): void => {
      if (document.hidden) return;
      const delta = Math.min(clock.getDelta(), 0.05);
      const time = clock.elapsedTime;

      const ease = 1 - Math.exp(-delta * 2.8);
      pointer.x += (pointer.targetX - pointer.x) * ease;
      pointer.y += (pointer.targetY - pointer.y) * ease;
      camera.position.x = pointer.x * 0.85;
      camera.position.y = -pointer.y * 0.55;
      camera.lookAt(0, 0, 0);

      for (const shape of shapes) {
        const { mesh, def } = shape;
        mesh.rotation.x += delta * def.spinX;
        mesh.rotation.y += delta * def.spinY;
        mesh.position.x = shape.baseX + Math.cos(time * 0.3 + def.phase) * 0.16;
        mesh.position.y = shape.baseY + Math.sin(time * def.floatSpeed + def.phase) * def.floatAmp;
      }

      for (let index = 0; index < cubes.length; index += 1) {
        const cube = cubes[index];
        dummy.position.set(
          cube.baseX + Math.cos(time * cube.floatSpeed * 0.7 + cube.phase) * 0.2,
          cube.baseY + Math.sin(time * cube.floatSpeed + cube.phase) * cube.floatAmp,
          cube.z,
        );
        dummy.rotation.set(
          cube.rotX + time * cube.spinX,
          cube.rotY + time * cube.spinY,
          cube.rotZ + time * cube.spinZ,
        );
        dummy.scale.setScalar(cube.scale);
        dummy.updateMatrix();
        cubeMesh.setMatrixAt(index, dummy.matrix);
      }
      cubeMesh.instanceMatrix.needsUpdate = true;

      starPoints.rotation.y = time * 0.008;
      starPoints.rotation.x = pointer.y * 0.04;

      renderer.render(scene, camera);
    };

    renderer.setAnimationLoop(animate);

    return () => {
      renderer.setAnimationLoop(null);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('blur', onPointerReset);
      window.removeEventListener('resize', layout);
      scene.traverse((object) => {
        const renderable = object as THREE.Mesh;
        renderable.geometry?.dispose?.();
        const material = renderable.material;
        if (Array.isArray(material)) material.forEach((item) => item.dispose());
        else material?.dispose?.();
      });
      renderer.dispose();
    };
  }, []);

  return <canvas ref={canvasRef} className="scene-canvas" aria-hidden="true" />;
}
