"use client";
import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import type { EnvMood } from "./SceneBackdrop";

const MOOD_PALETTES: Record<
  EnvMood,
  { primary: string; secondary: string; ribbon: string; fog: string }
> = {
  overview: {
    primary: "#38bdf8",
    secondary: "#6366f1",
    ribbon: "#93c5fd",
    fog: "#020617",
  },
  network: {
    primary: "#2dd4bf",
    secondary: "#38bdf8",
    ribbon: "#5eead4",
    fog: "#020b12",
  },
  assessment: {
    primary: "#a78bfa",
    secondary: "#38bdf8",
    ribbon: "#c4b5fd",
    fog: "#060512",
  },
  actions: {
    primary: "#f59e0b",
    secondary: "#fb923c",
    ribbon: "#fdba74",
    fog: "#08060a",
  },
};

export function QuantumScene3D({
  mood,
  reducedMotion,
  fetchingScan,
}: {
  mood: EnvMood;
  reducedMotion: boolean;
  fetchingScan: boolean;
}) {
  const mountRef = useRef<HTMLDivElement>(null);
  const [webglFailed, setWebglFailed] = useState(false);

  const moodRef = useRef(mood);
  const scanRef = useRef(fetchingScan);
  const reducedRef = useRef(reducedMotion);
  moodRef.current = mood;
  scanRef.current = fetchingScan;
  reducedRef.current = reducedMotion;

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: true,
        preserveDrawingBuffer: true,
        powerPreference: "high-performance",
      });
    } catch {
      setWebglFailed(true);
      return;
    }

    const cores = typeof navigator !== "undefined" ? navigator.hardwareConcurrency || 8 : 8;
    const isLowPower = cores <= 4;
    const dpr = Math.min(window.devicePixelRatio || 1, isLowPower ? 1.25 : 1.75);

    renderer.setPixelRatio(dpr);
    renderer.setSize(container.clientWidth || window.innerWidth, container.clientHeight || window.innerHeight);
    renderer.setClearColor(0x000000, 0);
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(
      52,
      (container.clientWidth || window.innerWidth) /
        Math.max(1, container.clientHeight || window.innerHeight),
      0.1,
      140,
    );
    camera.position.set(0, 3.2, 22);
    camera.lookAt(0, 0, -4);

    const pal = MOOD_PALETTES[moodRef.current];
    const colorA = new THREE.Color(pal.primary);
    const colorB = new THREE.Color(pal.secondary);
    const ribbonCol = new THREE.Color(pal.ribbon);

    // 1. Custom GLSL Topological Quantum Lattice Grid (undulating ground plane)
    const gridGeo = new THREE.PlaneGeometry(54, 42, isLowPower ? 38 : 64, isLowPower ? 28 : 44);
    gridGeo.rotateX(-Math.PI * 0.46);
    const gridMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: { value: 0 },
        uColorA: { value: colorA.clone() },
        uColorB: { value: colorB.clone() },
        uMouse: { value: new THREE.Vector2(0, 0) },
      },
      vertexShader: `
        uniform float uTime;
        uniform vec2 uMouse;
        varying float vDist;
        varying float vWave;
        void main() {
          vec3 pos = position;
          float wave1 = sin(pos.x * 0.28 + uTime * 0.55) * cos(pos.z * 0.24 - uTime * 0.4);
          float wave2 = sin(pos.x * 0.55 - pos.z * 0.35 + uTime * 0.85) * 0.45;
          pos.y += (wave1 + wave2) * 1.15 - 5.2;
          pos.y += sin(length(pos.xz - uMouse * 8.0) * 0.45 - uTime * 1.6) * 0.28;
          vec4 mvPosition = modelViewMatrix * vec4(pos, 1.0);
          vDist = -mvPosition.z;
          vWave = wave1 + wave2;
          gl_PointSize = clamp(24.0 / max(2.0, -mvPosition.z), 1.2, 3.4);
          gl_Position = projectionMatrix * mvPosition;
        }
      `,
      fragmentShader: `
        uniform vec3 uColorA;
        uniform vec3 uColorB;
        varying float vDist;
        varying float vWave;
        void main() {
          float d = length(gl_PointCoord - vec2(0.5));
          if (d > 0.5) discard;
          float alpha = smoothstep(0.5, 0.08, d);
          float depthFade = smoothstep(46.0, 10.0, vDist) * 0.38;
          vec3 col = mix(uColorB, uColorA, clamp(vWave * 0.5 + 0.5, 0.0, 1.0));
          gl_FragColor = vec4(col, alpha * depthFade);
        }
      `,
    });
    const gridPoints = new THREE.Points(gridGeo, gridMat);
    scene.add(gridPoints);

    // 2. Quantum Wave Interference Ribbons (Image 1 inspiration)
    const ribbonCount = isLowPower ? 7 : 14;
    const ribbonGeos: THREE.BufferGeometry[] = [];
    const ribbonMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: { value: 0 },
        uColorA: { value: ribbonCol.clone() },
        uColorB: { value: colorB.clone() },
        uScan: { value: 0 },
      },
      vertexShader: `
        attribute float aPhase;
        attribute float aRatio;
        uniform float uTime;
        uniform float uScan;
        varying float vAlpha;
        varying float vPhase;
        void main() {
          vec3 pos = position;
          float speed = 0.42 + uScan * 0.45;
          float f1 = sin(pos.x * 0.19 + uTime * speed + aPhase) * 2.15;
          float f2 = cos(pos.x * 0.33 - uTime * speed * 0.72 + aPhase * 1.4) * 1.1;
          pos.y += f1 + f2;
          pos.z += sin(pos.x * 0.14 + uTime * 0.3 + aPhase) * 2.4;
          float edgeFade = smoothstep(0.0, 0.14, aRatio) * smoothstep(1.0, 0.86, aRatio);
          vAlpha = edgeFade * (0.14 + 0.12 * sin(aRatio * 6.283 + uTime + aPhase));
          vPhase = aPhase;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
        }
      `,
      fragmentShader: `
        uniform vec3 uColorA;
        uniform vec3 uColorB;
        varying float vAlpha;
        varying float vPhase;
        void main() {
          vec3 col = mix(uColorB, uColorA, 0.5 + 0.5 * sin(vPhase));
          gl_FragColor = vec4(col, clamp(vAlpha, 0.0, 0.36));
        }
      `,
    });

    const ribbonGroup = new THREE.Group();
    const ptsPerRibbon = isLowPower ? 72 : 112;
    for (let i = 0; i < ribbonCount; i++) {
      const phase = (i / ribbonCount) * Math.PI * 2.2;
      const positions = new Float32Array(ptsPerRibbon * 3);
      const phases = new Float32Array(ptsPerRibbon);
      const ratios = new Float32Array(ptsPerRibbon);
      const yOffset = ((i / (ribbonCount - 1)) - 0.5) * 4.6;
      const zOffset = -4 - (i % 5) * 1.6;
      for (let j = 0; j < ptsPerRibbon; j++) {
        const r = j / (ptsPerRibbon - 1);
        positions[j * 3] = (r - 0.5) * 42;
        positions[j * 3 + 1] = yOffset;
        positions[j * 3 + 2] = zOffset;
        phases[j] = phase;
        ratios[j] = r;
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
      geo.setAttribute("aPhase", new THREE.BufferAttribute(phases, 1));
      geo.setAttribute("aRatio", new THREE.BufferAttribute(ratios, 1));
      ribbonGeos.push(geo);
      ribbonGroup.add(new THREE.Line(geo, ribbonMat));
    }
    scene.add(ribbonGroup);

    // 3. Drifting Cryptographic Particle Field
    const particleCount = isLowPower ? 260 : 580;
    const pPositions = new Float32Array(particleCount * 3);
    const pSeed = new Float32Array(particleCount);
    for (let i = 0; i < particleCount; i++) {
      pPositions[i * 3] = (Math.random() - 0.5) * 42;
      pPositions[i * 3 + 1] = (Math.random() - 0.5) * 20;
      pPositions[i * 3 + 2] = (Math.random() - 0.5) * 24 - 2;
      pSeed[i] = Math.random() * 6.28;
    }
    const pGeo = new THREE.BufferGeometry();
    pGeo.setAttribute("position", new THREE.BufferAttribute(pPositions, 3));
    pGeo.setAttribute("aSeed", new THREE.BufferAttribute(pSeed, 1));
    const pMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: { value: 0 },
        uColor: { value: ribbonCol.clone() },
        uMouse: { value: new THREE.Vector2(0, 0) },
      },
      vertexShader: `
        attribute float aSeed;
        uniform float uTime;
        uniform vec2 uMouse;
        varying float vTwinkle;
        void main() {
          vec3 pos = position;
          pos.y += sin(uTime * 0.45 + aSeed) * 0.55;
          pos.x += cos(uTime * 0.32 + aSeed * 1.3) * 0.45 + uMouse.x * (0.4 + fract(aSeed) * 0.6);
          pos.y += uMouse.y * 0.45;
          vec4 mv = modelViewMatrix * vec4(pos, 1.0);
          vTwinkle = 0.35 + 0.65 * (0.5 + 0.5 * sin(uTime * 1.4 + aSeed * 3.0));
          gl_PointSize = clamp(32.0 / max(3.0, -mv.z), 1.5, 4.5);
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: `
        uniform vec3 uColor;
        varying float vTwinkle;
        void main() {
          float d = length(gl_PointCoord - vec2(0.5));
          if (d > 0.5) discard;
          float glow = pow(1.0 - d * 2.0, 2.0);
          gl_FragColor = vec4(uColor, glow * vTwinkle * 0.55);
        }
      `,
    });
    const particles = new THREE.Points(pGeo, pMat);
    scene.add(particles);

    // 4. Floating Sparse Background Constellation Nodes & Wire Connections
    const floatCount = isLowPower ? 10 : 18;
    const floatNodes: THREE.Vector3[] = [];
    for (let i = 0; i < floatCount; i++) {
      floatNodes.push(
        new THREE.Vector3(
          (Math.random() - 0.5) * 30,
          (Math.random() - 0.5) * 13,
          -4 - Math.random() * 12,
        ),
      );
    }
    const edgeCoords: number[] = [];
    for (let i = 0; i < floatCount; i++) {
      for (let j = i + 1; j < floatCount; j++) {
        if (floatNodes[i].distanceTo(floatNodes[j]) < 11.5) {
          edgeCoords.push(
            floatNodes[i].x,
            floatNodes[i].y,
            floatNodes[i].z,
            floatNodes[j].x,
            floatNodes[j].y,
            floatNodes[j].z,
          );
        }
      }
    }
    const constGeo = new THREE.BufferGeometry();
    constGeo.setAttribute(
      "position",
      new THREE.Float32BufferAttribute(edgeCoords, 3),
    );
    const constMat = new THREE.LineBasicMaterial({
      color: colorA,
      transparent: true,
      opacity: 0.09,
    });
    const constellation = new THREE.LineSegments(constGeo, constMat);
    scene.add(constellation);

    const mouse = { tx: 0, ty: 0, cx: 0, cy: 0 };
    const onPointer = (e: PointerEvent) => {
      mouse.tx = (e.clientX / window.innerWidth - 0.5) * 2;
      mouse.ty = -(e.clientY / window.innerHeight - 0.5) * 2;
    };
    window.addEventListener("pointermove", onPointer, { passive: true });

    const onResize = () => {
      const w = container.clientWidth || window.innerWidth;
      const h = Math.max(1, container.clientHeight || window.innerHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener("resize", onResize);

    let raf = 0;
    let lastTime = performance.now();
    let elapsed = 0;
    const targetColorA = colorA.clone();
    const targetColorB = colorB.clone();
    const targetRibbon = ribbonCol.clone();

    function renderFrame(now: number) {
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;

      if (!document.hidden) {
        if (!reducedRef.current) {
          elapsed += dt;
        }
        const mPal = MOOD_PALETTES[moodRef.current];
        targetColorA.set(mPal.primary);
        targetColorB.set(mPal.secondary);
        targetRibbon.set(mPal.ribbon);

        gridMat.uniforms.uColorA.value.lerp(targetColorA, 0.04);
        gridMat.uniforms.uColorB.value.lerp(targetColorB, 0.04);
        ribbonMat.uniforms.uColorA.value.lerp(targetRibbon, 0.04);
        ribbonMat.uniforms.uColorB.value.lerp(targetColorB, 0.04);
        pMat.uniforms.uColor.value.lerp(targetRibbon, 0.04);
        constMat.color.lerp(targetColorA, 0.04);

        mouse.cx += (mouse.tx - mouse.cx) * 0.04;
        mouse.cy += (mouse.ty - mouse.cy) * 0.04;

        gridMat.uniforms.uTime.value = elapsed;
        gridMat.uniforms.uMouse.value.set(mouse.cx, mouse.cy);
        ribbonMat.uniforms.uTime.value = elapsed;
        ribbonMat.uniforms.uScan.value +=
          ((scanRef.current ? 1 : 0) - ribbonMat.uniforms.uScan.value) * 0.08;
        pMat.uniforms.uTime.value = elapsed;
        pMat.uniforms.uMouse.value.set(mouse.cx, mouse.cy);

        camera.position.x = mouse.cx * 0.9;
        camera.position.y = 3.2 + mouse.cy * 0.55;
        camera.lookAt(0, 0, -4);

        constellation.rotation.y = elapsed * 0.018;
        renderer.render(scene, camera);
      }

      if (!reducedRef.current) {
        raf = requestAnimationFrame(renderFrame);
      }
    }

    // Always render initial frame; continue loop when motion is enabled
    renderer.render(scene, camera);
    if (!reducedRef.current) {
      raf = requestAnimationFrame(renderFrame);
    }

    const onVisibility = () => {
      lastTime = performance.now();
    };
    document.addEventListener("visibilitychange", onVisibility);

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("pointermove", onPointer);
      window.removeEventListener("resize", onResize);
      document.removeEventListener("visibilitychange", onVisibility);
      gridGeo.dispose();
      gridMat.dispose();
      ribbonGeos.forEach((g) => g.dispose());
      ribbonMat.dispose();
      pGeo.dispose();
      pMat.dispose();
      constGeo.dispose();
      constMat.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [reducedMotion]);

  if (webglFailed) {
    return <div className="env-webgl-fallback" aria-hidden="true" />;
  }

  return <div ref={mountRef} className="env-webgl-canvas" aria-hidden="true" />;
}
