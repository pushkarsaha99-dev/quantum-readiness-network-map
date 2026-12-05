"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import gsap from "gsap";
import { RotateCcw, Scan, Compass } from "lucide-react";
import {
  assess,
  level,
  riskColors,
  traceRoutes,
  type Link as LinkEdgeModel,
  type Supplier,
  type Workflow,
} from "../lib/model";

type NodeLayout = {
  id: string;
  label: string;
  sub: string;
  algorithm: string;
  kind: "supplier" | "workflow";
  x: number;
  y: number;
  z: number;
  tone: string;
  color: string;
  score: number | null;
  confidence: number | null;
};

type ProjectedLabel = NodeLayout & {
  sx: number;
  sy: number;
  visible: boolean;
  connected: boolean;
  dimmed: boolean;
};

export function NetworkGraph3D({
  suppliers,
  workflows,
  links,
  selectedId,
  filterTone,
  onSelect,
  tracing,
  traceSeq,
  reducedMotion,
}: {
  suppliers: Supplier[];
  workflows: Workflow[];
  links: LinkEdgeModel[];
  selectedId: string;
  filterTone: string;
  onSelect: (id: string) => void;
  tracing: boolean;
  traceSeq: number;
  reducedMotion: boolean;
}) {
  const hostRef = useRef<HTMLDivElement>(null);
  const [labels, setLabels] = useState<ProjectedLabel[]>([]);
  const [hovered, setHovered] = useState<ProjectedLabel | null>(null);
  const [autoOrbit, setAutoOrbit] = useState(false);
  const [webglFailed, setWebglFailed] = useState(false);

  const controlsRef = useRef<OrbitControls | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const selectedIdRef = useRef(selectedId);
  const tracingRef = useRef(tracing);
  const traceSeqRef = useRef(traceSeq);
  const filterRef = useRef(filterTone);
  const autoOrbitRef = useRef(autoOrbit);
  const reducedRef = useRef(reducedMotion);
  const onSelectRef = useRef(onSelect);

  selectedIdRef.current = selectedId;
  tracingRef.current = tracing;
  traceSeqRef.current = traceSeq;
  filterRef.current = filterTone;
  autoOrbitRef.current = autoOrbit;
  reducedRef.current = reducedMotion;
  onSelectRef.current = onSelect;

  const activeTrace = useMemo(
    () =>
      selectedId
        ? traceRoutes(selectedId, links, workflows)
        : { paths: [], workflows: [], edges: [] },
    [selectedId, links, workflows],
  );

  const connectedNodes = useMemo(() => {
    const set = new Set<string>();
    if (!selectedId) return set;
    set.add(selectedId);
    activeTrace.paths.flat().forEach((n) => set.add(n));
    links.forEach((l) => {
      if (l.from === selectedId || l.to === selectedId) {
        set.add(l.from);
        set.add(l.to);
      }
    });
    return set;
  }, [selectedId, activeTrace, links]);

  const layout = useMemo<NodeLayout[]>(() => {
    // Topological column layout in 3D space
    const inDeg = new Map<string, number>();
    suppliers.forEach((s) => inDeg.set(s.id, 0));
    links.forEach((l) => {
      if (inDeg.has(l.to)) inDeg.set(l.to, (inDeg.get(l.to) || 0) + 1);
    });
    const depth = new Map<string, number>();
    const q: string[] = [];
    suppliers.forEach((s) => {
      if ((inDeg.get(s.id) || 0) === 0) {
        depth.set(s.id, 0);
        q.push(s.id);
      }
    });
    for (let i = 0; i < q.length; i++) {
      const curr = q[i];
      const d = depth.get(curr) || 0;
      links
        .filter((l) => l.from === curr)
        .forEach((l) => {
          if (suppliers.some((s) => s.id === l.to)) {
            const nd = Math.max(depth.get(l.to) || 0, d + 1);
            if (nd <= suppliers.length) {
              depth.set(l.to, nd);
              q.push(l.to);
            }
          }
        });
    }
    suppliers.forEach((s) => {
      if (!depth.has(s.id)) depth.set(s.id, 0);
    });

    const maxSupD = Math.max(0, ...Array.from(depth.values()));
    const colGroups = new Map<number, Supplier[]>();
    suppliers.forEach((s) => {
      const c = depth.get(s.id) || 0;
      const arr = colGroups.get(c) || [];
      arr.push(s);
      colGroups.set(c, arr);
    });

    const items: NodeLayout[] = [];
    const totalSpan = Math.max(1, maxSupD + (workflows.length > 0 ? 1 : 0));

    colGroups.forEach((arr, col) => {
      arr.forEach((s, idx) => {
        const a = assess(s, links, workflows);
        const tone =
          s.algorithm.toLowerCase() === "unknown" ? "Unknown" : level(a.total);
        const x =
          suppliers.length === 1 && workflows.length === 0
            ? 0
            : -5.2 + (col / totalSpan) * 9.0 + (arr.length > 1 ? (idx % 2) * 1.15 : 0);
        const spreadZ = (idx - (arr.length - 1) / 2) * 4.7;
        const y = 0.4 + (a.total / 100) * 1.45;
        items.push({
          id: s.id,
          label: s.name,
          sub: s.service,
          algorithm: s.algorithm,
          kind: "supplier",
          x,
          y,
          z: spreadZ,
          tone,
          color: riskColors[tone],
          score: a.total,
          confidence: a.confidence,
        });
      });
    });

    workflows.forEach((wf, idx) => {
      const z = (idx - (workflows.length - 1) / 2) * 3.6;
      items.push({
        id: wf.id,
        label: wf.name,
        sub: wf.description || "Protected workflow",
        algorithm: "Workflow boundary",
        kind: "workflow",
        x: 6.2,
        y: 0.75,
        z,
        tone: "Workflow",
        color: "#2dd4bf",
        score: null,
        confidence: null,
      });
    });

    return items;
  }, [suppliers, workflows, links]);

  const layoutRef = useRef(layout);
  const connectedRef = useRef(connectedNodes);
  layoutRef.current = layout;
  connectedRef.current = connectedNodes;

  const userSelectedRef = useRef(false);

  const focusNodeCamera = (id: string) => {
    const cam = cameraRef.current;
    const ctrl = controlsRef.current;
    if (!cam || !ctrl || !id) return;
    const targetNode = layout.find((n) => n.id === id);
    if (!targetNode) return;

    const targetVec = { x: targetNode.x * 0.55, y: targetNode.y * 0.45, z: targetNode.z * 0.55 };
    if (reducedMotion) {
      ctrl.target.set(targetVec.x, targetVec.y, targetVec.z);
      cam.position.set(targetNode.x * 0.55 + 2.2, 5.4, targetNode.z * 0.55 + 12.2);
      ctrl.update();
      return;
    }

    gsap.killTweensOf(ctrl.target);
    gsap.killTweensOf(cam.position);
    gsap.to(ctrl.target, {
      x: targetVec.x,
      y: targetVec.y,
      z: targetVec.z,
      duration: 0.85,
      ease: "power3.out",
    });
    gsap.to(cam.position, {
      x: targetNode.x * 0.55 + 2.2,
      y: 5.4,
      z: targetNode.z * 0.55 + 12.4,
      duration: 0.95,
      ease: "power3.out",
    });
  };

  // Fly camera only after explicit user node click/focus (preserves initial overview framing on desktop & mobile)
  useEffect(() => {
    if (!selectedId || !userSelectedRef.current) return;
    focusNodeCamera(selectedId);
  }, [selectedId, layout, reducedMotion]);

  function resetCamera() {
    userSelectedRef.current = false;
    const cam = cameraRef.current;
    const ctrl = controlsRef.current;
    if (!cam || !ctrl) return;
    const isNarrow = (hostRef.current?.clientWidth || 860) < 560;
    const defY = isNarrow ? 8.6 : 6.4;
    const defZ = isNarrow ? 31.5 : 17.2;
    if (reducedMotion) {
      ctrl.target.set(0, 0.4, 0);
      cam.position.set(0, defY, defZ);
      ctrl.update();
      return;
    }
    gsap.to(ctrl.target, { x: 0, y: 0.4, z: 0, duration: 0.75, ease: "power3.out" });
    gsap.to(cam.position, { x: 0, y: defY, z: defZ, duration: 0.85, ease: "power3.out" });
  }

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
      setWebglFailed(true);
      return;
    }

    const w = container.clientWidth || 860;
    const h = container.clientHeight || 520;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(w, h);
    renderer.setClearColor(0x000000, 0);
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(0x020b12, 0.02);

    const isNarrow = w < 560;
    const camera = new THREE.PerspectiveCamera(45, w / h, 0.1, 120);
    camera.position.set(0, isNarrow ? 8.6 : 6.4, isNarrow ? 31.5 : 17.2);
    cameraRef.current = camera;

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.06;
    controls.minDistance = 5.5;
    controls.maxDistance = 28;
    controls.maxPolarAngle = Math.PI * 0.48;
    controls.target.set(0, 0.4, 0);
    controlsRef.current = controls;

    // Atmosphere & Lights
    const ambient = new THREE.AmbientLight(0xdbeafe, 0.78);
    const keyLight = new THREE.PointLight(0x2dd4bf, 4.0, 35);
    keyLight.position.set(5, 9, 8);
    const rimLight = new THREE.PointLight(0x38bdf8, 3.2, 32);
    rimLight.position.set(-8, 6, -6);
    scene.add(ambient, keyLight, rimLight);

    // Undulating Spatial Grid Reference Floor
    const floorGrid = new THREE.GridHelper(32, 32, 0x2dd4bf, 0x1e293b);
    floorGrid.position.y = -1.6;
    const floorMats = Array.isArray(floorGrid.material)
      ? floorGrid.material
      : [floorGrid.material];
    floorMats.forEach((m) => {
      m.transparent = true;
      m.opacity = 0.2;
    });
    scene.add(floorGrid);

    const disposableGeos: THREE.BufferGeometry[] = [];
    const disposableMats: THREE.Material[] = [];
    const pickables: THREE.Mesh[] = [];

    const nodeVisuals = new Map<
      string,
      {
        group: THREE.Group;
        core: THREE.Mesh;
        ring: THREE.Mesh;
        pulse?: THREE.Mesh;
        bracket: THREE.Mesh;
        info: NodeLayout;
      }
    >();

    layout.forEach((n) => {
      const grp = new THREE.Group();
      grp.position.set(n.x, n.y, n.z);

      const col = new THREE.Color(n.color);
      const coreGeo =
        n.kind === "workflow"
          ? new THREE.CylinderGeometry(0.45, 0.45, 0.34, 6)
          : new THREE.IcosahedronGeometry(0.46, 1);
      const coreMat = new THREE.MeshStandardMaterial({
        color: col,
        emissive: col,
        emissiveIntensity: n.kind === "workflow" ? 0.42 : 0.55,
        roughness: 0.22,
        metalness: 0.65,
        wireframe: n.tone === "Unknown",
      });
      const core = new THREE.Mesh(coreGeo, coreMat);
      core.userData = { nodeId: n.id, kind: n.kind };
      if (n.kind === "supplier") pickables.push(core);

      const ringGeo = new THREE.TorusGeometry(0.68, 0.025, 10, 48);
      const ringMat = new THREE.MeshBasicMaterial({
        color: col,
        transparent: true,
        opacity: 0.55,
      });
      const ring = new THREE.Mesh(ringGeo, ringMat);
      ring.rotation.x = Math.PI * 0.5;

      const bracketGeo = new THREE.TorusGeometry(0.86, 0.028, 10, 48);
      const bracketMat = new THREE.MeshBasicMaterial({
        color: 0x5eead4,
        transparent: true,
        opacity: 0,
      });
      const bracket = new THREE.Mesh(bracketGeo, bracketMat);
      bracket.rotation.x = Math.PI * 0.5;

      grp.add(core, ring, bracket);
      disposableGeos.push(coreGeo, ringGeo, bracketGeo);
      disposableMats.push(coreMat, ringMat, bracketMat);

      let pulse: THREE.Mesh | undefined;
      if (n.tone === "High") {
        const pulseGeo = new THREE.RingGeometry(0.65, 0.78, 36);
        const pulseMat = new THREE.MeshBasicMaterial({
          color: 0xef4444,
          side: THREE.DoubleSide,
          transparent: true,
          opacity: 0.8,
        });
        pulse = new THREE.Mesh(pulseGeo, pulseMat);
        pulse.rotation.x = Math.PI * 0.5;
        grp.add(pulse);
        disposableGeos.push(pulseGeo);
        disposableMats.push(pulseMat);
      }

      scene.add(grp);
      nodeVisuals.set(n.id, { group: grp, core, ring, pulse, bracket, info: n });
    });

    // Directed dependency edges & travelling cryptographic particles
    const nodePosMap = new Map(layout.map((n) => [n.id, new THREE.Vector3(n.x, n.y, n.z)]));
    const edgeVisuals: {
      link: LinkEdgeModel;
      tubeMat: THREE.MeshBasicMaterial;
      curve: THREE.QuadraticBezierCurve3;
      packets: { mesh: THREE.Mesh; offset: number; mat: THREE.MeshBasicMaterial }[];
    }[] = [];

    links.forEach((l, idx) => {
      const from = nodePosMap.get(l.from);
      const to = nodePosMap.get(l.to);
      if (!from || !to) return;
      const mid = new THREE.Vector3()
        .addVectors(from, to)
        .multiplyScalar(0.5);
      mid.y += 0.9 + (idx % 2) * 0.45;
      const curve = new THREE.QuadraticBezierCurve3(from.clone(), mid, to.clone());

      const tubeGeo = new THREE.TubeGeometry(curve, 36, 0.032, 8, false);
      const tubeMat = new THREE.MeshBasicMaterial({
        color: 0x475569,
        transparent: true,
        opacity: 0.45,
      });
      scene.add(new THREE.Mesh(tubeGeo, tubeMat));
      disposableGeos.push(tubeGeo);
      disposableMats.push(tubeMat);

      const pkts: { mesh: THREE.Mesh; offset: number; mat: THREE.MeshBasicMaterial }[] = [];
      for (let k = 0; k < 2; k++) {
        const pGeo = new THREE.SphereGeometry(0.085, 10, 10);
        const pMat = new THREE.MeshBasicMaterial({
          color: 0x5eead4,
          transparent: true,
          opacity: 0.9,
        });
        const pMesh = new THREE.Mesh(pGeo, pMat);
        scene.add(pMesh);
        pkts.push({ mesh: pMesh, offset: k * 0.5, mat: pMat });
        disposableGeos.push(pGeo);
        disposableMats.push(pMat);
      }

      edgeVisuals.push({ link: l, tubeMat, curve, packets: pkts });
    });

    // Hover & Click Raycaster
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2(-99, -99);
    let hoverId = "";

    const pickAt = (clientX: number, clientY: number) => {
      const r = renderer.domElement.getBoundingClientRect();
      pointer.x = ((clientX - r.left) / Math.max(1, r.width)) * 2 - 1;
      pointer.y = -((clientY - r.top) / Math.max(1, r.height)) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(pickables, false);
      if (hits.length > 0) {
        hoverId = (hits[0].object.userData.nodeId as string) || "";
        renderer.domElement.style.cursor = "pointer";
      } else {
        hoverId = "";
        renderer.domElement.style.cursor = "grab";
      }
      return hoverId;
    };

    let downPos = { x: 0, y: 0 };
    const onPointerDown = (e: PointerEvent) => {
      downPos = { x: e.clientX, y: e.clientY };
    };
    const onPointerMove = (e: PointerEvent) => {
      pickAt(e.clientX, e.clientY);
    };
    const onPointerUp = (e: PointerEvent) => {
      if (Math.hypot(e.clientX - downPos.x, e.clientY - downPos.y) < 6) {
        const hit = pickAt(e.clientX, e.clientY);
        if (hit) {
          userSelectedRef.current = true;
          onSelectRef.current(hit);
        }
      }
    };

    renderer.domElement.addEventListener("pointerdown", onPointerDown);
    renderer.domElement.addEventListener("pointermove", onPointerMove);
    renderer.domElement.addEventListener("pointerup", onPointerUp);

    const ro = new ResizeObserver(() => {
      const nw = container.clientWidth || 860;
      const nh = Math.max(360, container.clientHeight || 520);
      camera.aspect = nw / nh;
      if (!userSelectedRef.current) {
        const narrow = nw < 560;
        camera.position.set(0, narrow ? 8.6 : 6.4, narrow ? 31.5 : 17.2);
      }
      camera.updateProjectionMatrix();
      renderer.setSize(nw, nh);
    });
    ro.observe(container);

    let raf = 0;
    let t = 0;
    let last = performance.now();
    let frameTick = 0;
    const proj = new THREE.Vector3();

    function animate(now: number) {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      if (!document.hidden) {
        if (!reducedRef.current) t += dt;

        controls.autoRotate = autoOrbitRef.current && !reducedRef.current;
        controls.autoRotateSpeed = 0.7;
        controls.update();

        const sel = selectedIdRef.current;
        const filt = filterRef.current;
        const conn = connectedRef.current;
        const isTrace = tracingRef.current;

        nodeVisuals.forEach((nv, id) => {
          const matchesFilter =
            filt === "All" || nv.info.kind === "workflow" || nv.info.tone === filt;
          const isSelected = id === sel;
          const isConnected = conn.has(id);
          const dimmed = !matchesFilter || (Boolean(sel) && !isConnected);

          if (!reducedRef.current) {
            nv.group.position.y = nv.info.y + Math.sin(t * 1.3 + nv.info.x) * 0.1;
            nv.core.rotation.y = t * 0.5;
          }

          const coreMat = nv.core.material as THREE.MeshStandardMaterial;
          coreMat.transparent = true;
          coreMat.opacity = dimmed ? 0.22 : 1;
          coreMat.emissiveIntensity = isSelected ? 0.95 : isTrace && isConnected ? 0.85 : 0.45;

          const bMat = nv.bracket.material as THREE.MeshBasicMaterial;
          bMat.opacity = isSelected ? 0.9 : 0;

          if (nv.pulse && !reducedRef.current) {
            const wave = (t * 0.9 + nv.info.x * 0.3) % 1;
            const s = 1 + wave * 1.1;
            nv.pulse.scale.set(s, s, 1);
            (nv.pulse.material as THREE.MeshBasicMaterial).opacity =
              (dimmed ? 0.15 : 0.75) * (1 - wave);
          }
        });

        edgeVisuals.forEach((ev, idx) => {
          const isActive =
            Boolean(sel) &&
            (ev.link.from === sel ||
              ev.link.to === sel ||
              (conn.has(ev.link.from) && conn.has(ev.link.to)));
          const activeColor = isTrace && isActive ? 0xf59e0b : isActive ? 0x2dd4bf : 0x475569;
          ev.tubeMat.color.setHex(activeColor);
          ev.tubeMat.opacity = sel ? (isActive ? 0.88 : 0.14) : 0.45;

          ev.packets.forEach((p) => {
            const speed = isTrace && isActive ? 0.65 : isActive ? 0.35 : 0.18;
            const u = reducedRef.current
              ? 0.5
              : (t * speed + p.offset + idx * 0.13) % 1;
            ev.curve.getPointAt(u, p.mesh.position);
            p.mat.color.setHex(isTrace && isActive ? 0xfbbf24 : 0x5eead4);
            p.mat.opacity = sel && !isActive ? 0.12 : 0.92;
            p.mesh.scale.setScalar(isTrace && isActive ? 1.45 : 1);
          });
        });

        renderer.render(scene, camera);

        // Project crisp HTML billboard labels every other frame
        frameTick++;
        if (frameTick % 2 === 0 || reducedRef.current) {
          const cw = renderer.domElement.clientWidth || w;
          const ch = renderer.domElement.clientHeight || h;
          const nextLabels: ProjectedLabel[] = layoutRef.current.map((n) => {
            proj.set(n.x, n.y + 0.88, n.z).project(camera);
            const rawSx = (proj.x * 0.5 + 0.5) * cw;
            const sy = (-proj.y * 0.5 + 0.5) * ch;
            const edgePad = cw < 560 ? 64 : 74;
            const sx = Math.max(edgePad, Math.min(cw - edgePad, rawSx));
            const visible = proj.z < 1 && rawSx > -80 && rawSx < cw + 80 && sy > -30 && sy < ch + 30;
            const matchesFilter =
              filt === "All" || n.kind === "workflow" || n.tone === filt;
            const isConn = conn.has(n.id);
            return {
              ...n,
              sx,
              sy,
              visible,
              connected: isConn,
              dimmed: !matchesFilter || (Boolean(sel) && !isConn),
            };
          });
          setLabels(nextLabels);
          const hv = hoverId ? nextLabels.find((l) => l.id === hoverId) || null : null;
          setHovered(hv);
        }
      }

      if (!reducedRef.current) {
        raf = requestAnimationFrame(animate);
      }
    }

    renderer.render(scene, camera);
    animate(performance.now());

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      controls.dispose();
      renderer.domElement.removeEventListener("pointerdown", onPointerDown);
      renderer.domElement.removeEventListener("pointermove", onPointerMove);
      renderer.domElement.removeEventListener("pointerup", onPointerUp);
      disposableGeos.forEach((g) => g.dispose());
      disposableMats.forEach((m) => m.dispose());
      floorGrid.geometry.dispose();
      floorMats.forEach((m) => m.dispose());
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [layout, links, reducedMotion]);

  if (webglFailed) {
    return (
      <div className="net-3d-fallback">
        <p>WebGL 3D view unavailable on this device — switch to 2D Flow view above.</p>
      </div>
    );
  }

  return (
    <div ref={hostRef} className="net-3d-wrap" aria-label="Interactive 3D supplier dependency network">
      {/* Projected crisp HTML HUD tags */}
      <div className="net-3d-labels" aria-hidden="false">
        {labels
          .filter((l) => l.visible)
          .map((l) => {
            const isSel = l.id === selectedId;
            return (
              <button
                key={l.id}
                type="button"
                className={`net-3d-tag${isSel ? " selected" : ""}${l.kind === "workflow" ? " wf" : ""}${l.dimmed ? " dimmed" : ""}`}
                style={{
                  transform: `translate3d(${l.sx.toFixed(1)}px, ${l.sy.toFixed(1)}px, 0) translate(-50%, -100%)`,
                  borderColor: isSel ? "#5eead4" : l.color,
                }}
                onClick={() => {
                  if (l.kind === "supplier") {
                    userSelectedRef.current = true;
                    onSelect(l.id);
                  }
                }}
              >
                <span className="tag-dot" style={{ background: l.color }} />
                <b>{l.label}</b>
                {l.score !== null && <small>{l.score}</small>}
              </button>
            );
          })}
      </div>

      {/* Hover Intelligence Card */}
      {hovered && (
        <div
          className="net-3d-hover-card"
          style={{
            transform: `translate3d(${Math.min(Math.max(125, hovered.sx), Math.max(260, (hostRef.current?.clientWidth || 760) - 125)).toFixed(0)}px, ${Math.max(92, hovered.sy - 24).toFixed(0)}px, 0) translate(-50%, -100%)`,
          }}
        >
          <div className="hover-head">
            <span className="tag-dot" style={{ background: hovered.color }} />
            <strong>{hovered.label}</strong>
            <span>{hovered.tone}</span>
          </div>
          <p>{hovered.sub}</p>
          <div className="hover-meta">
            <span>Alg: {hovered.algorithm}</span>
            {hovered.score !== null && <span>Risk: {hovered.score}/100</span>}
            {hovered.confidence !== null && <span>Conf: {hovered.confidence}%</span>}
          </div>
        </div>
      )}

      {/* 3D Camera Controls */}
      <div className="net-tools">
        <button
          type="button"
          title="Reset 3D camera"
          aria-label="Reset 3D camera"
          onClick={resetCamera}
        >
          <Scan size={15} />
        </button>
        <button
          type="button"
          title={autoOrbit ? "Pause auto-orbit" : "Auto-orbit scene"}
          aria-pressed={autoOrbit}
          onClick={() => setAutoOrbit((v) => !v)}
        >
          <Compass size={15} />
        </button>
        <button
          type="button"
          title="Refocus selected node"
          onClick={() => {
            if (selectedId) {
              userSelectedRef.current = true;
              focusNodeCamera(selectedId);
              onSelect(selectedId);
            }
          }}
        >
          <RotateCcw size={15} />
        </button>
      </div>
    </div>
  );
}
