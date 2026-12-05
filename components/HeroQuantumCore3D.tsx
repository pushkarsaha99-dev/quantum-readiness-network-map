"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import {
  assess,
  level,
  riskColors,
  type Link,
  type Supplier,
  type Workflow,
} from "../lib/model";

type CoreNodeInfo = {
  id: string;
  name: string;
  service: string;
  algorithm: string;
  score: number;
  tone: string;
  color: string;
  x: number;
  y: number;
  z: number;
};

export function HeroQuantumCore3D({
  suppliers,
  links,
  workflows,
  reducedMotion,
  onSelectSupplier,
}: {
  suppliers: Supplier[];
  links: Link[];
  workflows: Workflow[];
  reducedMotion: boolean;
  onSelectSupplier: (id: string) => void;
}) {
  const hostRef = useRef<HTMLDivElement>(null);
  const [hovered, setHovered] = useState<
    (CoreNodeInfo & { sx: number; sy: number }) | null
  >(null);
  const [webglUnsupported, setWebglUnsupported] = useState(false);

  const nodeSpecs = useMemo<CoreNodeInfo[]>(() => {
    const count = suppliers.length;
    return suppliers.map((s, idx) => {
      const a = assess(s, links, workflows);
      const tone =
        s.algorithm.toLowerCase() === "unknown" ? "Unknown" : level(a.total);
      const ang = (idx / Math.max(1, count)) * Math.PI * 2 - Math.PI * 0.25;
      const radius = 3.45 + (idx % 2) * 0.55;
      const elev = Math.sin(idx * 1.9) * 0.95;
      return {
        id: s.id,
        name: s.name,
        service: s.service,
        algorithm: s.algorithm,
        score: a.total,
        tone,
        color: riskColors[tone],
        x: Math.cos(ang) * radius,
        y: elev,
        z: Math.sin(ang) * radius,
      };
    });
  }, [suppliers, links, workflows]);

  const specsRef = useRef(nodeSpecs);
  const onSelectRef = useRef(onSelectSupplier);
  const reducedRef = useRef(reducedMotion);
  specsRef.current = nodeSpecs;
  onSelectRef.current = onSelectSupplier;
  reducedRef.current = reducedMotion;

  useEffect(() => {
    const container = hostRef.current;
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
      setWebglUnsupported(true);
      return;
    }

    const w = container.clientWidth || 520;
    const h = container.clientHeight || 420;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(w, h);
    renderer.setClearColor(0x000000, 0);
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(42, w / h, 0.1, 100);
    camera.position.set(0, 2.35, 8.2);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.06;
    controls.enableZoom = false;
    controls.enablePan = false;
    controls.autoRotate = !reducedRef.current;
    controls.autoRotateSpeed = 0.65;
    controls.minPolarAngle = Math.PI * 0.28;
    controls.maxPolarAngle = Math.PI * 0.65;

    // Lighting
    const ambient = new THREE.AmbientLight(0xdbeafe, 0.7);
    const keyLight = new THREE.PointLight(0x38bdf8, 4.2, 24);
    keyLight.position.set(4, 5, 6);
    const fillLight = new THREE.PointLight(0xa78bfa, 2.6, 20);
    fillLight.position.set(-5, -2, -4);
    scene.add(ambient, keyLight, fillLight);

    // Central Quantum Crystalline Core (Image 3 centerpiece)
    const coreGroup = new THREE.Group();
    const coreInnerGeo = new THREE.IcosahedronGeometry(1.18, 1);
    const coreInnerMat = new THREE.MeshPhysicalMaterial({
      color: 0x0f172a,
      emissive: 0x0284c7,
      emissiveIntensity: 0.42,
      roughness: 0.2,
      metalness: 0.75,
      transparent: true,
      opacity: 0.88,
      flatShading: true,
    });
    const coreInner = new THREE.Mesh(coreInnerGeo, coreInnerMat);

    const coreWireGeo = new THREE.IcosahedronGeometry(1.42, 2);
    const coreWireMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      wireframe: true,
      transparent: true,
      opacity: 0.36,
    });
    const coreWire = new THREE.Mesh(coreWireGeo, coreWireMat);

    const ringGeo1 = new THREE.TorusGeometry(1.92, 0.015, 12, 96);
    const ringMat1 = new THREE.MeshBasicMaterial({
      color: 0x60a5fa,
      transparent: true,
      opacity: 0.48,
    });
    const ring1 = new THREE.Mesh(ringGeo1, ringMat1);
    ring1.rotation.x = Math.PI * 0.38;

    const ringGeo2 = new THREE.TorusGeometry(2.26, 0.012, 12, 96);
    const ringMat2 = new THREE.MeshBasicMaterial({
      color: 0x2dd4bf,
      transparent: true,
      opacity: 0.3,
    });
    const ring2 = new THREE.Mesh(ringGeo2, ringMat2);
    ring2.rotation.x = -Math.PI * 0.32;
    ring2.rotation.y = Math.PI * 0.2;

    coreGroup.add(coreInner, coreWire, ring1, ring2);
    scene.add(coreGroup);

    // Topological wave floor underneath the core
    const terrainGeo = new THREE.PlaneGeometry(16, 12, 28, 22);
    terrainGeo.rotateX(-Math.PI * 0.5);
    const terrainPos = terrainGeo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < terrainPos.count; i++) {
      const x = terrainPos.getX(i);
      const z = terrainPos.getZ(i);
      terrainPos.setY(
        i,
        -2.25 + Math.sin(x * 0.75) * Math.cos(z * 0.65) * 0.38,
      );
    }
    terrainGeo.computeVertexNormals();
    const terrainMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      wireframe: true,
      transparent: true,
      opacity: 0.12,
    });
    const terrain = new THREE.Mesh(terrainGeo, terrainMat);
    scene.add(terrain);

    // Supplier Orbital Nodes + Dependency Curves + Travelling Data Packets
    const disposableGeos: THREE.BufferGeometry[] = [
      coreInnerGeo,
      coreWireGeo,
      ringGeo1,
      ringGeo2,
      terrainGeo,
    ];
    const disposableMats: THREE.Material[] = [
      coreInnerMat,
      coreWireMat,
      ringMat1,
      ringMat2,
      terrainMat,
    ];

    const pickables: THREE.Mesh[] = [];
    const nodeGroups: {
      group: THREE.Group;
      baseY: number;
      phase: number;
      halo?: THREE.Mesh;
    }[] = [];
    const packets: {
      mesh: THREE.Mesh;
      curve: THREE.QuadraticBezierCurve3;
      offset: number;
      speed: number;
    }[] = [];

    const specs = specsRef.current;
    specs.forEach((sp, idx) => {
      const g = new THREE.Group();
      g.position.set(sp.x, sp.y, sp.z);

      const nodeCol = new THREE.Color(sp.color);
      const orbGeo = new THREE.OctahedronGeometry(0.32, 1);
      const orbMat = new THREE.MeshStandardMaterial({
        color: nodeCol,
        emissive: nodeCol,
        emissiveIntensity: 0.55,
        roughness: 0.25,
        metalness: 0.6,
      });
      const orb = new THREE.Mesh(orbGeo, orbMat);
      orb.userData = { supplierId: sp.id };
      pickables.push(orb);

      const haloGeo = new THREE.RingGeometry(0.42, 0.5, 32);
      const haloMat = new THREE.MeshBasicMaterial({
        color: nodeCol,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: sp.tone === "High" ? 0.85 : 0.45,
      });
      const halo = new THREE.Mesh(haloGeo, haloMat);
      halo.rotation.x = Math.PI * 0.5;

      g.add(orb, halo);
      scene.add(g);
      nodeGroups.push({
        group: g,
        baseY: sp.y,
        phase: idx * 1.3,
        halo: sp.tone === "High" ? halo : undefined,
      });
      disposableGeos.push(orbGeo, haloGeo);
      disposableMats.push(orbMat, haloMat);

      // Curved arc from node to Core
      const mid = new THREE.Vector3(sp.x * 0.5, sp.y * 0.5 + 0.9, sp.z * 0.5);
      const curve = new THREE.QuadraticBezierCurve3(
        new THREE.Vector3(sp.x, sp.y, sp.z),
        mid,
        new THREE.Vector3(0, 0, 0),
      );
      const lineGeo = new THREE.BufferGeometry().setFromPoints(curve.getPoints(32));
      const lineMat = new THREE.LineBasicMaterial({
        color: nodeCol,
        transparent: true,
        opacity: 0.42,
      });
      scene.add(new THREE.Line(lineGeo, lineMat));
      disposableGeos.push(lineGeo);
      disposableMats.push(lineMat);

      const pktGeo = new THREE.SphereGeometry(0.065, 10, 10);
      const pktMat = new THREE.MeshBasicMaterial({ color: nodeCol });
      const pkt = new THREE.Mesh(pktGeo, pktMat);
      scene.add(pkt);
      packets.push({
        mesh: pkt,
        curve,
        offset: (idx * 0.31) % 1,
        speed: sp.tone === "High" ? 0.38 : 0.24,
      });
      disposableGeos.push(pktGeo);
      disposableMats.push(pktMat);
    });

    // Raycaster for hover & click
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2(-99, -99);
    const proj = new THREE.Vector3();

    const updateHit = (clientX: number, clientY: number) => {
      const r = renderer.domElement.getBoundingClientRect();
      pointer.x = ((clientX - r.left) / Math.max(1, r.width)) * 2 - 1;
      pointer.y = -((clientY - r.top) / Math.max(1, r.height)) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(pickables, false);
      if (hits.length > 0) {
        const sid = hits[0].object.userData.supplierId as string;
        const info = specsRef.current.find((s) => s.id === sid);
        if (info) {
          renderer.domElement.style.cursor = "pointer";
          proj.set(info.x, info.y, info.z).project(camera);
          setHovered({
            ...info,
            sx: (proj.x * 0.5 + 0.5) * r.width,
            sy: (-proj.y * 0.5 + 0.5) * r.height,
          });
          return sid;
        }
      }
      renderer.domElement.style.cursor = "grab";
      setHovered(null);
      return null;
    };

    const onPointerMove = (e: PointerEvent) => {
      updateHit(e.clientX, e.clientY);
    };

    const onClick = (e: MouseEvent) => {
      const sid = updateHit(e.clientX, e.clientY);
      if (sid) onSelectRef.current(sid);
    };

    const onPointerLeave = () => {
      renderer.domElement.style.cursor = "auto";
      setHovered(null);
    };

    renderer.domElement.addEventListener("pointermove", onPointerMove);
    renderer.domElement.addEventListener("pointerleave", onPointerLeave);
    renderer.domElement.addEventListener("click", onClick);

    const ro = new ResizeObserver(() => {
      const nw = container.clientWidth || 520;
      const nh = Math.max(260, container.clientHeight || 420);
      camera.aspect = nw / nh;
      camera.updateProjectionMatrix();
      renderer.setSize(nw, nh);
    });
    ro.observe(container);

    let raf = 0;
    let t = 0;
    let last = performance.now();
    let inViewport = true;

    const io = new IntersectionObserver(
      (entries) => {
        inViewport = entries[0]?.isIntersecting ?? true;
      },
      { threshold: 0.05 },
    );
    io.observe(container);

    function animate(now: number) {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      if (inViewport && !document.hidden) {
        if (!reducedRef.current) {
          t += dt;
          coreWire.rotation.y = t * 0.28;
          coreInner.rotation.y = -t * 0.16;
          ring1.rotation.z = t * 0.42;
          ring2.rotation.z = -t * 0.31;

          nodeGroups.forEach((n) => {
            n.group.position.y = n.baseY + Math.sin(t * 1.4 + n.phase) * 0.14;
            if (n.halo) {
              const s = 1 + ((t * 1.3 + n.phase) % 1) * 0.75;
              n.halo.scale.set(s, s, 1);
              (n.halo.material as THREE.MeshBasicMaterial).opacity =
                (1 - ((t * 1.3 + n.phase) % 1)) * 0.85;
            }
          });

          packets.forEach((p) => {
            const u = (t * p.speed + p.offset) % 1;
            p.curve.getPointAt(u, p.mesh.position);
          });
        }
        controls.update();
        renderer.render(scene, camera);
      }
      if (!reducedRef.current) {
        raf = requestAnimationFrame(animate);
      }
    }

    renderer.render(scene, camera);
    if (!reducedRef.current) {
      raf = requestAnimationFrame(animate);
    }

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      io.disconnect();
      controls.dispose();
      renderer.domElement.removeEventListener("pointermove", onPointerMove);
      renderer.domElement.removeEventListener("pointerleave", onPointerLeave);
      renderer.domElement.removeEventListener("click", onClick);
      disposableGeos.forEach((g) => g.dispose());
      disposableMats.forEach((m) => m.dispose());
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [nodeSpecs, reducedMotion]);

  if (webglUnsupported) {
    return (
      <div className="hero-core-fallback">
        <div className="hero-core-orb" />
        <span>Quantum Core · {suppliers.length} mapped nodes</span>
      </div>
    );
  }

  return (
    <div ref={hostRef} className="hero-core-3d" aria-label="Interactive 3D Quantum Supplier Core">
      {hovered && (
        <div
          className="core-hover-tip"
          style={{
            transform: `translate3d(${Math.round(hovered.sx)}px, ${Math.round(hovered.sy - 14)}px, 0) translate(-50%, -100%)`,
          }}
        >
          <span className="tip-dot" style={{ background: hovered.color }} />
          <div>
            <strong>{hovered.name}</strong>
            <small>
              {hovered.service} · {hovered.tone} ({hovered.score}/100)
            </small>
          </div>
        </div>
      )}
      <div className="core-hud-tag">
        <span className="pulse-live" />
        <span>
          {suppliers.length > 0
            ? `3D CORE · ${suppliers.length} SUPPLIER${suppliers.length === 1 ? "" : "S"} · DRAG TO ORBIT`
            : "3D QUANTUM CORE · AWAITING FIRST SUPPLIER"}
        </span>
      </div>
    </div>
  );
}
