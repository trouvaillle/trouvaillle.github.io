import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { mulberry32 } from '../game/rng';

interface CelebrationFXProps {
  seed?: number;
}

interface Piece {
  mesh: 0 | 1;
  index: number;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  rx: number;
  ry: number;
  rz: number;
  ax: number;
  ay: number;
  az: number;
  scale: number;
  delay: number;
  ttl: number;
  bounces: number;
  active: boolean;
}

const CUBE_COUNT = 110;
const OCTA_COUNT = 54;
const TOTAL = CUBE_COUNT + OCTA_COUNT;
const GRAVITY = -11.5;
const PALETTE = [0xffd166, 0x62e8ff, 0xff6ec7, 0x9b7bff, 0x5cf2b5, 0xffffff, 0x5b8cff];

function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/**
 * Win celebration rendered with Three.js. It uses instanced neon pieces with
 * simple ballistic physics (gravity, floor bounce, friction, spin) plus
 * expanding shockwave rings. The 2D physics dependency is intentionally not
 * needed because the whole simulation lives in this 3D scene.
 */
export default function CelebrationFX({ seed = 1 }: CelebrationFXProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || prefersReducedMotion()) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        canvas,
        alpha: true,
        antialias: false,
        powerPreference: 'high-performance',
      });
    } catch {
      return;
    }

    renderer.setClearColor(0x000000, 0);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.12;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(52, 1, 0.1, 100);
    camera.position.set(0, 0, 12);

    scene.add(new THREE.AmbientLight(0xffffff, 1.15));
    const keyLight = new THREE.DirectionalLight(0xffffff, 2.4);
    keyLight.position.set(4, 7, 9);
    scene.add(keyLight);
    const pinkLight = new THREE.PointLight(0xff6ec7, 70, 45, 2);
    pinkLight.position.set(-6, 2, 6);
    scene.add(pinkLight);
    const cyanLight = new THREE.PointLight(0x62e8ff, 70, 45, 2);
    cyanLight.position.set(6, -1, 6);
    scene.add(cyanLight);

    const cubeGeometry = new THREE.BoxGeometry(1, 1, 1);
    const cubeMaterial = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.22,
      metalness: 0.28,
      emissive: 0x151020,
      emissiveIntensity: 0.35,
    });
    const octaGeometry = new THREE.OctahedronGeometry(0.72, 0);
    const octaMaterial = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.2,
      metalness: 0.3,
      flatShading: true,
      emissive: 0x151020,
      emissiveIntensity: 0.35,
    });

    const cubeMesh = new THREE.InstancedMesh(cubeGeometry, cubeMaterial, CUBE_COUNT);
    const octaMesh = new THREE.InstancedMesh(octaGeometry, octaMaterial, OCTA_COUNT);
    cubeMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    octaMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    cubeMesh.frustumCulled = false;
    octaMesh.frustumCulled = false;
    scene.add(cubeMesh, octaMesh);

    const dummy = new THREE.Object3D();
    const color = new THREE.Color();
    const ringColors = [0x62e8ff, 0xffd166, 0xff6ec7];

    interface RingRuntime {
      mesh: THREE.Mesh;
      material: THREE.MeshBasicMaterial;
      geometry: THREE.RingGeometry;
      delay: number;
      duration: number;
    }
    const rings: RingRuntime[] = ringColors.map((hex, index) => {
      const geometry = new THREE.RingGeometry(0.93, 1.0, 72);
      const material = new THREE.MeshBasicMaterial({
        color: hex,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      });
      const mesh = new THREE.Mesh(geometry, material);
      mesh.position.z = 0.5;
      mesh.visible = false;
      scene.add(mesh);
      return { mesh, material, geometry, delay: 0.04 + index * 0.13, duration: 0.9 };
    });

    let halfHeight = 6;
    let halfWidth = 6;
    let floorY = -5;

    const layout = (): void => {
      const width = window.innerWidth;
      const height = window.innerHeight;
      if (width === 0 || height === 0) return;
      renderer.setSize(width, height, false);
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
      halfHeight = Math.tan(THREE.MathUtils.degToRad(camera.fov * 0.5)) * camera.position.z;
      halfWidth = halfHeight * camera.aspect;
      floorY = -halfHeight + 1.0;
    };
    layout();

    const rng = mulberry32((0x9e3779b9 ^ Math.imul(seed + 1, 2654435761)) >>> 0);
    const sideX = Math.max(1.7, halfWidth * 0.86);
    const pieces: Piece[] = [];

    for (let index = 0; index < TOTAL; index += 1) {
      const mesh: 0 | 1 = index < CUBE_COUNT ? 0 : 1;
      const instanceIndex = mesh === 0 ? index : index - CUBE_COUNT;
      const isCannon = index % 5 >= 3; // last 40% launch from both bottom corners
      const side = index % 2 === 0 ? -1 : 1;

      let x: number;
      let y: number;
      let vx: number;
      let vy: number;

      if (isCannon) {
        x = side * sideX;
        y = floorY + 0.1;
        vx = -side * (2.4 + rng() * 4.5);
        vy = 8.2 + rng() * 4.8;
      } else {
        x = (rng() - 0.5) * 0.7;
        y = (rng() - 0.5) * 0.7 + 0.2;
        const angle = rng() * Math.PI * 2;
        const speed = 2.8 + rng() * 6.0;
        vx = Math.cos(angle) * speed;
        vy = Math.sin(angle) * speed * 0.82 + 2.6;
      }

      const piece: Piece = {
        mesh,
        index: instanceIndex,
        x,
        y,
        z: (rng() - 0.5) * 2.2,
        vx,
        vy,
        vz: (rng() - 0.5) * 3.2,
        rx: rng() * Math.PI * 2,
        ry: rng() * Math.PI * 2,
        rz: rng() * Math.PI * 2,
        ax: (rng() - 0.5) * 13,
        ay: (rng() - 0.5) * 13,
        az: (rng() - 0.5) * 11,
        scale: 0.14 + rng() * 0.22,
        delay: isCannon ? 0.05 + rng() * 0.14 : rng() * 0.03,
        ttl: (isCannon ? 4.1 : 4.4) + rng() * 2.1,
        bounces: 0,
        active: true,
      };
      pieces.push(piece);

      color.setHex(PALETTE[Math.floor(rng() * PALETTE.length)]);
      if (mesh === 0) cubeMesh.setColorAt(instanceIndex, color);
      else octaMesh.setColorAt(instanceIndex, color);
    }
    if (cubeMesh.instanceColor) cubeMesh.instanceColor.needsUpdate = true;
    if (octaMesh.instanceColor) octaMesh.instanceColor.needsUpdate = true;

    const zeroMatrix = new THREE.Matrix4().makeScale(0, 0, 0);
    for (let index = 0; index < CUBE_COUNT; index += 1) cubeMesh.setMatrixAt(index, zeroMatrix);
    for (let index = 0; index < OCTA_COUNT; index += 1) octaMesh.setMatrixAt(index, zeroMatrix);

    window.addEventListener('resize', layout);

    let elapsed = 0;
    let lastTime = performance.now();

    const animate = (): void => {
      if (document.hidden) {
        lastTime = performance.now();
        return;
      }
      const now = performance.now();
      const delta = Math.min(0.033, Math.max(0, (now - lastTime) / 1000));
      lastTime = now;
      elapsed += delta;

      let anyActive = false;
      const ringScale = Math.min(1, Math.max(0.58, camera.aspect * 0.92));

      for (const piece of pieces) {
        let renderScale = 0;

        if (piece.active) {
          const age = elapsed - piece.delay;
          if (age >= 0) {
            if (age >= piece.ttl) {
              piece.active = false;
            } else {
              anyActive = true;
              piece.vy += GRAVITY * delta;
              piece.x += piece.vx * delta;
              piece.y += piece.vy * delta;
              piece.z += piece.vz * delta;
              piece.rx += piece.ax * delta;
              piece.ry += piece.ay * delta;
              piece.rz += piece.az * delta;

              if (piece.y < floorY && piece.vy < 0) {
                piece.y = floorY;
                if (piece.bounces < 3 && Math.abs(piece.vy) > 1.25) {
                  piece.vy = -piece.vy * 0.56;
                  piece.vx *= 0.82;
                  piece.vz *= 0.82;
                  piece.ax *= 0.82;
                  piece.ay *= 0.82;
                  piece.az *= 0.82;
                  piece.bounces += 1;
                } else {
                  piece.vy = 0;
                  piece.vx *= 0.86;
                  piece.vz *= 0.86;
                }
              }

              if (piece.y <= floorY + 0.01) {
                const friction = Math.exp(-2.4 * delta);
                piece.vx *= friction;
                piece.vz *= friction;
                piece.ax *= Math.exp(-1.8 * delta);
                piece.ay *= Math.exp(-1.8 * delta);
                piece.az *= Math.exp(-1.8 * delta);
              }

              const remaining = piece.ttl - age;
              const shrink = edgeFade(remaining, 0.65);
              renderScale = piece.scale * shrink;
            }
          }
        }

        dummy.position.set(piece.x, piece.y, piece.z);
        dummy.rotation.set(piece.rx, piece.ry, piece.rz);
        dummy.scale.setScalar(renderScale);
        dummy.updateMatrix();
        if (piece.mesh === 0) cubeMesh.setMatrixAt(piece.index, dummy.matrix);
        else octaMesh.setMatrixAt(piece.index, dummy.matrix);
      }

      cubeMesh.instanceMatrix.needsUpdate = true;
      octaMesh.instanceMatrix.needsUpdate = true;

      for (const ring of rings) {
        const progress = (elapsed - ring.delay) / ring.duration;
        if (progress <= 0 || progress >= 1) {
          ring.mesh.visible = false;
          continue;
        }
        const eased = 1 - Math.pow(1 - progress, 3);
        const scale = (0.35 + eased * 5.4) * ringScale;
        ring.mesh.visible = true;
        ring.mesh.scale.set(scale, scale, 1);
        ring.mesh.position.y = 0.2;
        ring.material.opacity = Math.pow(1 - progress, 2) * 0.8;
      }

      renderer.render(scene, camera);

      if (elapsed > 8.5 && (!anyActive || elapsed > 9.5)) {
        renderer.setAnimationLoop(null);
      }
    };

    renderer.setAnimationLoop(animate);

    return () => {
      renderer.setAnimationLoop(null);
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
  }, [seed]);

  return <canvas ref={canvasRef} className="celebration-canvas" aria-hidden="true" />;
}

function edgeFade(remaining: number, duration: number): number {
  if (remaining >= duration) return 1;
  return Math.max(0, remaining / duration);
}
